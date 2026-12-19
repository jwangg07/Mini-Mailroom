"""Gmail mailbox operations."""

from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote

from fastapi import HTTPException

from app.mail.credentials import MODIFY_SCOPES
from app.mail.formatting import (
    MAX_INLINE_IMAGE_DATA,
    encode_draft,
    mail_message,
    mail_summary,
    reply_context,
)
from app.mail.gmail_client import GmailClient
from app.mail.schemas import MailFolder
from integrations.google.photos import google_photo_url


class GmailService:
    def __init__(self, client: GmailClient):
        self.client = client

    def inbox(self, user_id: str, page_token: str = "", *, limit: int = 20) -> dict:
        return self._message_page(
            user_id, {"labelIds": "INBOX", "pageToken": page_token}, limit
        )

    def folder(
        self,
        user_id: str,
        folder: MailFolder,
        page_token: str,
        *,
        unread: bool,
        label_id: str | None = None,
        query: str = "",
    ) -> dict:
        if folder == "inbox" and not unread and not query:
            return self.inbox(user_id, page_token)
        filters = {"pageToken": page_token}
        if folder == "archive":
            filters["q"] = "-in:inbox -in:sent -in:drafts -in:chats"
        elif folder == "label":
            if not label_id:
                raise ValueError("A Gmail label is required for the label folder")
            filters["labelIds"] = label_id
        else:
            filters["labelIds"] = folder.upper()
        if folder == "trash":
            # Gmail excludes Trash from list results unless explicitly requested.
            filters["includeSpamTrash"] = "true"
        if unread:
            filters["q"] = f"{filters.get('q', '')} is:unread".strip()
        if query:
            # Keep Gmail's OR expressions grouped inside the current folder.
            prefix = filters.get("q")
            filters["q"] = f"{prefix} ({query})" if prefix else query
        return self._message_page(user_id, filters, 20)

    def recent_messages(self, user_id: str, limit: int, page_token: str = "") -> dict:
        return self._message_page(
            user_id, {"labelIds": "INBOX", "pageToken": page_token}, limit, full=True
        )

    def search(
        self, user_id: str, query: str, *, limit: int, page_token: str = ""
    ) -> dict:
        return self._message_page(user_id, {"q": query, "pageToken": page_token}, limit)

    def _message_page(
        self, user_id: str, filters: dict, limit: int, *, full: bool = False
    ) -> dict:
        request = self.client.for_requests(user_id, "GET").request
        page = request("/messages", params={**filters, "maxResults": limit})
        metadata_headers = ["From", "Subject", "Date"]
        if filters.get("labelIds") == "SENT":
            metadata_headers.append("To")
        params = (
            {"format": "full"}
            if full
            else {"format": "metadata", "metadataHeaders": metadata_headers}
        )
        format_message = mail_message if full else mail_summary

        def load(item):
            try:
                return format_message(
                    request("/messages/" + quote(item["id"], safe=""), params=params)
                )
            except HTTPException:
                if full:
                    return None
                raise

        with ThreadPoolExecutor(max_workers=5) as pool:
            messages = list(pool.map(load, page.get("messages", [])[:limit]))
        result = {"messages": messages, "nextPageToken": page.get("nextPageToken")}
        if full:
            result["unreadable"] = messages.count(None)
            result["messages"] = [
                message for message in messages if message is not None
            ]
        return result

    def message(self, user_id: str, message_id: str) -> dict:
        data = self.client.request(
            user_id,
            "GET",
            "/messages/" + quote(message_id, safe=""),
            params={"format": "full"},
        )
        message = mail_message(data)
        reply = reply_context(data)
        message["replyTo"] = reply.to if reply else None
        return message

    def inline_images(
        self, user_id: str, message_id: str, attachment_ids: list[str]
    ) -> dict[str, str]:
        request = self.client.for_requests(user_id, "GET").request
        path = "/messages/" + quote(message_id, safe="") + "/attachments/"

        def fetch(attachment_id: str) -> str:
            try:
                data = request(path + quote(attachment_id, safe="")).get("data", "")
            except HTTPException as exc:
                if exc.status_code in (404, 413):
                    return ""
                raise
            return (
                data
                if isinstance(data, str) and len(data) <= MAX_INLINE_IMAGE_DATA
                else ""
            )

        ids = list(dict.fromkeys(attachment_ids))
        images = {}
        remaining = 2_000_000
        with ThreadPoolExecutor(max_workers=4) as pool:
            for attachment_id, data in zip(ids, pool.map(fetch, ids)):
                if data and len(data) <= remaining:
                    images[attachment_id] = data
                    remaining -= len(data)
        return images

    def contact_photos(self, user_id: str, addresses: list[str]) -> dict[str, str]:
        wanted = {address.lower() for address in addresses}
        matches = {}
        for contact in self.client.contacts(user_id):
            emails = {
                email["value"].lower()
                for email in contact.get("emailAddresses", [])
                if email.get("value")
            }
            if not (found := emails & wanted):
                continue
            photos = sorted(
                contact.get("photos", []),
                key=lambda photo: not photo.get("metadata", {}).get("primary"),
            )
            for photo in photos:
                if not photo.get("default") and (
                    url := google_photo_url(photo.get("url"))
                ):
                    matches.update(dict.fromkeys(found, url))
                    wanted -= found
                    break
            if not wanted:
                break
        return matches

    def labels(self, user_id: str) -> list[dict]:
        data = self.client.request(
            user_id, "GET", "/labels", params={"fields": "labels(id,name,type)"}
        )
        return [
            {"id": label["id"], "name": label["name"]}
            for label in data.get("labels", [])
            if label["type"] == "user"
        ]

    def change_label(
        self, user_id: str, message_id: str, label_id: str, applied: bool
    ) -> dict:
        field = "addLabelIds" if applied else "removeLabelIds"
        return self._change_labels(user_id, message_id, {field: [label_id]})

    def change_labels(
        self, user_id: str, message_id: str, add: list[str], remove: list[str]
    ) -> dict:
        changes = {}
        if add:
            changes["addLabelIds"] = add
        if remove:
            changes["removeLabelIds"] = remove
        return self._change_labels(user_id, message_id, changes)

    def _change_labels(self, user_id: str, message_id: str, changes: dict) -> dict:
        data = self.client.request(
            user_id,
            "POST",
            "/messages/" + quote(message_id, safe="") + "/modify",
            scopes=MODIFY_SCOPES,
            json=changes,
            params={"fields": "labelIds"},
        )
        return {"labelIds": data.get("labelIds", [])}

    def trash(self, user_id: str, message_id: str) -> dict:
        return self.client.request(
            user_id,
            "POST",
            "/messages/" + quote(message_id, safe="") + "/trash",
            scopes=MODIFY_SCOPES,
            params={"fields": "id"},
        )

    def restore(self, user_id: str, message_id: str) -> dict:
        return self.client.request(
            user_id,
            "POST",
            "/messages/" + quote(message_id, safe="") + "/untrash",
            scopes=MODIFY_SCOPES,
            params={"fields": "id,labelIds"},
        )

    def reply(
        self, user_id: str, sender: str, message_id: str, to: str, body: str
    ) -> dict:
        # Re-read the original from this account. The browser only confirms
        # the displayed destination and supplies the newly written body.
        original = self.client.request(
            user_id,
            "GET",
            "/messages/" + quote(message_id, safe=""),
            params={
                "format": "metadata",
                "metadataHeaders": [
                    "From",
                    "To",
                    "Reply-To",
                    "Subject",
                    "Message-ID",
                    "References",
                ],
            },
        )
        context = reply_context(original)
        if not context or context.to != to:
            raise HTTPException(
                409, "Could not confirm the reply address. Reopen the message in Gmail."
            )
        raw = encode_draft(sender, context.to, context.subject, body, reply=context)
        data = self.client.request(
            user_id,
            "POST",
            "/messages/send",
            json={"threadId": context.thread_id, "raw": raw},
        )
        return {"id": data["id"], "threadId": data.get("threadId")}

    def send(self, user_id: str, sender: str, to: str, subject: str, body: str) -> dict:
        data = self.client.request(
            user_id,
            "POST",
            "/messages/send",
            json={"raw": encode_draft(sender, to, subject, body)},
        )
        return {"id": data["id"], "threadId": data.get("threadId")}
