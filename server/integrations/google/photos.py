"""Photos from verified Google profiles and the signed-in user's contacts."""

import re

CONTACT_PHOTOS_SCOPE = "https://www.googleapis.com/auth/contacts.readonly"


def google_photo_url(value: object) -> str | None:
    # Accept only Google's HTTPS photo hosts, never a sender-supplied URL.
    if (
        isinstance(value, str)
        and len(value) <= 2048
        and re.fullmatch(
            r"https://lh[0-9]+\.googleusercontent\.com/[^\s\\\x00-\x1f\x7f]+", value
        )
    ):
        return value
    return None
