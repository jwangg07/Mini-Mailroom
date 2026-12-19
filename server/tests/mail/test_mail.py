"""Credential lifecycle and Gmail routes using fake Google/AWS boundaries."""

import base64
import json
import time
from datetime import UTC, datetime, timedelta
from email import policy
from email.parser import BytesParser
from threading import Barrier
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
import requests
from botocore.exceptions import ClientError
from fastapi import HTTPException
from fastapi.testclient import TestClient
from google.auth.exceptions import RefreshError

from app.application import create_app
from app.auth.models import Session
from app.auth.security import SESSION_COOKIE
from app.auth.store import CREDENTIAL_TTL, DynamoDBAuthStore, MemoryAuthStore
from app.config import Settings
from app.mail.credentials import PREFIX, GmailCredentials
from app.mail.gmail_client import GmailClient
from app.mail.service import GmailService
from integrations.google.credential_vault import CredentialVault
from integrations.google.photos import CONTACT_PHOTOS_SCOPE


def provider_response(data):
    response = Mock(status_code=200, ok=True)
    response.iter_content.side_effect = lambda **kwargs: iter(
        [json.dumps(data).encode()]
    )
    return response


def credential(**overrides):
    fields = {
        "token": "access-secret",
        "refresh_token": "refresh-secret",
        "id_token": "id-secret",
        "expiry": datetime.now(UTC).replace(tzinfo=None) + timedelta(hours=1),
        "scopes": [PREFIX + "modify"],
        "granted_scopes": None,
    }
    fields.update(overrides)
    return SimpleNamespace(**fields)


@pytest.fixture
def setup(monkeypatch):
    store, vault = MemoryAuthStore(), CredentialVault()
    credentials = GmailCredentials(store, vault, "client", lambda: "client-secret")
    service = GmailService(GmailClient(credentials))
    service.client.credentials.capture("alice", credential())
    session = Mock()
    session.__enter__ = Mock(return_value=session)
    session.__exit__ = Mock(return_value=False)
    session.request.return_value = provider_response({"id": "abc123"})
    monkeypatch.setattr("app.mail.gmail_client.requests.Session", lambda: session)
    return store, vault, service, session


def test_capture_preserves_refresh_token_and_tracks_actual_scopes(setup):
    store, vault, service, _ = setup
    service.client.credentials.capture(
        "alice", credential(refresh_token=None, granted_scopes=[PREFIX + "readonly"])
    )
    stored = store.read_credentials("alice")
    assert "refresh-secret" not in stored
    data = vault.decrypt("alice", stored)
    assert data["refresh_token"] == "refresh-secret"
    assert data["scopes"] == [PREFIX + "readonly"]
    with pytest.raises(HTTPException) as exc:
        service.send("alice", "alice@example.com", "bob@example.com", "Hi", "Body")
    assert exc.value.status_code == 409
    with pytest.raises(HTTPException) as exc:
        service.trash("alice", "abc")
    assert exc.value.status_code == 409


def test_dynamodb_credentials_have_retention_ttl_and_conditional_refresh(monkeypatch):
    monkeypatch.setattr("app.auth.store.time.time", lambda: 1000)
    store = DynamoDBAuthStore("table")
    table = Mock()
    monkeypatch.setattr(store, "_table", lambda: table)
    store.save_credentials("alice", "encrypted")
    assert table.put_item.call_args.kwargs["Item"] == {
        "pk": "credentials#alice",
        "encrypted": "encrypted",
        "expires_at": 1000 + CREDENTIAL_TTL,
    }
    table.get_item.return_value = {
        "Item": {"encrypted": "encrypted", "expires_at": 1000 + CREDENTIAL_TTL}
    }
    assert store.read_credentials("alice") == "encrypted"
    assert table.get_item.call_args.kwargs["ConsistentRead"]
    assert store.replace_credentials("alice", "encrypted", "new")
    assert table.put_item.call_args.kwargs["ConditionExpression"] == "encrypted = :old"
    table.put_item.side_effect = ClientError(
        {"Error": {"Code": "ConditionalCheckFailedException"}}, "PutItem"
    )
    assert not store.replace_credentials("alice", "old", "new")


def test_automatic_refresh_is_persisted_before_gmail_call(setup, monkeypatch):
    store, vault, service, session = setup
    service.client.credentials.capture("alice", credential(expiry=datetime(2000, 1, 1)))

    def refresh(credentials, request):
        credentials.token = "new-access"
        credentials.expiry = datetime.now(UTC).replace(tzinfo=None) + timedelta(hours=1)

    mock = Mock(side_effect=refresh)
    monkeypatch.setattr(
        "app.mail.credentials.Credentials.refresh",
        lambda self, request: mock(self, request),
    )
    service.client.request("alice", "GET", "/messages")
    assert mock.call_count == 1
    assert (
        session.request.call_args.kwargs["headers"]["Authorization"]
        == "Bearer new-access"
    )
    assert (
        vault.decrypt("alice", store.read_credentials("alice"))["token"] == "new-access"
    )
    service.client.request("alice", "GET", "/messages")
    assert mock.call_count == 1


def test_refresh_does_not_overwrite_new_login(setup, monkeypatch):
    store, vault, service, session = setup
    service.client.credentials.capture("alice", credential(expiry=datetime(2000, 1, 1)))

    def refresh(credentials, request):
        service.client.credentials.capture(
            "alice", credential(token="new-login", refresh_token="new-grant")
        )
        credentials.token = "stale-refresh"
        credentials.expiry = datetime.now(UTC).replace(tzinfo=None) + timedelta(hours=1)

    monkeypatch.setattr("app.mail.credentials.Credentials.refresh", refresh)
    service.client.request("alice", "GET", "/messages")
    assert (
        session.request.call_args.kwargs["headers"]["Authorization"]
        == "Bearer new-login"
    )
    assert (
        vault.decrypt("alice", store.read_credentials("alice"))["refresh_token"]
        == "new-grant"
    )


@pytest.mark.parametrize("retryable,status", [(False, 409), (True, 503)])
def test_failed_refresh_never_calls_gmail_or_leaks_provider_text(
    setup, monkeypatch, retryable, status
):
    _, _, service, session = setup
    service.client.credentials.capture("alice", credential(expiry=datetime(2000, 1, 1)))
    monkeypatch.setattr(
        "app.mail.credentials.Credentials.refresh",
        Mock(side_effect=RefreshError("private-token", retryable=retryable)),
    )
    with pytest.raises(HTTPException) as exc:
        service.client.request("alice", "GET", "/messages")
    assert exc.value.status_code == status
    assert "private-token" not in exc.value.detail
    session.request.assert_not_called()


def test_401_refreshes_and_retries_once(setup, monkeypatch):
    _, _, service, session = setup
    session.request.side_effect = [Mock(status_code=401), Mock(status_code=401)]

    def refresh(credentials, request):
        credentials.token = "renewed"
        credentials.expiry = datetime.now(UTC).replace(tzinfo=None) + timedelta(hours=1)

    mock = Mock(side_effect=refresh)
    monkeypatch.setattr(
        "app.mail.credentials.Credentials.refresh",
        lambda self, request: mock(self, request),
    )
    with pytest.raises(HTTPException) as exc:
        service.client.request("alice", "GET", "/messages")
    assert exc.value.status_code == 409
    assert session.request.call_count == 2 and mock.call_count == 1


def test_send_creates_mime_and_never_retries_timeout(setup):
    _, _, service, session = setup
    service.send(
        "alice", "alice@example.com", "bob@example.com", "Hello ☀", "A letter."
    )
    call = session.request.call_args
    raw = call.kwargs["json"]["raw"]
    message = BytesParser(policy=policy.default).parsebytes(
        base64.urlsafe_b64decode(raw)
    )
    assert message["From"] == "alice@example.com" and message["To"] == "bob@example.com"
    assert (
        message["Subject"] == "Hello ☀" and message.get_content().strip() == "A letter."
    )
    session.request.reset_mock()
    session.request.side_effect = requests.Timeout("access-secret")
    with pytest.raises(HTTPException) as exc:
        service.send("alice", "alice@example.com", "bob@example.com", "Hi", "Body")
    assert "Check Sent" in exc.value.detail and session.request.call_count == 1


def test_read_html_and_plain_text_and_list_pagination(setup):
    _, _, service, session = setup
    session.request.return_value = provider_response(
        {
            "id": "abc",
            "labelIds": ["INBOX", "Label_123"],
            "payload": {
                "mimeType": "multipart/alternative",
                "parts": [
                    {
                        "mimeType": "text/plain",
                        "body": {
                            "data": base64.urlsafe_b64encode(b"Safe text").decode()
                        },
                    },
                    {
                        "mimeType": "text/html",
                        "body": {
                            "data": base64.urlsafe_b64encode(
                                b"<b>Rich text</b>"
                            ).decode()
                        },
                    },
                ],
            },
        }
    )
    message = service.message("alice", "abc")
    assert message["body"] == "Safe text"
    assert message["html"] == "<b>Rich text</b>"
    assert message["labelIds"] == ["INBOX", "Label_123"]
    assert session.request.call_args.kwargs["params"]["format"] == "full"
    session.request.side_effect = [
        provider_response({"messages": [{"id": "abc"}], "nextPageToken": "next"}),
        provider_response(
            {
                "id": "abc",
                "labelIds": ["UNREAD"],
                "payload": {"headers": [{"name": "Subject", "value": "Hello"}]},
            }
        ),
    ]
    page = service.inbox("alice", "older")
    assert page["nextPageToken"] == "next" and page["messages"][0]["unread"]
    assert session.request.call_args_list[-2].kwargs["params"]["pageToken"] == "older"


def test_mailbox_labels_and_trash(setup, monkeypatch):
    store, vault, _, gmail = setup
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    monkeypatch.setattr("app.application.CredentialVault", lambda *_: vault)
    gmail.request.side_effect = [
        provider_response(
            {
                "labels": [
                    {"id": "INBOX", "name": "INBOX", "type": "system"},
                    {"id": "Label_123", "name": "Work", "type": "user"},
                ]
            }
        ),
        provider_response({"labelIds": ["INBOX", "Label_123"]}),
        provider_response({"labelIds": ["INBOX"]}),
        provider_response({"id": "abc"}),
    ]
    path = "/api/mail/messages/abc"
    headers = {"X-Mailroom-Request": "1"}
    app = create_app(Settings(_env_file=None), store=store)
    with TestClient(app) as client:
        assert client.get("/api/mail/labels").status_code == 401
        assert client.post(path + "/trash", headers=headers).status_code == 401
        client.cookies.set(SESSION_COOKIE, "session")
        assert client.post(path + "/trash").status_code == 403
        assert (
            client.post(
                path + "/labels", json={"label_id": "Label_123", "applied": True}
            ).status_code
            == 403
        )
        assert client.get("/api/mail/labels").json() == [
            {"id": "Label_123", "name": "Work"}
        ]
        for applied, expected in [(True, ["INBOX", "Label_123"]), (False, ["INBOX"])]:
            response = client.post(
                path + "/labels",
                headers=headers,
                json={"label_id": "Label_123", "applied": applied},
            )
            assert response.json() == {"labelIds": expected}
        assert client.post(path + "/trash", headers=headers).json() == {"id": "abc"}

    labels, add, remove, trash = gmail.request.call_args_list
    assert labels.args[1].endswith("/labels")
    assert add.args[1].endswith("/messages/abc/modify")
    assert add.kwargs["json"] == {"addLabelIds": ["Label_123"]}
    assert remove.kwargs["json"] == {"removeLabelIds": ["Label_123"]}
    assert trash.args[1].endswith("/messages/abc/trash")
    assert trash.kwargs["params"] == {"fields": "id"}


def test_message_includes_cid_images_with_data_or_attachment_reference(setup):
    _, _, service, session = setup
    session.request.return_value = provider_response(
        {
            "id": "abc",
            "payload": {
                "mimeType": "multipart/related",
                "parts": [
                    {
                        "mimeType": "text/html",
                        "body": {
                            "data": base64.urlsafe_b64encode(
                                b'<img src="cid:logo"><img src="cid:photo">'
                            ).decode()
                        },
                    },
                    {"mimeType": "text/plain", "body": {"data": "VGV4dA"}},
                    {
                        "mimeType": "image/png",
                        "filename": "logo.png",
                        "headers": [{"name": "Content-ID", "value": "<logo>"}],
                        "body": {"data": "YWJj", "size": 3},
                    },
                    {
                        "mimeType": "image/jpeg",
                        "filename": "photo.jpg",
                        "headers": [{"name": "Content-ID", "value": "<photo>"}],
                        "body": {"attachmentId": "photo-id", "size": 1200},
                    },
                    {
                        "mimeType": "image/png",
                        "filename": "ordinary-attachment.png",
                        "body": {"attachmentId": "other-id", "size": 200},
                    },
                ],
            },
        }
    )

    message = service.message("alice", "abc")

    assert message["attachments"] == [{"name": "ordinary-attachment.png", "size": 200}]
    assert message["inlineImages"] == {
        "logo": {"mimeType": "image/png", "data": "YWJj"},
        "photo": {"mimeType": "image/jpeg", "attachmentId": "photo-id"},
    }
    session.request.assert_called_once()


def test_inline_images_batch_checks_session_and_reuses_credentials(setup, monkeypatch):
    store, vault, _, gmail = setup
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    monkeypatch.setattr("app.application.CredentialVault", lambda *_: vault)
    credential_read = Mock(wraps=store.read_credentials)
    monkeypatch.setattr(store, "read_credentials", credential_read)

    def fetch(method, url, **kwargs):
        assert method == "GET"
        assert "/messages/abc/attachments/" in url
        if url.endswith("/missing"):
            return Mock(status_code=404)
        return provider_response({"data": "YWJj"})

    gmail.request.side_effect = fetch
    path = "/api/mail/messages/abc/inline-images"
    payload = {"attachment_ids": ["image-id", "image-id", "missing"]}
    headers = {"X-Mailroom-Request": "1"}
    with TestClient(create_app(Settings(_env_file=None), store=store)) as client:
        assert client.post(path, json=payload, headers=headers).status_code == 401
        client.cookies.set(SESSION_COOKIE, "session")
        assert client.post(path, json=payload).status_code == 403
        response = client.post(path, json=payload, headers=headers)
        assert response.status_code == 200
        assert response.headers["Cache-Control"] == "no-store"
        assert response.json() == {"image-id": "YWJj"}

    credential_read.assert_called_once_with("alice")
    assert gmail.request.call_count == 2


def test_inbox_loads_and_decrypts_credentials_once_per_page(setup, monkeypatch):
    store, vault, service, session = setup
    read_credentials = Mock(wraps=store.read_credentials)
    decrypt = Mock(wraps=vault.decrypt)
    monkeypatch.setattr(store, "read_credentials", read_credentials)
    monkeypatch.setattr(vault, "decrypt", decrypt)
    ids = [str(index) for index in range(20)]

    def fetch(method, url, **kwargs):
        if url.endswith("/messages"):
            return provider_response({"messages": [{"id": id_} for id_ in ids]})
        return provider_response({"id": url.rsplit("/", 1)[-1]})

    session.request.side_effect = fetch

    for page_number in (1, 2):
        page = service.inbox("alice")
        assert [message["id"] for message in page["messages"]] == ids
        assert session.request.call_count == 21 * page_number
        assert read_credentials.call_count == decrypt.call_count == page_number


def test_read_recent_messages_fetches_bodies_and_reports_unreadable_mail(setup):
    _, _, service, session = setup

    def fetch(method, url, *, params, **kwargs):
        assert method == "GET"
        if url.endswith("/messages"):
            assert params == {
                "labelIds": "INBOX",
                "pageToken": "older",
                "maxResults": 2,
            }
            return provider_response(
                {"messages": [{"id": "a"}, {"id": "b"}], "nextPageToken": "next"}
            )
        assert params == {"format": "full"}
        if url.endswith("/b"):
            return Mock(status_code=404)
        return provider_response(
            {
                "id": "a",
                "payload": {
                    "mimeType": "text/plain",
                    "body": {
                        "data": base64.urlsafe_b64encode(b"Deadline Monday").decode()
                    },
                },
            }
        )

    session.request.side_effect = fetch
    page = service.recent_messages("alice", 2, "older")
    assert page["nextPageToken"] == "next"
    assert page["unreadable"] == 1
    assert [message["body"] for message in page["messages"]] == ["Deadline Monday"]
    assert session.request.call_count == 3


def test_inbox_workers_share_recovery_after_gmail_rejects_token(setup, monkeypatch):
    _, _, service, session = setup
    workers = Barrier(5, timeout=5)

    def fetch(method, url, *, headers, **kwargs):
        if url.endswith("/messages"):
            return provider_response(
                {"messages": [{"id": str(index)} for index in range(5)]}
            )
        if headers["Authorization"] == "Bearer access-secret":
            workers.wait()
            return Mock(status_code=401)
        assert headers["Authorization"] == "Bearer renewed"
        return provider_response({"id": url.rsplit("/", 1)[-1]})

    def refresh(credentials, request):
        credentials.token = "renewed"
        credentials.expiry = datetime.now(UTC).replace(tzinfo=None) + timedelta(hours=1)

    refresh_call = Mock(side_effect=refresh)
    monkeypatch.setattr(
        "app.mail.credentials.Credentials.refresh",
        lambda self, request: refresh_call(self, request),
    )
    session.request.side_effect = fetch

    page = service.inbox("alice")

    assert [message["id"] for message in page["messages"]] == ["0", "1", "2", "3", "4"]
    assert session.request.call_count == 11
    refresh_call.assert_called_once()


def test_mail_routes_authenticate_scope_user_and_protect_send(monkeypatch):
    store = MemoryAuthStore()
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    app = create_app(Settings(_env_file=None), store=store)
    fake = Mock()
    fake.inbox.return_value = {"messages": [], "nextPageToken": None}
    fake.message.return_value = {"id": "abc"}
    fake.send.return_value = {"id": "sent"}
    monkeypatch.setattr(GmailService, "inbox", fake.inbox)
    monkeypatch.setattr(GmailService, "message", fake.message)
    monkeypatch.setattr(GmailService, "send", fake.send)
    with TestClient(app) as client:
        assert client.get("/api/mail/messages").status_code == 401
        client.cookies.set(SESSION_COOKIE, "session")
        response = client.get("/api/mail/messages?page_token=next")
        assert (
            response.status_code == 200
            and response.headers["Cache-Control"] == "no-store"
        )
        fake.inbox.assert_called_once_with("alice", "next")
        assert client.get("/api/mail/messages/abc").status_code == 200
        fake.message.assert_called_once_with("alice", "abc")
        payload = {"to": "bob@example.com", "subject": "Hi", "body": "Body"}
        assert client.post("/api/mail/send", json=payload).status_code == 403
        assert (
            client.post(
                "/api/mail/send",
                json=payload,
                headers={"X-Mailroom-Request": "1", "Origin": "https://evil.example"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/mail/send",
                json={**payload, "subject": "Hi\r\nBcc: attacker@example.com"},
                headers={"X-Mailroom-Request": "1"},
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/mail/send", json=payload, headers={"X-Mailroom-Request": "1"}
            ).status_code
            == 200
        )
        fake.send.assert_called_once_with(
            "alice", "alice@example.com", "bob@example.com", "Hi", "Body"
        )


@pytest.mark.parametrize(
    "query, filters",
    [
        ("folder=sent", {"labelIds": "SENT"}),
        ("folder=archive", {"q": "-in:inbox -in:sent -in:drafts -in:chats"}),
        ("folder=trash", {"labelIds": "TRASH", "includeSpamTrash": "true"}),
        ("folder=label&label_id=Label_42", {"labelIds": "Label_42"}),
        ("unread=true", {"labelIds": "INBOX", "q": "is:unread"}),
    ],
)
def test_mail_folder_filters_use_the_authenticated_page(monkeypatch, query, filters):
    store = MemoryAuthStore()
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    page = Mock(return_value={"messages": [], "nextPageToken": "next"})
    monkeypatch.setattr(GmailService, "_message_page", page)
    with TestClient(create_app(Settings(_env_file=None), store=store)) as client:
        assert client.get(f"/api/mail/messages?{query}").status_code == 401
        client.cookies.set(SESSION_COOKIE, "session")
        response = client.get(f"/api/mail/messages?{query}&page_token=older")
        assert response.json() == {"messages": [], "nextPageToken": "next"}
        page.assert_called_once_with("alice", {"pageToken": "older", **filters}, 20)


def test_mail_label_list_requires_a_valid_label_id(setup):
    store, _, _, _ = setup
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    with TestClient(create_app(Settings(_env_file=None), store=store)) as client:
        client.cookies.set(SESSION_COOKIE, "session")
        assert client.get("/api/mail/messages?folder=label").status_code == 422
        assert client.get("/api/mail/messages?label_id=Label_42").status_code == 422
        assert (
            client.get(
                "/api/mail/messages?folder=label&label_id=invalid%20id"
            ).status_code
            == 422
        )


def test_credentials_are_not_shared_between_users(setup):
    _, _, service, session = setup
    with pytest.raises(HTTPException) as exc:
        service.client.request("bob", "GET", "/messages")
    assert exc.value.status_code == 409
    session.request.assert_not_called()


def test_missing_refresh_token_requires_reconnect(setup):
    store, vault, service, session = setup
    store.save_credentials(
        "alice",
        vault.encrypt(
            "alice",
            {
                "token": "old",
                "refresh_token": None,
                "expiry": None,
                "scopes": [PREFIX + "modify"],
            },
        ),
    )
    with pytest.raises(HTTPException) as exc:
        service.client.request("alice", "GET", "/messages")
    assert exc.value.status_code == 409
    session.request.assert_not_called()


def test_lambda_requires_kms(monkeypatch):
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "mailroom")
    with pytest.raises(RuntimeError, match="CREDENTIAL_KMS_KEY_ID"):
        create_app(
            Settings(
                _env_file=None,
                dynamodb_table="auth",
                google_client_secret_arn="arn:secret",
                cookie_secure=True,
            )
        )


@pytest.fixture
def mail_client(setup, monkeypatch):
    store, vault, _, gmail = setup
    store.save_session(
        "session",
        Session({"id": "alice", "email": "alice@example.com"}, int(time.time()) + 600),
    )
    monkeypatch.setattr("app.application.CredentialVault", lambda *_: vault)
    with TestClient(create_app(Settings(_env_file=None), store=store)) as client:
        client.cookies.set(SESSION_COOKIE, "session")
        client.headers["X-Mailroom-Request"] = "1"
        yield client, gmail


@pytest.mark.parametrize(
    "path,payload",
    [
        ("search", {"query": "quiet morning"}),
        ("contact-photos", {"addresses": ["friend@example.com"]}),
        ("messages/abc/restore", None),
        ("messages/abc/reply", {"to": "friend@example.com", "body": "Hello"}),
    ],
)
def test_reader_operations_require_origin_and_session(mail_client, path, payload):
    client, gmail = mail_client
    route = f"/api/mail/{path}"
    assert (
        client.post(
            route, json=payload, headers={"Origin": "https://untrusted.example"}
        ).status_code
        == 403
    )
    del client.headers["X-Mailroom-Request"]
    assert client.post(route, json=payload).status_code == 403
    client.cookies.clear()
    assert (
        client.post(
            route, json=payload, headers={"X-Mailroom-Request": "1"}
        ).status_code
        == 401
    )
    gmail.request.assert_not_called()


def enable_photos(client, store):
    user = {"id": "alice", "email": "alice@example.com", "contactPhotos": True}
    store.save_session("opt-in", Session(user, int(time.time()) + 600))
    client.cookies.set(SESSION_COOKIE, "opt-in")


def test_contact_photos_require_permission_and_bound_input(mail_client, setup):
    client, http = mail_client
    store, _, _, _ = setup
    path = "/api/mail/contact-photos"
    payload = {"addresses": ["friend@example.com"]}
    assert client.post(path, json=payload).status_code == 403
    enable_photos(client, store)
    # A stale browser session cannot use a token that lacks the permission.
    assert client.post(path, json=payload).status_code == 409
    for addresses in (
        [],
        ["a@example.com"] * 21,
        ["Not a mailbox"],
        ["a" * 254 + "@a.com"],
    ):
        assert client.post(path, json={"addresses": addresses}).status_code == 422
    http.request.assert_not_called()


def test_contact_photos_match_requested_mailboxes_only(mail_client, setup):
    client, http = mail_client
    store, _, service, _ = setup
    enable_photos(client, store)
    service.client.credentials.capture(
        "alice", credential(granted_scopes=[PREFIX + "modify", CONTACT_PHOTOS_SCOPE])
    )
    photo = "https://lh3.googleusercontent.com/friend"
    other = "https://lh4.googleusercontent.com/other"
    http.request.side_effect = [
        provider_response(
            {
                "connections": [
                    {
                        "emailAddresses": [{"value": "ignored@example.com"}],
                        "photos": [{"url": other}],
                    },
                    {
                        "emailAddresses": [{"value": "initial@example.com"}],
                        "photos": [{"default": True, "url": other}],
                    },
                    {
                        "emailAddresses": [{"value": "tracking@example.com"}],
                        "photos": [{"url": "https://example.com/beacon"}],
                    },
                ],
                "nextPageToken": "next",
            }
        ),
        provider_response(
            {
                "connections": [
                    {
                        "emailAddresses": [
                            {"value": "FRIEND@example.com"},
                            {"value": "alias@example.com"},
                        ],
                        "photos": [
                            {"url": other},
                            {"url": photo, "metadata": {"primary": True}},
                        ],
                    }
                ]
            }
        ),
    ]
    response = client.post(
        "/api/mail/contact-photos",
        json={
            "addresses": [
                "Friend@example.com",
                "initial@example.com",
                "tracking@example.com",
            ]
        },
    )
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"friend@example.com": photo}
    assert http.request.call_count == 2
    for call in http.request.call_args_list:
        assert call.args == (
            "GET",
            "https://people.googleapis.com/v1/people/me/connections",
        )
        assert call.kwargs["params"]["personFields"] == "emailAddresses,photos"
        assert "example.com" not in str(call.kwargs["params"])
        assert not call.kwargs["allow_redirects"]
    assert http.request.call_args.kwargs["params"]["pageToken"] == "next"


def test_contact_lookup_stops_when_all_requested_addresses_match(setup):
    _, _, service, http = setup
    service.client.credentials.capture(
        "alice", credential(granted_scopes=[CONTACT_PHOTOS_SCOPE])
    )
    url = "https://lh3.googleusercontent.com/ok"
    http.request.return_value = provider_response(
        {
            "connections": [
                {
                    "emailAddresses": [{"value": "a@example.com"}],
                    "photos": [{"url": url}],
                }
            ],
            "nextPageToken": "extra",
        }
    )
    assert service.contact_photos("alice", ["a@example.com"]) == {"a@example.com": url}
    assert http.request.call_count == 1


def test_reader_shows_only_attachment_names_and_sizes(mail_client):
    client, gmail = mail_client
    gmail.request.return_value = provider_response(
        {
            "id": "abc",
            "payload": {
                "parts": [
                    {
                        "mimeType": "text/plain",
                        "filename": "report\u202e.txt",
                        "body": {"data": "U2VjcmV0", "size": 6},
                    },
                    {
                        "mimeType": "image/png",
                        "filename": "ticket.png",
                        "headers": [
                            {"name": "Content-ID", "value": "<file>"},
                            {"name": "Content-Disposition", "value": "ATTACHMENT"},
                        ],
                        "body": {"size": 2300, "attachmentId": "private-id"},
                    },
                    {
                        "mimeType": "application/pdf",
                        "filename": "travel.pdf",
                        "headers": [{"name": "Content-ID", "value": "<report>"}],
                        "body": {"size": 2048, "attachmentId": "private-id"},
                    },
                    {
                        "mimeType": "message/rfc822",
                        "parts": [
                            {"mimeType": "text/plain", "body": {"data": "U2VjcmV0"}}
                        ],
                    },
                    {"mimeType": "text/html", "body": {"data": "SGVsbG8="}},
                ]
            },
        }
    )
    response = client.get("/api/mail/messages/abc")
    message = response.json()
    assert message["attachments"] == [
        {"name": "report.txt", "size": 6},
        {"name": "ticket.png", "size": 2300},
        {"name": "travel.pdf", "size": 2048},
        {"name": "Attachment", "size": None},
    ]
    assert message["html"] == "Hello" and not message["hasPlainText"]
    assert message["inlineImages"] == {}
    for private in ("private-id", "Secret", "U2VjcmV0"):
        assert private not in response.text
    gmail.request.assert_called_once()


@pytest.mark.parametrize(
    "args, filters",
    [
        ({"folder": "inbox"}, {"labelIds": "INBOX", "q": "cafe OR tea"}),
        ({"folder": "starred"}, {"labelIds": "STARRED", "q": "cafe OR tea"}),
        (
            {"folder": "trash"},
            {"labelIds": "TRASH", "includeSpamTrash": "true", "q": "cafe OR tea"},
        ),
        (
            {"folder": "label", "label_id": "Label_7", "unread": True},
            {"labelIds": "Label_7", "q": "is:unread (cafe OR tea)"},
        ),
        (
            {"folder": "archive", "unread": True},
            {"q": "-in:inbox -in:sent -in:drafts -in:chats is:unread (cafe OR tea)"},
        ),
    ],
)
def test_search_preserves_filters_and_pagination(mail_client, args, filters):
    client, gmail = mail_client
    gmail.request.side_effect = [
        provider_response({"messages": [{"id": "abc"}], "nextPageToken": "next"}),
        provider_response({"id": "abc", "labelIds": ["STARRED", "UNREAD"]}),
    ]
    response = client.post(
        "/api/mail/search",
        json={**args, "query": "  cafe OR tea ", "page_token": "page2"},
    )
    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    assert response.json()["messages"][0]["starred"]
    assert response.json()["nextPageToken"] == "next"
    first, second = gmail.request.call_args_list
    assert first.kwargs["params"] == {**filters, "pageToken": "page2", "maxResults": 20}
    assert second.kwargs["params"]["format"] == "metadata"


def test_search_rejects_invalid_filters_before_gmail(mail_client):
    client, gmail = mail_client
    for extra in [
        {"query": "   "},
        {"query": "x" * 513},
        {"label_id": "Label_7"},
        {"folder": "label"},
        {"folder": "label", "label_id": "invalid id"},
        {"page_token": "x" * 2049},
    ]:
        assert (
            client.post("/api/mail/search", json={"query": "tea", **extra}).status_code
            == 422
        )
    gmail.request.assert_not_called()


def test_starred_folder_and_restore_from_trash(mail_client):
    client, gmail = mail_client
    gmail.request.side_effect = [
        provider_response({}),
        provider_response({"id": "abc", "labelIds": ["INBOX", "STARRED"]}),
    ]
    assert client.get("/api/mail/messages?folder=starred").status_code == 200
    result = client.post("/api/mail/messages/abc/restore")
    assert result.json() == {"id": "abc", "labelIds": ["INBOX", "STARRED"]}
    starred, restore = gmail.request.call_args_list
    assert starred.kwargs["params"]["labelIds"] == "STARRED"
    assert restore.args[0] == "POST" and restore.args[1].endswith(
        "/messages/abc/untrash"
    )


def parent_mail(**overrides):
    headers = {
        "From": "Maya Chen <maya@example.com>",
        "To": "Alex <alex@example.com>",
        "Cc": "Cam <cam@example.com>",
        "Subject": "Weekend plans",
        "Message-ID": "<original+id@example.com>",
        "References": "<earlier@example.com>",
        **overrides,
    }
    return {
        "id": "abc",
        "threadId": "1abc",
        "labelIds": ["INBOX"],
        "payload": {"headers": [{"name": k, "value": v} for k, v in headers.items()]},
    }


@pytest.mark.parametrize(
    "sent,override,to,subject",
    [
        (False, {}, "maya@example.com", "Re: Weekend plans"),
        (
            False,
            {"Reply-To": "Office <office@example.com>", "Subject": "Re: Caffè"},
            "office@example.com",
            "Re: Caffè",
        ),
        (True, {}, "alex@example.com", "Re: Weekend plans"),
    ],
)
def test_threaded_reply_uses_reviewed_recipient_and_gmail_headers(
    mail_client, sent, override, to, subject
):
    client, gmail = mail_client
    original = parent_mail(**override)
    if sent:
        original["labelIds"] = ["SENT"]
    gmail.request.side_effect = [
        provider_response(original),
        provider_response(original),
        provider_response({"id": "reply", "threadId": "1abc"}),
    ]
    displayed = client.get("/api/mail/messages/abc").json()
    assert displayed["replyTo"] == to
    assert displayed["to"] == "Alex <alex@example.com>"
    assert displayed["cc"] == "Cam <cam@example.com>"
    response = client.post(
        "/api/mail/messages/abc/reply",
        json={
            "to": to,
            "body": "Let’s take the train.",
            "subject": "Ignored",
            "threadId": "fake",
        },
    )
    assert response.status_code == 200
    _, check, submission = gmail.request.call_args_list
    assert check.args[0] == "GET" and check.args[1].endswith("/messages/abc")
    assert check.kwargs["params"]["format"] == "metadata"
    assert submission.args[0] == "POST" and submission.args[1].endswith(
        "/messages/send"
    )
    payload = submission.kwargs["json"]
    assert payload["threadId"] == "1abc"
    mail = BytesParser(policy=policy.default).parsebytes(
        base64.urlsafe_b64decode(payload["raw"])
    )
    assert mail["Subject"] == subject
    assert mail["To"] == to and mail["From"] == "alice@example.com"
    assert not mail["Bcc"] and not mail["Cc"]
    assert mail["In-Reply-To"] == "<original+id@example.com>"
    assert mail["References"] == "<earlier@example.com> <original+id@example.com>"
    assert mail.get_content().strip() == "Let’s take the train."


@pytest.mark.parametrize(
    "override",
    [
        {"Message-ID": ""},
        {"Message-ID": "<x@y>\r\nCc: other@example.com"},
        {"Subject": "Hey\nBcc: other@example.com"},
        {"Reply-To": "new@example.com"},
        {"Reply-To": "a@example.com, b@example.com"},
        {"From": "not an address"},
    ],
)
def test_unsafe_or_changed_reply_never_submits(mail_client, override):
    client, gmail = mail_client
    gmail.request.return_value = provider_response(parent_mail(**override))
    result = client.post(
        "/api/mail/messages/abc/reply", json={"to": "maya@example.com", "body": "hello"}
    )
    assert result.status_code == 409
    assert gmail.request.call_count == 1
    assert gmail.request.call_args.args[0] == "GET"


@pytest.mark.parametrize("header", ["From", "Message-ID", "Subject"])
def test_ambiguous_headers_disable_quick_reply_but_preserve_reader(mail_client, header):
    client, gmail = mail_client
    original = parent_mail()
    original["payload"]["headers"].append(
        {"name": header, "value": "another@example.com"}
    )
    gmail.request.return_value = provider_response(original)
    message = client.get("/api/mail/messages/abc").json()
    assert message["id"] == "abc" and message["replyTo"] is None
    result = client.post(
        "/api/mail/messages/abc/reply", json={"to": "maya@example.com", "body": "hello"}
    )
    assert result.status_code == 409
    assert all(call.args[0] == "GET" for call in gmail.request.call_args_list)


def test_reply_transport_timeout_never_sends_a_second_copy(mail_client):
    client, gmail = mail_client
    gmail.request.side_effect = [provider_response(parent_mail()), requests.Timeout()]
    result = client.post(
        "/api/mail/messages/abc/reply", json={"to": "maya@example.com", "body": "hello"}
    )
    assert result.status_code == 503
    assert "Check Sent" in result.json()["detail"]
    assert [call.args[0] for call in gmail.request.call_args_list] == ["GET", "POST"]


def test_blank_reply_and_invalid_message_ids_never_reach_gmail(mail_client):
    client, gmail = mail_client
    blank = {"to": "maya@example.com", "body": " \n"}
    assert client.post("/api/mail/messages/abc/reply", json=blank).status_code == 422
    assert (
        client.post(
            "/api/mail/messages/abc!/reply", json={**blank, "body": "hello"}
        ).status_code
        == 400
    )
    assert client.post("/api/mail/messages/abc!/restore").status_code == 400
    gmail.request.assert_not_called()
