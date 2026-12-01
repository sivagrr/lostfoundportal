from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory

from .blog_api import unwrap_item, unwrap_list
from .blog_views import BlogLostFoundItemViewSet


class BlogApiAdapterTests(SimpleTestCase):
    @patch("items.blog_api.KEY_FILE")
    @patch.dict("os.environ", {"BLOG_API_KEY": ""})
    def test_missing_key_fails_instead_of_using_sqlite(self, key_file):
        key_file.exists.return_value = False
        request = APIRequestFactory().get("/api/items/")
        response = BlogLostFoundItemViewSet.as_view({"get": "list"})(request)
        self.assertEqual(response.status_code, 503)

    def test_response_envelope_and_fields_are_normalized(self):
        item = unwrap_item({"data": {"id": 7, "fields": {"title": "Blue bag"}}})
        self.assertEqual(item["id"], 7)
        self.assertEqual(item["title"], "Blue bag")
        self.assertEqual(unwrap_list({"data": [{"id": 7, "title": "Blue bag"}]}), [
            unwrap_item({"id": 7, "title": "Blue bag"})
        ])

    def test_custom_model_keeps_id_and_timestamp_when_fields_are_nested(self):
        item = unwrap_item({
            "id": 9,
            "slug": "lostfounditem-keys",
            "created_at": "2026-12-01T10:00:00Z",
            "data": {"title": "Keys", "item_type": "keys"},
        })
        self.assertEqual(item["id"], 9)
        self.assertEqual(item["slug"], "lostfounditem-keys")
        self.assertEqual(item["title"], "Keys")
        self.assertEqual(item["created_at"], "2026-12-01T10:00:00Z")

    @patch("items.blog_views.request_blog_api")
    def test_list_keeps_portal_filters(self, remote_request):
        remote_request.return_value = {"data": [
            {"id": 1, "title": "Blue bag", "category": "lost", "item_type": "bags", "location": "Library"},
            {"id": 2, "title": "Keys", "category": "found", "item_type": "keys", "location": "Gym"},
        ]}
        request = APIRequestFactory().get("/api/items/?category=lost&search=library")
        response = BlogLostFoundItemViewSet.as_view({"get": "list"})(request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [1])

    @patch("items.blog_views.request_blog_api")
    def test_create_nests_fields_for_custom_model(self, remote_request):
        remote_request.return_value = {"data": {"id": 10, "data": {"title": "Blue book"}}}
        report = {
            "title": "Blue book",
            "description": "A school book",
            "category": "found",
            "item_type": "books",
            "location": "Library",
            "contact_email": "example@example.com",
        }
        request = APIRequestFactory().post("/api/items/", report, format="json")
        response = BlogLostFoundItemViewSet.as_view({"post": "create"})(request)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["id"], 10)
        args, kwargs = remote_request.call_args
        self.assertEqual(args, ("POST",))
        self.assertEqual(kwargs["data"]["data"]["title"], "Blue book")

    @patch("items.blog_views.request_blog_api")
    def test_detail_uses_slug_from_list(self, remote_request):
        remote_request.side_effect = [
            {"data": [{"id": 309, "slug": "lostfounditem-sharpener", "data": {"title": "Sharpener"}}]},
            {"data": {"id": 309, "slug": "lostfounditem-sharpener", "data": {"title": "Sharpener"}}},
        ]
        request = APIRequestFactory().get("/api/items/309/")
        response = BlogLostFoundItemViewSet.as_view({"get": "retrieve"})(request, pk="309")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], 309)
        self.assertEqual(remote_request.call_args.kwargs["item_id"], "lostfounditem-sharpener")
