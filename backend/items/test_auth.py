import json
from datetime import timedelta
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import Client, TestCase, override_settings
from django.utils import timezone


class PortalAuthTests(TestCase):
    origin = "http://localhost:3000"

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        response = self.client.get("/api/auth/csrf/", HTTP_ORIGIN=self.origin)
        self.token = response.json()["csrfToken"]

    def post(self, path, data, with_csrf=True):
        headers = {"HTTP_ORIGIN": self.origin}
        if with_csrf:
            headers["HTTP_X_CSRFTOKEN"] = self.token
        return self.client.post(path, json.dumps(data), content_type="application/json", **headers)

    @override_settings(MAILERS={"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}})
    def test_signup_creates_inactive_user_and_sends_verification_email(self):
        response = self.post("/api/auth/signup/", {
            "username": "new_member",
            "email": "member@example.com",
            "password": "A-long-test-password-743!",
        })
        self.assertEqual(response.status_code, 201)
        user = get_user_model().objects.get(username="new_member")
        self.assertTrue(user.check_password("A-long-test-password-743!"))
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_active)
        self.assertTrue(user.email_verification.token_hash)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/verify-email?", mail.outbox[0].body)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        login_attempt = self.post("/api/auth/login/", {
            "username": "new_member", "password": "A-long-test-password-743!",
        })
        self.assertEqual(login_attempt.status_code, 403)
        self.assertIn("verify your email", login_attempt.json()["detail"])
        wrong_password = self.post("/api/auth/login/", {
            "username": "new_member", "password": "wrong-password",
        })
        self.assertEqual(wrong_password.status_code, 400)
        self.assertEqual(wrong_password.json()["detail"], "Invalid username or password.")

    @override_settings(MAILERS={"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}})
    def test_resend_verification_rotates_token_after_cooldown(self):
        self.post("/api/auth/signup/", {
            "username": "new_member", "email": "member@example.com",
            "password": "A-long-test-password-743!",
        })
        verification = get_user_model().objects.get(username="new_member").email_verification
        original_hash = verification.token_hash
        immediate = self.post("/api/auth/resend-verification/", {"username": "new_member"})
        self.assertEqual(immediate.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        verification.last_sent_at = timezone.now() - timedelta(minutes=2)
        verification.save(update_fields=["last_sent_at"])
        sent = self.post("/api/auth/resend-verification/", {"username": "new_member"})
        self.assertEqual(sent.status_code, 200)
        self.assertEqual(len(mail.outbox), 2)
        verification.refresh_from_db()
        self.assertNotEqual(verification.token_hash, original_hash)
        unknown = self.post("/api/auth/resend-verification/", {"username": "missing"})
        self.assertEqual(unknown.json(), sent.json())
        self.assertEqual(len(mail.outbox), 2)

    def test_login_uses_existing_account(self):
        get_user_model().objects.create_user("existing", email="member@example.com", password="A-long-test-password-743!")
        response = self.post("/api/auth/login/", {
            "username": "existing", "password": "A-long-test-password-743!",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["email"], "member@example.com")
        profile = self.client.get("/api/auth/me/").json()
        self.assertTrue(profile["authenticated"])
        self.assertEqual(profile["email"], "member@example.com")
        self.assertTrue(profile["date_joined"])

    @override_settings(MAILERS={"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}})
    def test_email_link_activates_account_once(self):
        self.post("/api/auth/signup/", {
            "username": "new_member", "email": "member@example.com",
            "password": "A-long-test-password-743!",
        })
        link = next(word for word in mail.outbox[0].body.split() if "/verify-email?" in word)
        values = parse_qs(urlparse(link).query)
        details = {"uid": values["uid"][0], "token": values["token"][0]}

        invalid = self.post("/api/auth/verify-email/", {**details, "token": "wrong"})
        self.assertEqual(invalid.status_code, 400)
        response = self.post("/api/auth/verify-email/", details)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(get_user_model().objects.get(username="new_member").is_active)
        self.assertEqual(self.post("/api/auth/verify-email/", details).status_code, 400)
        login = self.post("/api/auth/login/", {
            "username": "new_member", "password": "A-long-test-password-743!",
        })
        self.assertEqual(login.status_code, 200)

    @override_settings(MAILERS={"default": {"BACKEND": "django.core.mail.backends.locmem.EmailBackend"}})
    def test_expired_email_link_is_rejected(self):
        self.post("/api/auth/signup/", {
            "username": "new_member", "email": "member@example.com",
            "password": "A-long-test-password-743!",
        })
        user = get_user_model().objects.get(username="new_member")
        verification = user.email_verification
        verification.token_expires_at = timezone.now() - timedelta(seconds=1)
        verification.save(update_fields=["token_expires_at"])
        link = next(word for word in mail.outbox[0].body.split() if "/verify-email?" in word)
        values = parse_qs(urlparse(link).query)
        response = self.post("/api/auth/verify-email/", {
            "uid": values["uid"][0], "token": values["token"][0],
        })
        self.assertEqual(response.status_code, 400)
        user.refresh_from_db()
        self.assertFalse(user.is_active)

    def test_signup_rejects_weak_password_and_duplicate_username(self):
        get_user_model().objects.create_user("existing", password="A-long-test-password-743!")
        weak = self.post("/api/auth/signup/", {
            "username": "new_member", "email": "member@example.com", "password": "123",
        })
        duplicate = self.post("/api/auth/signup/", {
            "username": "Existing", "email": "member@example.com", "password": "A-long-test-password-743!",
        })
        self.assertEqual(weak.status_code, 400)
        self.assertEqual(duplicate.status_code, 400)

    def test_post_requires_csrf(self):
        response = self.post("/api/auth/login/", {"username": "a", "password": "b"}, with_csrf=False)
        self.assertEqual(response.status_code, 403)

    def test_signup_rolls_back_when_email_delivery_fails(self):
        with patch("items.verification_email.send_mail", side_effect=OSError("SMTP unavailable")):
            response = self.post("/api/auth/signup/", {
                "username": "new_member", "email": "member@example.com",
                "password": "A-long-test-password-743!",
            })
        self.assertEqual(response.status_code, 503)
        self.assertFalse(get_user_model().objects.filter(username="new_member").exists())
