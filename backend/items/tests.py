from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from .models import LostFoundItem


class ItemHashtagTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def make_item(self, title, category, item_type="others", location="Library"):
        return LostFoundItem.objects.create(
            title=title,
            description="Test report",
            category=category,
            item_type=item_type,
            location=location,
            contact_email="person@example.com",
        )

    def test_filter_uses_saved_hashtag(self):
        tool = self.make_item("Blue case", "lost", "tools")
        self.make_item("Blue case", "found", "books")

        response = self.client.get("/api/items/?item_type=tools")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [tool.id])

    def test_matching_includes_same_hashtag(self):
        lost = self.make_item("Green satchel", "lost", "bags", "Gym")
        found = self.make_item("Black rucksack", "found", "bags", "Office")

        response = self.client.get(f"/api/items/{found.id}/matches/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [lost.id])

    def test_others_does_not_create_a_match_by_itself(self):
        self.make_item("Green satchel", "lost", "others", "Gym")
        found = self.make_item("Black rucksack", "found", "others", "Office")

        response = self.client.get(f"/api/items/{found.id}/matches/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])


class LocalReportFlowTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user(username="owner", password="strong-pass-123")
        self.other = get_user_model().objects.create_user(username="other", password="strong-pass-123")

    def test_signed_in_report_lifecycle_and_permissions(self):
        payload = {
            "title": "Blue notebook", "description": "Blue cover", "category": "lost",
            "item_type": "books", "location": "Library", "contact_email": "owner@example.com",
        }
        self.assertEqual(self.client.post("/api/items/", payload).status_code, 403)
        self.client.force_login(self.owner)
        created = self.client.post("/api/items/", payload)
        self.assertEqual(created.status_code, 201)
        report_id = created.data["id"]
        self.assertTrue(created.data["can_manage"])
        self.assertEqual([item["id"] for item in self.client.get("/api/items/my-reports/").data], [report_id])
        self.client.force_login(self.other)
        self.assertFalse(self.client.get(f"/api/items/{report_id}/").data["can_manage"])
        self.assertEqual(self.client.patch(f"/api/items/{report_id}/", '{"title":"Changed"}', content_type="application/json").status_code, 403)
        self.assertEqual(self.client.delete(f"/api/items/{report_id}/").status_code, 403)
        self.assertEqual(self.client.post(f"/api/items/{report_id}/flag/", {"reason": "spam"}).status_code, 201)
        self.assertEqual(self.client.post(f"/api/items/{report_id}/flag/", {"reason": "spam"}).status_code, 409)
        self.client.force_login(self.owner)
        self.assertEqual(self.client.patch(f"/api/items/{report_id}/", '{"is_resolved":true}', content_type="application/json").status_code, 200)
        self.assertEqual(self.client.delete(f"/api/items/{report_id}/").status_code, 204)
        self.assertFalse(LostFoundItem.objects.filter(pk=report_id).exists())

    def test_matches_work_from_both_directions(self):
        lost = LostFoundItem.objects.create(title="Blue key", description="Lost", category="lost", item_type="keys", location="Gym", contact_email="a@example.com")
        found = LostFoundItem.objects.create(title="Silver key", description="Found", category="found", item_type="keys", location="Office", contact_email="b@example.com")
        self.assertEqual([item["id"] for item in self.client.get(f"/api/items/{lost.id}/matches/").data], [found.id])
        self.assertEqual([item["id"] for item in self.client.get(f"/api/items/{found.id}/matches/").data], [lost.id])

    def test_imported_photo_is_listed_and_served(self):
        item = LostFoundItem.objects.create(
            title="Blue notebook", description="Blue cover", category="lost", item_type="books",
            location="Library", contact_email="owner@example.com",
            imported_image=b"image-bytes", imported_image_content_type="image/png",
        )
        detail = self.client.get(f"/api/items/{item.id}/")
        self.assertTrue(detail.data["image_url"].endswith(f"/api/items/{item.id}/photo/"))
        photo = self.client.get(f"/api/items/{item.id}/photo/")
        self.assertEqual(photo.status_code, 200)
        self.assertEqual(photo["Content-Type"], "image/png")
        self.assertEqual(photo.content, b"image-bytes")
