"""Validation for mail HTTP requests."""

from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator

from app.mail.formatting import MAX_INLINE_IMAGES

MailFolder = Literal["inbox", "sent", "archive", "trash", "starred", "label"]

MailLabelId = Annotated[
    str, StringConstraints(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")
]


class MailSearch(BaseModel):
    folder: MailFolder = "inbox"
    unread: bool = False
    label_id: MailLabelId | None = None
    query: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=512)
    ]
    page_token: str = Field(default="", max_length=2048)


class ContactPhotoRequest(BaseModel):
    addresses: list[
        Annotated[
            str,
            StringConstraints(max_length=254, pattern=r"^[^\s<>,@]+@[^\s<>,@]+$"),
        ]
    ] = Field(min_length=1, max_length=20)


class InlineImageRequest(BaseModel):
    attachment_ids: list[
        Annotated[
            str,
            StringConstraints(
                min_length=1, max_length=2048, pattern=r"^[A-Za-z0-9_=-]+$"
            ),
        ]
    ] = Field(min_length=1, max_length=MAX_INLINE_IMAGES)


class MailLabelChange(BaseModel):
    label_id: MailLabelId
    applied: bool


class MailReply(BaseModel):
    to: EmailStr
    body: str = Field(min_length=1, max_length=100_000)

    @field_validator("body")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Write a reply first.")
        return value


class MailDraft(BaseModel):
    to: EmailStr
    subject: str = Field(max_length=998)
    body: str = Field(min_length=1, max_length=100_000)

    @field_validator("subject", "to")
    @classmethod
    def no_header_injection(cls, value: str) -> str:
        if "\r" in value or "\n" in value:
            raise ValueError("Mail headers must be a single line")
        return value
