from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from .models import LostFoundItem, ReportFlag


class ModerationTests(TestCase):
    def setUp(self):
        users = get_user_model()
        self.staff = users.objects.create_user(username="moderator", is_staff=True)
        self.member = users.objects.create_user(username="member")
        self.item = LostFoundItem.objects.create(
            title="Blue book", description="Found by library", category="found",
            item_type="books", location="Library", contact_email="person@example.com",
            owner=self.member,
        )
        self.url = reverse("moderate-reports")

    def test_only_staff_can_open_moderation(self):
        self.client.force_login(self.member)
        self.assertEqual(self.client.get(self.url).status_code, 302)

    def test_staff_sees_flagged_report(self):
        ReportFlag.objects.create(item=self.item, reporter=self.member, reason="spam", details="Unrelated")
        self.client.force_login(self.staff)
        response = self.client.get(self.url)
        self.assertContains(response, "Blue book")
        self.assertContains(response, "Unrelated")

    def test_staff_can_delete_flagged_report(self):
        ReportFlag.objects.create(item=self.item, reporter=self.member, reason="spam")
        self.client.force_login(self.staff)
        response = self.client.post(self.url, {"action": "delete", "report_id": str(self.item.pk)})
        self.assertRedirects(response, self.url, fetch_redirect_response=False)
        self.assertFalse(LostFoundItem.objects.filter(pk=self.item.pk).exists())
        self.assertFalse(ReportFlag.objects.filter(item_id=self.item.pk).exists())

    def test_staff_can_edit_report(self):
        self.client.force_login(self.staff)
        response = self.client.post(self.url, {
            "action": "edit", "report_id": str(self.item.pk), "title": "Updated book",
            "description": "Book found at the library", "category": "found", "item_type": "books",
            "location": "Library", "contact_email": "reporter@example.com",
        })
        self.assertRedirects(response, self.url, fetch_redirect_response=False)
        self.item.refresh_from_db()
        self.assertEqual(self.item.title, "Updated book")
