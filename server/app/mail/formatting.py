"""Convert Gmail payloads to display data and drafts to MIME messages."""

import base64
import re
from dataclasses import dataclass
from email import policy
from email.errors import HeaderParseError
from email.message import EmailMessage, Message

from email_validator import EmailNotValidError, validate_email
from fastapi import HTTPException

MAX_INLINE_IMAGES = 12
MAX_INLINE_IMAGE_BYTES = 1_048_576
MAX_INLINE_IMAGE_DATA = 1_400_000
INLINE_IMAGE_TYPES = {
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/avif",
}


def _headers(part: dict) -> dict[str, str]:
    return {
        header["name"].lower(): header["value"] for header in part.get("headers", [])
    }


def mail_summary(data: dict) -> dict:
    headers = _headers(data.get("payload", {}))
    summary = {
        "id": data["id"],
        "threadId": data.get("threadId"),
        "from": headers.get("from", ""),
        "subject": headers.get("subject", "(No subject)"),
        "date": headers.get("date", ""),
        "snippet": data.get("snippet", ""),
        "unread": "UNREAD" in data.get("labelIds", []),
        "starred": "STARRED" in data.get("labelIds", []),
    }
    if "to" in headers:
        summary["to"] = headers["to"]
    return summary


def mail_message(data: dict) -> dict:
    payload = data.get("payload", {})
    headers = _headers(payload)
    bodies: dict[str, str] = {}
    attachments = []
    images: dict[str, dict] = {}
    fallback = "This message has no displayable body. View it in Gmail."
    pending = [(payload, 0)]
    visited = 0
    while pending:
        part, depth = pending.pop()
        visited += 1
        if depth > 20 or visited > 100:
            raise HTTPException(413, "This message is too complex. Open it in Gmail.")
        part_headers = _headers(part)
        mime_type = part.get("mimeType")
        body = part.get("body", {})
        content_id = part_headers.get("content-id", "").strip().strip("<>")
        image_data, attachment_id = body.get("data"), body.get("attachmentId")
        disposition = part_headers.get("content-disposition", "").strip().lower()
        filename = part.get("filename") or ""
        inline_image = mime_type in INLINE_IMAGE_TYPES and bool(content_id)
        if (
            disposition.startswith("attachment")
            or mime_type == "message/rfc822"
            or (filename and not inline_image)
        ):
            # Only describe regular attachments. Never return their bytes or
            # provider tokens, or read nested messages as part of this letter.
            name = re.sub(
                r"[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", "", filename
            ).strip()
            attachments.append(
                {"name": name[:512] or "Attachment", "size": body.get("size")}
            )
            continue
        if (
            inline_image
            and len(content_id) <= 512
            and content_id not in images
            and len(images) < MAX_INLINE_IMAGES
            and body.get("size", 0) <= MAX_INLINE_IMAGE_BYTES
            and (image_data or attachment_id)
        ):
            if image_data and len(image_data) <= MAX_INLINE_IMAGE_DATA:
                images[content_id] = {"mimeType": mime_type, "data": image_data}
            elif attachment_id:
                images[content_id] = {
                    "mimeType": mime_type,
                    "attachmentId": attachment_id,
                }
        if filename:
            continue
        if mime_type in ("text/plain", "text/html") and mime_type not in bodies:
            encoded = body.get("data", "")
            if not encoded:
                if body.get("attachmentId"):
                    fallback = "This message is too large to preview. Open it in Gmail."
                continue
            if len(encoded) > 1_400_000:
                raise HTTPException(413, "This message is too large. Open it in Gmail.")
            try:
                raw = base64.b64decode(
                    encoded + "=" * (-len(encoded) % 4), altchars=b"-_", validate=True
                )
                content_type = Message(policy=policy.default)
                content_type["Content-Type"] = part_headers.get(
                    "content-type", mime_type
                )
                try:
                    text = raw.decode(
                        content_type.get_content_charset() or "utf-8", errors="replace"
                    )
                except LookupError:
                    text = raw.decode("utf-8", errors="replace")
            except (ValueError, TypeError):
                if mime_type == "text/html":
                    continue
                raise HTTPException(502, "Gmail returned an invalid message.") from None
            bodies[mime_type] = text
        pending.extend((child, depth + 1) for child in reversed(part.get("parts", [])))
    return {
        "id": data["id"],
        "from": headers.get("from", ""),
        "subject": headers.get("subject", "(No subject)"),
        "date": headers.get("date", ""),
        "to": headers.get("to", ""),
        "cc": headers.get("cc", ""),
        "threadId": data.get("threadId"),
        "body": bodies.get("text/plain", fallback),
        "hasPlainText": bool(bodies.get("text/plain", "").strip()),
        "attachments": attachments,
        "html": bodies.get("text/html"),
        "inlineImages": images if bodies.get("text/html") else {},
        "labelIds": data.get("labelIds", []),
    }


@dataclass(frozen=True)
class ReplyContext:
    to: str
    thread_id: str
    subject: str
    parent: str
    references: str


# Only ordinary, single-destination replies can be reviewed in this UI.
# Never copy arbitrary mail headers into an outgoing MIME message.
_MESSAGE_ID = re.compile(
    r"<[a-zA-Z0-9_.+%=/!#$&'*?^{}|~-]{1,240}@[a-zA-Z0-9_.-]{1,240}>"
)


def reply_context(data: dict) -> ReplyContext | None:
    payload = data.get("payload", {})
    headers = _headers(payload)
    thread = data.get("threadId", "")
    parent = headers.get("message-id", "").strip()
    subject = headers.get("subject", "")
    sent = "SENT" in data.get("labelIds", [])
    field = "reply-to" if "reply-to" in headers else "from"
    if sent:
        field = "to"
    recipient = headers.get(field, "")
    names = [item["name"].lower() for item in payload.get("headers", [])]
    if (
        not thread
        or not thread.isalnum()
        or len(thread) > 128
        or not _MESSAGE_ID.fullmatch(parent)
        or len(subject) > 998
        or len(recipient) > 998
        or re.search(r"[\x00-\x1f\x7f]", subject + recipient)
        or names.count(field) != 1
        or names.count("message-id") != 1
        or names.count("subject") > 1
    ):
        return None
    try:
        parsed = policy.default.header_factory("To", recipient)
        if parsed.defects or len(parsed.addresses) != 1:
            return None
        address = validate_email(
            parsed.addresses[0].addr_spec, check_deliverability=False
        ).normalized
    except (
        EmailNotValidError,
        HeaderParseError,
        ValueError,
        IndexError,
        RecursionError,
    ):
        return None
    # Keep the root and most recent ancestors of long conversations.
    refs = _MESSAGE_ID.findall(headers.get("references", "")[:8192])
    if len(refs) > 16:
        refs = [refs[0], *refs[-15:]]
    if subject and not re.match(r"(?i)^re\s*:", subject):
        subject = "Re: " + subject
    return ReplyContext(address, thread, subject, parent, " ".join([*refs, parent]))


def encode_draft(
    sender: str, to: str, subject: str, body: str, *, reply: ReplyContext | None = None
) -> str:
    message = EmailMessage()
    message["From"] = sender
    message["To"] = to
    message["Subject"] = subject
    if reply:
        message["In-Reply-To"] = reply.parent
        message["References"] = reply.references
    message.set_content(body)
    return base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")
