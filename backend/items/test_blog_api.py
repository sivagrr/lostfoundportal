from unittest.mock import patch
from io import BytesIO
from tempfile import TemporaryDirectory

from django.test import TestCase, override_settings
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIRequestFactory
from rest_framework.test import force_authenticate

from .blog_api import unwrap_item, unwrap_list
from .blog_views import BlogLostFoundItemViewSet
from .models import ReportOwnership, ReportPhoto, ReportFlag


class BlogApiAdapterTests(TestCase):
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

    def test_dashboard_record_with_reversed_fields_and_uploaded_image(self):
        item = unwrap_item({
            "id": 330,
            "data": {
                "title": "Book", "category": "books", "item_type": "I found an item",
                "image": {"url": "https://example.com/book.webp"},
            },
        })
        self.assertEqual(item["category"], "found")
        self.assertEqual(item["item_type"], "books")
        self.assertEqual(item["image_url"], "https://example.com/book.webp")

    @patch("items.blog_views.request_blog_api")
    def test_dashboard_photo_and_fields_reach_list_response(self, remote_request):
        remote_request.return_value = {"data": [{"id": 330, "data": {
            "title": "Book", "category": "books", "item_type": "I found an item",
            "image": {"url": "https://example.com/book.webp"},
        }}]}
        response = BlogLostFoundItemViewSet.as_view({"get": "list"})(APIRequestFactory().get("/api/items/?category=found&item_type=books"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["image_url"], "https://example.com/book.webp")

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
        user = get_user_model().objects.create_user(username="member")
        force_authenticate(request, user=user)
        response = BlogLostFoundItemViewSet.as_view({"post": "create"})(request)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["id"], 10)
        self.assertEqual(ReportOwnership.objects.get(remote_item_id=10).owner, user)
        args, kwargs = remote_request.call_args
        self.assertEqual(args, ("POST",))
        self.assertEqual(kwargs["data"]["data"]["title"], "Blue book")

    @patch("items.blog_views.request_blog_api")
    def test_anonymous_cannot_create_report(self, remote_request):
        request = APIRequestFactory().post("/api/items/", {}, format="json")
        response = BlogLostFoundItemViewSet.as_view({"post": "create"})(request)
        self.assertIn(response.status_code, (401, 403))
        remote_request.assert_not_called()

    @patch("items.blog_views.request_blog_api")
    def test_one_photo_is_saved_and_returned_with_report(self, remote_request):
        remote_request.return_value = {"data": {"id": 42, "slug": "blue-book", "title": "Blue book"}}
        output = BytesIO()
        Image.new("RGB", (12, 12), "blue").save(output, format="PNG")
        report = {
            "title": "Blue book", "description": "School book", "category": "lost",
            "item_type": "books", "location": "Library", "contact_email": "person@example.com",
            "image": SimpleUploadedFile("book.png", output.getvalue(), content_type="image/png"),
        }
        request = APIRequestFactory().post("/api/items/", report, format="multipart")
        force_authenticate(request, user=get_user_model().objects.create_user(username="member"))
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            response = BlogLostFoundItemViewSet.as_view({"post": "create"})(request)
            self.assertEqual(response.status_code, 201)
            self.assertIn("/media/report-photos/", response.data["image_url"])
            self.assertTrue(ReportPhoto.objects.get(remote_item_id=42).image.storage.exists(
                ReportPhoto.objects.get(remote_item_id=42).image.name
            ))
            self.assertNotIn("image", remote_request.call_args.kwargs["data"]["data"])

    @patch("items.blog_views.request_blog_api")
    def test_invalid_photo_does_not_create_remote_report(self, remote_request):
        report = {
            "title": "Blue book", "description": "School book", "category": "lost",
            "item_type": "books", "location": "Library", "contact_email": "person@example.com",
            "image": SimpleUploadedFile("book.png", b"not an image", content_type="image/png"),
        }
        request = APIRequestFactory().post("/api/items/", report, format="multipart")
        force_authenticate(request, user=get_user_model().objects.create_user(username="member"))
        response = BlogLostFoundItemViewSet.as_view({"post": "create"})(request)
        self.assertEqual(response.status_code, 400)
        remote_request.assert_not_called()

    @patch("items.blog_views.request_blog_api")
    def test_anonymous_cannot_change_report(self, remote_request):
        request = APIRequestFactory().patch("/api/items/42/", {"is_resolved": True}, format="json")
        response = BlogLostFoundItemViewSet.as_view({"patch": "partial_update"})(request, pk="42")
        self.assertIn(response.status_code, (401, 403))
        remote_request.assert_not_called()

    @patch("items.blog_views.request_blog_api")
    def test_signed_in_user_can_flag_report_once(self, remote_request):
        remote_request.side_effect = [
            {"data": [{"id": 7, "slug": "blue-book"}]},
            {"data": {"id": 7, "slug": "blue-book", "title": "Blue book"}},
            {"data": [{"id": 7, "slug": "blue-book"}]},
            {"data": {"id": 7, "slug": "blue-book", "title": "Blue book"}},
        ]
        user = get_user_model().objects.create_user(username="flagger")
        view = BlogLostFoundItemViewSet.as_view({"post": "flag"})
        for expected_status in (201, 409):
            request = APIRequestFactory().post("/api/items/7/flag/", {"reason": "spam", "details": "Unrelated"}, format="json")
            force_authenticate(request, user=user)
            self.assertEqual(view(request, pk="7").status_code, expected_status)
        self.assertEqual(ReportFlag.objects.filter(remote_item_id=7).count(), 1)

    @patch("items.blog_views.request_blog_api")
    def test_anonymous_user_cannot_flag_report(self, remote_request):
        request = APIRequestFactory().post("/api/items/7/flag/", {"reason": "spam"}, format="json")
        response = BlogLostFoundItemViewSet.as_view({"post": "flag"})(request, pk="7")
        self.assertIn(response.status_code, (401, 403))
        remote_request.assert_not_called()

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

    @patch("items.blog_views.request_blog_api")
    def test_my_reports_only_returns_owned_items(self, remote_request):
        user = get_user_model().objects.create_user(username="owner")
        ReportOwnership.objects.create(remote_item_id=7, owner=user)
        remote_request.return_value = {"data": [
            {"id": 7, "title": "My bag"}, {"id": 8, "title": "Another bag"},
        ]}
        request = APIRequestFactory().get("/api/items/my-reports/")
        force_authenticate(request, user=user)
        response = BlogLostFoundItemViewSet.as_view({"get": "my_reports"})(request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [7])
        self.assertTrue(response.data[0]["can_manage"])

    @patch("items.blog_views.request_blog_api")
    def test_other_member_cannot_update_owned_report(self, remote_request):
        owner = get_user_model().objects.create_user(username="owner")
        other = get_user_model().objects.create_user(username="other")
        ReportOwnership.objects.create(remote_item_id=7, owner=owner)
        request = APIRequestFactory().patch("/api/items/7/", {"is_resolved": True}, format="json")
        force_authenticate(request, user=other)
        response = BlogLostFoundItemViewSet.as_view({"patch": "partial_update"})(request, pk="7")
        self.assertEqual(response.status_code, 403)
        remote_request.assert_not_called()

    @patch("items.blog_views.request_blog_api")
    def test_owner_can_edit_report(self, remote_request):
        owner = get_user_model().objects.create_user(username="editor")
        ReportOwnership.objects.create(remote_item_id=7, owner=owner)
        remote_request.side_effect = [
            {"data": [{"id": 7, "slug": "blue-book", "title": "Blue book"}]},
            {"data": {"id": 7, "slug": "blue-book", "title": "Updated book"}},
        ]
        request = APIRequestFactory().patch("/api/items/7/", {"title": "Updated book"}, format="json")
        force_authenticate(request, user=owner)
        response = BlogLostFoundItemViewSet.as_view({"patch": "partial_update"})(request, pk="7")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["title"], "Updated book")
        self.assertEqual(remote_request.call_args.args, ("PATCH",))
        self.assertEqual(remote_request.call_args.kwargs["data"]["data"]["title"], "Updated book")

    @patch("items.blog_views.request_blog_api")
    def test_only_owner_can_delete_report(self, remote_request):
        owner = get_user_model().objects.create_user(username="deleting_owner")
        other = get_user_model().objects.create_user(username="deleting_other")
        ReportOwnership.objects.create(remote_item_id=7, owner=owner)
        view = BlogLostFoundItemViewSet.as_view({"delete": "destroy"})
        denied = APIRequestFactory().delete("/api/items/7/")
        force_authenticate(denied, user=other)
        self.assertEqual(view(denied, pk="7").status_code, 403)
        remote_request.assert_not_called()

        remote_request.side_effect = [
            {"data": [{"id": 7, "slug": "blue-book"}]},
            {},
        ]
        allowed = APIRequestFactory().delete("/api/items/7/")
        force_authenticate(allowed, user=owner)
        self.assertEqual(view(allowed, pk="7").status_code, 204)
        self.assertFalse(ReportOwnership.objects.filter(remote_item_id=7).exists())
        self.assertEqual(remote_request.call_args.args, ("DELETE",))

    @patch("items.blog_views.request_blog_api")
    def test_matches_work_for_lost_and_found_reports(self, remote_request):
        reports = [
            {"id": 1, "slug": "lost-key", "title": "Golden key", "category": "lost", "item_type": "keys", "location": "Hall", "is_resolved": False},
            {"id": 2, "slug": "found-key", "title": "Gold key", "category": "found", "item_type": "keys", "location": "Hall", "is_resolved": False},
            {"id": 3, "slug": "resolved-key", "title": "Key", "category": "found", "item_type": "keys", "location": "Hall", "is_resolved": True},
        ]
        view = BlogLostFoundItemViewSet.as_view({"get": "matches"})
        for report_id, expected_id in ((1, 2), (2, 1)):
            with self.subTest(report_id=report_id):
                remote_request.side_effect = [
                    {"data": reports},
                    {"data": reports[report_id - 1]},
                    {"data": reports},
                ]
                response = view(APIRequestFactory().get(f"/api/items/{report_id}/matches/"), pk=str(report_id))
                self.assertEqual(response.status_code, 200)
                self.assertEqual([item["id"] for item in response.data], [expected_id])
                self.assertIn("image_url", response.data[0])
