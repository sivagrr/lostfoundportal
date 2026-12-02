"""Session-based accounts for the portal frontend."""

import json

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST


def payload(request):
    try:
        value = json.loads(request.body)
    except (ValueError, UnicodeError):
        return None
    return value if isinstance(value, dict) else None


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
        user.full_clean()
        with transaction.atomic():
            user.save()
    except ValidationError as error:
        messages = error.messages
        return JsonResponse({"detail": messages[0] if messages else "Check your account details."}, status=400)
    except IntegrityError:
        return JsonResponse({"detail": "That username is already in use."}, status=400)

    login(request, user)
    return JsonResponse({"username": user.get_username(), "is_staff": user.is_staff}, status=201)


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
        return JsonResponse({"detail": "Invalid username or password."}, status=400)

    login(request, user)
    return JsonResponse({"username": user.get_username(), "is_staff": user.is_staff})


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
    return JsonResponse({
        "authenticated": True,
        "username": request.user.get_username(),
        "is_staff": request.user.is_staff,
    })
