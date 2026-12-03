"""Session-based accounts for the portal frontend."""

import json
import hashlib
import secrets
import smtplib
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from django.utils import timezone
from .models import EmailVerification
from .verification_email import send_verification_email


def payload(request):
    try:
        value = json.loads(request.body)
    except (ValueError, UnicodeError):
        return None
    return value if isinstance(value, dict) else None


def account_details(user):
    return {
        "username": user.get_username(),
        "email": user.email,
        "date_joined": user.date_joined.isoformat(),
        "is_staff": user.is_staff,
    }


@require_GET
@never_cache
@ensure_csrf_cookie
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
@never_cache
def signup(request):
    data = payload(request)
    if data is None:
        return JsonResponse({"detail": "Send valid JSON."}, status=400)

    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip()
    password = data.get("password", "")
    if not username or not email or not isinstance(password, str):
        return JsonResponse({"detail": "Username, email, and password are required."}, status=400)

    User = get_user_model()
    if User.objects.filter(username__iexact=username).exists():
        return JsonResponse({"detail": "That username is already in use."}, status=400)

    user = User(username=username, email=User.objects.normalize_email(email))
    try:
        validate_password(password, user)
        user.set_password(password)
        user.is_active = False
        user.full_clean()
        with transaction.atomic():
            user.save()
            send_verification_email(user)
    except ValidationError as error:
        messages = error.messages
        return JsonResponse({"detail": messages[0] if messages else "Check your account details."}, status=400)
    except IntegrityError:
        return JsonResponse({"detail": "That username is already in use."}, status=400)
    except (OSError, smtplib.SMTPException, RuntimeError):
        return JsonResponse({"detail": "Verification email could not be sent. Please try again later."}, status=503)
    return JsonResponse(
        {"detail": "Account created. Check your email for the verification link.", "delivery": settings.EMAIL_DELIVERY_MODE},
        status=201,
    )


@require_POST
@never_cache
def verify_email(request):
    data = payload(request)
    if data is None:
        return JsonResponse({"detail": "Send valid JSON."}, status=400)
    try:
        user_id = int(data.get("uid"))
    except (TypeError, ValueError):
        return JsonResponse({"detail": "Invalid or expired verification link."}, status=400)
    token = data.get("token")
    if not isinstance(token, str) or not token or len(token) > 256:
        return JsonResponse({"detail": "Invalid or expired verification link."}, status=400)

    with transaction.atomic():
        try:
            verification = EmailVerification.objects.select_for_update().select_related("user").get(user_id=user_id)
        except EmailVerification.DoesNotExist:
            return JsonResponse({"detail": "Invalid or expired verification link."}, status=400)
        digest = hashlib.sha256(token.encode()).hexdigest()
        if (
            verification.verified_at is not None
            or not verification.token_hash
            or verification.token_expires_at is None
            or verification.token_expires_at <= timezone.now()
            or not secrets.compare_digest(verification.token_hash, digest)
        ):
            return JsonResponse({"detail": "Invalid or expired verification link."}, status=400)
        verification.verified_at = timezone.now()
        verification.token_hash = ""
        verification.token_expires_at = None
        verification.save(update_fields=["verified_at", "token_hash", "token_expires_at"])
        verification.user.is_active = True
        verification.user.save(update_fields=["is_active"])

    return JsonResponse({"detail": "Email verified. You can now log in."})


@require_POST
@never_cache
def resend_verification(request):
    data = payload(request)
    if data is None:
        return JsonResponse({"detail": "Send valid JSON."}, status=400)
    username = str(data.get("username", "")).strip()
    generic = {"detail": "If this account awaits verification, a link has been sent or can be requested after one minute.", "delivery": settings.EMAIL_DELIVERY_MODE}
    user = get_user_model().objects.filter(username__iexact=username).first() if username else None
    if user and not user.is_active and user.email:
        verification = EmailVerification.objects.filter(user=user, verified_at__isnull=True).first()
        if verification and (not verification.last_sent_at or verification.last_sent_at <= timezone.now() - timedelta(minutes=1)):
            try:
                with transaction.atomic():
                    send_verification_email(user)
            except (OSError, smtplib.SMTPException, RuntimeError):
                return JsonResponse({"detail": "Verification email could not be sent. Please try again later."}, status=503)
    return JsonResponse(generic)


@require_POST
@never_cache
def sign_in(request):
    data = payload(request)
    if data is None:
        return JsonResponse({"detail": "Send valid JSON."}, status=400)

    username = str(data.get("username", "")).strip()
    password = data.get("password", "")
    user = authenticate(request, username=username, password=password) if isinstance(password, str) else None
    if user is None:
        candidate = get_user_model().objects.filter(username__iexact=username).first() if username else None
        if (
            candidate and isinstance(password, str) and candidate.check_password(password)
            and not candidate.is_active
            and EmailVerification.objects.filter(user=candidate, verified_at__isnull=True).exists()
        ):
            return JsonResponse({"detail": "Please verify your email before logging in."}, status=403)
        return JsonResponse({"detail": "Invalid username or password."}, status=400)

    login(request, user)
    return JsonResponse(account_details(user))


@require_POST
@never_cache
def sign_out(request):
    logout(request)
    return JsonResponse({"detail": "Signed out."})


@require_GET
@never_cache
def me(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False}, status=401)
    return JsonResponse({"authenticated": True, **account_details(request.user)})
