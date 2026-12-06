from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone

from .models import BlogPost


class LocalBlogTests(TestCase):
    def test_staff_can_publish_from_frontend_api_and_members_cannot(self):
        User = get_user_model()
        member = User.objects.create_user(username="member", password="testpass123")
        staff = User.objects.create_user(username="editor", password="testpass123", is_staff=True)
        payload = {"title": "Finding a lost item", "content": "Start by checking the report details.", "is_published": "true"}
        self.client.force_login(member)
        self.assertEqual(self.client.post("/api/blog/manage/", payload).status_code, 403)
        self.client.force_login(staff)
        created = self.client.post("/api/blog/manage/", payload)
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.client.get("/api/blog/posts/").json()[0]["slug"], "finding-a-lost-item")
        self.assertEqual(self.client.patch(f"/api/blog/manage/{created.json()['id']}/", data='{"is_published": false}', content_type="application/json").status_code, 200)
        self.assertEqual(self.client.get("/api/blog/posts/").json(), [])

    def test_only_published_posts_are_public(self):
        BlogPost.objects.create(title="Draft", slug="draft", content="Work in progress")
        BlogPost.objects.create(title="Guide", slug="guide", content="Read this", is_published=True, published_at=timezone.now())
        listing = self.client.get("/api/blog/posts/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual([post["slug"] for post in listing.json()], ["guide"])
        self.assertEqual(self.client.get("/api/blog/posts/guide/").status_code, 200)
        self.assertEqual(self.client.get("/api/blog/posts/draft/").status_code, 404)
