"""Authenticated requests for mail and optional contact photos."""

import json
from collections.abc import Iterator
from concurrent.futures import Future
from datetime import UTC, datetime
from threading import Lock

import requests
from fastapi import HTTPException

from app.auth.store import AuthStoreError
from app.mail.credentials import READ_SCOPES, SEND_SCOPES, GmailCredentials, reconnect
from integrations.google.photos import CONTACT_PHOTOS_SCOPE

GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me"
PEOPLE = "https://people.googleapis.com/v1"
MAX_RESPONSE_BYTES = 2 * 1024 * 1024


class GmailClient:
    def __init__(self, credentials: GmailCredentials):
        self.credentials = credentials

    def request(
        self,
        user_id: str,
        method: str,
        path: str,
        *,
        scopes: set[str] | None = None,
        **kwargs,
    ) -> dict:
        return self.for_requests(user_id, method, scopes=scopes).request(path, **kwargs)

    def for_requests(
        self, user_id: str, method: str, *, scopes: set[str] | None = None
    ) -> "_GoogleRequests":
        if scopes is None:
            scopes = READ_SCOPES if method == "GET" else SEND_SCOPES
        return _GoogleRequests(self.credentials, user_id, method, scopes)

    def contacts(self, user_id: str) -> Iterator[dict]:
        """Fetch just the contact fields needed to match this page of senders."""
        client = _GoogleRequests(
            self.credentials, user_id, "GET", {CONTACT_PHOTOS_SCOPE}, base_url=PEOPLE
        )
        params = {
            "personFields": "emailAddresses,photos",
            "fields": "connections(emailAddresses(value),photos(url,default,metadata(primary))),nextPageToken",
            "pageSize": 1000,
        }
        # Bound work for large address books. The caller stops early once
        # all the photos on this page have been found.
        for _ in range(3):
            page = client.request("/people/me/connections", params=params)
            yield from page.get("connections", [])
            if not (token := page.get("nextPageToken")):
                break
            params = {**params, "pageToken": token}


class _GoogleRequests:
    """Credentials for Google API calls made by one app request."""

    def __init__(
        self,
        credentials: GmailCredentials,
        user_id: str,
        method: str,
        scopes: set[str],
        *,
        base_url: str = GMAIL,
    ):
        self.base_url = base_url
        self.credentials = credentials
        self.user_id = user_id
        self.method = method
        self.scopes = scopes
        self._recovery_lock = Lock()
        self._recovery: Future[str] = Future()
        self._token = self._authorize(*credentials.load(user_id))

    def _authorize(self, encrypted: str, data: dict, *, force: bool = False) -> str:
        if not self.scopes.intersection(data["scopes"]):
            raise reconnect()
        expiry = (
            datetime.fromisoformat(data["expiry"]).replace(tzinfo=UTC).timestamp()
            if data.get("expiry")
            else 0
        )
        if (
            force
            or not data.get("token")
            or expiry <= datetime.now(UTC).timestamp() + 60
        ):
            data = self.credentials.refresh(self.user_id, encrypted, data)
        if not self.scopes.intersection(data["scopes"]):
            raise reconnect()
        return data["token"]

    def _recover(self) -> str:
        with self._recovery_lock:
            if not self._recovery.done():
                try:
                    # Another app request may already have refreshed or disconnected.
                    encrypted, latest = self.credentials.load(self.user_id)
                    token = self._authorize(
                        encrypted, latest, force=latest.get("token") == self._token
                    )
                except (HTTPException, AuthStoreError) as exc:
                    self._recovery.set_exception(exc)
                else:
                    self._recovery.set_result(token)
        return self._recovery.result()

    def request(self, path: str, *, _retry: bool = False, **kwargs) -> dict:
        recovered = _retry or self._recovery.done()
        token = self._recover() if recovered else self._token
        method = self.method
        try:
            # No automatic transport retries: a timed-out send might have succeeded.
            with requests.Session() as session:
                response = session.request(
                    method,
                    self.base_url + path,
                    headers={"Authorization": "Bearer " + token},
                    timeout=5 if self.base_url == PEOPLE else 20,
                    stream=True,
                    allow_redirects=False,
                    **kwargs,
                )
                if response.status_code == 200:
                    payload = bytearray()
                    try:
                        for chunk in response.iter_content(chunk_size=65536):
                            payload.extend(chunk)
                            if len(payload) > MAX_RESPONSE_BYTES:
                                raise HTTPException(
                                    413,
                                    "Contact response too large."
                                    if self.base_url == PEOPLE
                                    else "This message is too large for Mini Mailroom. Open it in Gmail.",
                                )
                    finally:
                        response.close()
                else:
                    response.close()
        except requests.RequestException:
            if self.base_url == PEOPLE:
                raise HTTPException(503, "Contact photos unavailable.") from None
            detail = (
                "Send result unknown. Check Sent in Gmail before sending again."
                if path == "/messages/send"
                else "Gmail temporarily unavailable."
            )
            raise HTTPException(503, detail) from None
        if response.status_code == 401:
            if recovered:
                raise reconnect()
            # Google rejected this request before processing it. Refresh and retry once.
            return self.request(path, _retry=True, **kwargs)
        if self.base_url == PEOPLE and response.status_code != 200:
            raise HTTPException(502, "Contact photos unavailable.")
        if response.status_code == 403:
            raise HTTPException(
                403,
                "Gmail denied access. Check granted permissions and that Gmail API is enabled.",
            )
        if response.status_code == 404:
            raise HTTPException(404, "Message not found.")
        if response.status_code == 429:
            raise HTTPException(429, "Gmail rate limit reached. Try again later.")
        if response.status_code != 200:
            detail = (
                "Send result unknown. Check Sent in Gmail before sending again."
                if path == "/messages/send" and response.status_code >= 500
                else "Gmail could not complete this request."
            )
            raise HTTPException(502, detail)
        try:
            result = json.loads(payload)
            if not isinstance(result, dict):
                raise TypeError
            return result
        except (ValueError, TypeError):
            raise HTTPException(502, "Gmail returned an invalid response.") from None
