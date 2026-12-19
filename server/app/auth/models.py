"""Browser identity, session, and pending OAuth records."""

from dataclasses import dataclass
from typing import NotRequired, TypedDict


class User(TypedDict):
    id: str
    email: str
    name: str
    picture: NotRequired[str]
    contactPhotos: NotRequired[bool]


@dataclass(frozen=True)
class PendingLogin:
    verifier: str
    nonce: str
    expires_at: int
    return_to_dev: bool = False
    contact_photos: bool = False


@dataclass(frozen=True)
class Session:
    user: User
    expires_at: int
    generation: str = ""
