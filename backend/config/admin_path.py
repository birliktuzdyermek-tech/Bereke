import re


def admin_path(raw):
    """URL prefix of the Django admin, from DJANGO_ADMIN_PATH. Letters, digits, '-', '_' and '/' only; anything else falls back to "admin/".
    A hard-to-guess prefix is not real two-factor login, but it keeps the login form away from bots that probe /admin/."""
    value = (raw or "").strip().strip("/")
    if not value or not re.fullmatch(r"[A-Za-z0-9_\-/]{1,60}", value) or "//" in value:
        value = "admin"
    return value + "/"
