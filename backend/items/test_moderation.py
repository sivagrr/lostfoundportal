from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from .models import ReportFlag


class ModerationTests(TestCase):
    def setUp(self):
        self.staff = get_user_model().objects.create_user(username="moderator", is_staff=True)
        self.member = get_user_model().objects.create_user(username="member")
        self.url = reverse("moderate-reports")

    @patch("items.moderation.request_blog_api")
    def test_only_staff_can_open_moderation(self, remote_request):
        self.client.force_login(self.member)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 302)
        remote_request.assert_not_called()

    @patch("items.blog_views.request_blog_api")
    def test_staff_sees_flagged_report(self, remote_request):
        ReportFlag.objects.create(remote_item_id=7, reporter=self.member, reason="spam", details="Unrelated")
        remote_request.return_value = {"data": [{"id": 7, "slug": "blue-book", "title": "Blue book", "category": "lost", "item_type": "books", "created_at": "2026-12-04T10:00:00Z"}]}
        self.client.force_login(self.staff)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Blue book")
        self.assertContains(response, "Unrelated")

    @patch("items.blog_views.request_blog_api")
    @patch("items.moderation.request_blog_api")
    def test_staff_can_delete_flagged_report(self, action_request, list_request):
        ReportFlag.objects.create(remote_item_id=7, reporter=self.member, reason="spam")
        list_request.return_value = {"data": [{"id": 7, "slug": "blue-book"}]}
        self.client.force_login(self.staff)
        response = self.client.post(self.url, {"action": "delete", "report_id": "7"})
        self.assertRedirects(response, self.url, fetch_redirect_response=False)
        action_request.assert_called_once_with("DELETE", item_id="blue-book")
        self.assertFalse(ReportFlag.objects.filter(remote_item_id=7).exists())

    @patch("items.blog_views.request_blog_api")
    @patch("items.moderation.request_blog_api")
    def test_staff_edit_preserves_dashboard_field_layout(self, action_request, list_request):
        list_request.return_value = {"data": [{"id": 7, "slug": "blue-book"}]}
        action_request.return_value = {"id": 7, "data": {"category": "books", "item_type": "I found an item"}}
        self.client.force_login(self.staff)
        response = self.client.post(self.url, {
            "action": "edit", "report_id": "7", "title": "Updated book",
            "description": "Book found at the library", "category": "found", "item_type": "books",
            "location": "Library", "contact_email": "reporter@example.com",
        })
        self.assertRedirects(response, self.url, fetch_redirect_response=False)
        patch_data = action_request.call_args.kwargs["data"]["data"]
        self.assertEqual(patch_data["category"], "books")
        self.assertEqual(patch_data["item_type"], "I found an item")
        self.assertEqual(patch_data["title"], "Updated book")
