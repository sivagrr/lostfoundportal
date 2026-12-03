import hashlib
import secrets
from datetime import timedelta
from urllib.parse import urlencode

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from .models import EmailVerification


def send_verification_email(user):
    token = secrets.token_urlsafe(32)
    now = timezone.now()

    EmailVerification.objects.update_or_create(
        user=user,
        defaults={
            "token_hash": hashlib.sha256(token.encode()).hexdigest(),
            "token_expires_at": now + timedelta(hours=24),
            "last_sent_at": now,
        },
    )

    query = urlencode({"uid": user.pk, "token": token})
    link = f"{settings.FRONTEND_BASE_URL}/verify-email?{query}"

    sent = send_mail(
        "Verify your Lost & Found account",
        f"Open this link to verify your email:\n\n{link}\n\nThe link expires in 24 hours.",
        None,
        [user.email],
    )
    if sent != 1:
        raise RuntimeError("Verification email was not accepted by the configured mail backend.")
