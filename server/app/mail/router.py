"""Authenticated Gmail mailbox endpoints."""

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request

from app.auth.rate_limit import limit_requests
from app.auth.security import require_origin, require_user
from app.auth.store import AuthStore
from app.config import Settings
from app.mail.schemas import (
    ContactPhotoRequest,
    InlineImageRequest,
    MailDraft,
    MailFolder,
    MailLabelChange,
    MailLabelId,
    MailReply,
    MailSearch,
)
from app.mail.service import GmailService


def validate_message_id(message_id: str) -> None:
    if not message_id.isalnum() or len(message_id) > 128:
        raise HTTPException(400, "Invalid message ID")


def create_mail_router(
    settings: Settings,
    store: AuthStore,
    mail_service: Callable[[], GmailService],
) -> APIRouter:
    router = APIRouter()

    @router.get("/api/mail/messages")
    def inbox(
        request: Request,
        page_token: str = Query("", max_length=2048),
        folder: MailFolder = "inbox",
        unread: bool = False,
        label_id: Annotated[MailLabelId | None, Query()] = None,
    ):
        user = require_user(request, store, settings)
        if (folder == "label") != (label_id is not None):
            raise HTTPException(422, "A label ID is required only for the label folder")
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        return mail_service().folder(
            user["id"], folder, page_token, unread=unread, label_id=label_id
        )

    @router.post("/api/mail/search")
    def search(request: Request, search: MailSearch):
        # Keep potentially sensitive search terms out of paths and access logs.
        require_origin(request, settings)
        user = require_user(request, store, settings)
        if (search.folder == "label") != (search.label_id is not None):
            raise HTTPException(422, "A label ID is required only for the label folder")
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        return mail_service().folder(user["id"], **search.model_dump())

    @router.post("/api/mail/contact-photos")
    def contact_photos(request: Request, photos: ContactPhotoRequest):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        if not user.get("contactPhotos"):
            raise HTTPException(403, "Contact photos are disabled.")
        limit_requests(
            store, "contact-photos", user["id"], settings.mail_requests_per_minute
        )
        return mail_service().contact_photos(user["id"], photos.addresses)

    @router.get("/api/mail/messages/{message_id}")
    def read_message(request: Request, message_id: str):
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().message(user["id"], message_id)

    @router.post("/api/mail/messages/{message_id}/inline-images")
    def inline_images(request: Request, message_id: str, images: InlineImageRequest):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().inline_images(
            user["id"], message_id, images.attachment_ids
        )

    @router.get("/api/mail/labels")
    def labels(request: Request):
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        return mail_service().labels(user["id"])

    @router.post("/api/mail/messages/{message_id}/labels")
    def change_label(request: Request, message_id: str, change: MailLabelChange):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().change_label(
            user["id"], message_id, change.label_id, change.applied
        )

    @router.post("/api/mail/messages/{message_id}/trash")
    def trash(request: Request, message_id: str):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().trash(user["id"], message_id)

    @router.post("/api/mail/messages/{message_id}/restore")
    def restore(request: Request, message_id: str):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "mail", user["id"], settings.mail_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().restore(user["id"], message_id)

    @router.post("/api/mail/messages/{message_id}/reply")
    def reply(request: Request, message_id: str, reply: MailReply):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "send", user["id"], settings.send_requests_per_minute)
        validate_message_id(message_id)
        return mail_service().reply(
            user["id"], user["email"], message_id, str(reply.to), reply.body
        )

    @router.post("/api/mail/send")
    def send_mail(request: Request, mail: MailDraft):
        require_origin(request, settings)
        user = require_user(request, store, settings)
        limit_requests(store, "send", user["id"], settings.send_requests_per_minute)
        return mail_service().send(
            user["id"], user["email"], str(mail.to), mail.subject, mail.body
        )

    return router
