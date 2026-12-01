from django.test import TestCase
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

        response = self.client.get("/api/local-items/?item_type=tools")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [tool.id])

    def test_matching_includes_same_hashtag(self):
        lost = self.make_item("Green satchel", "lost", "bags", "Gym")
        found = self.make_item("Black rucksack", "found", "bags", "Office")

        response = self.client.get(f"/api/local-items/{found.id}/matches/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [lost.id])

    def test_others_does_not_create_a_match_by_itself(self):
        self.make_item("Green satchel", "lost", "others", "Gym")
        found = self.make_item("Black rucksack", "found", "others", "Office")

        response = self.client.get(f"/api/local-items/{found.id}/matches/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])
