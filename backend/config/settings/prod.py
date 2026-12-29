import os
from .base import *  # noqa: F403,F401

DEBUG = False

if os.environ.get("DJANGO_SECRET_KEY", "") in {"", "replace-me-with-a-long-random-string", "insecure-dev-key-change-in-env"}:
    raise RuntimeError("DJANGO_SECRET_KEY must be set to a secure random value in production.")

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
