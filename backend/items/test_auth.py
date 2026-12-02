import json

from django.contrib.auth import get_user_model
from django.test import Client, TestCase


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

    def test_signup_creates_regular_user_and_session(self):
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
        self.assertEqual(self.client.get("/api/auth/me/").json()["username"], "new_member")

        self.token = self.client.get("/api/auth/csrf/").json()["csrfToken"]
        logout = self.post("/api/auth/logout/", {})
        self.assertEqual(logout.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_login_uses_existing_account(self):
        get_user_model().objects.create_user("existing", password="A-long-test-password-743!")
        response = self.post("/api/auth/login/", {
            "username": "existing", "password": "A-long-test-password-743!",
        })
        self.assertEqual(response.status_code, 200)
        self.assertTrue(self.client.get("/api/auth/me/").json()["authenticated"])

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
