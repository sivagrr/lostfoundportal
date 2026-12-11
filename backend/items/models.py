from django.db import models
from uuid import uuid4
from pathlib import Path
from django.conf import settings

def report_photo_path(instance, filename):
    return f"report-photos/{uuid4().hex}{Path(filename).suffix.lower()}"


class ReportPhoto(models.Model):
    remote_item_id = models.PositiveBigIntegerField(unique=True)
    image = models.ImageField(upload_to=report_photo_path)


class ReportOwnership(models.Model):
    remote_item_id = models.PositiveBigIntegerField(unique=True, db_index=True)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="portal_reports")
    created_at = models.DateTimeField(auto_now_add=True)


class ReportFlag(models.Model):
    class Reason(models.TextChoices):
        INAPPROPRIATE = "inappropriate", "Inappropriate content"
        SPAM = "spam", "Spam"
        MISLEADING = "misleading", "Misleading report"
        OTHER = "other", "Other"

    remote_item_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    item = models.ForeignKey("LostFoundItem", null=True, blank=True, on_delete=models.CASCADE, related_name="flags")
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="report_flags")
    reason = models.CharField(max_length=20, choices=Reason.choices)
    details = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["remote_item_id", "reporter"], name="one_flag_per_user_per_report"),
            models.UniqueConstraint(fields=["item", "reporter"], name="one_local_flag_per_user_per_report"),
        ]

class LostFoundItem(models.Model):
    class Category(models.TextChoices):
        LOST = "lost", "Lost"
        FOUND = "found", "Found"

    class ItemType(models.TextChoices):
        BAGS = "bags", "Bags"
        BOOKS = "books", "Books"
        TOOLS = "tools", "Tools"
        PENCIL = "pencil", "Pencil"
        PEN = "pen", "Pen"
        CLOTHES = "clothes", "Clothes"
        KEYS = "keys", "Keys"
        WATCHES = "watches", "Watches"
        OTHERS = "others", "Others"

    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(max_length=5, choices=Category.choices)
    item_type = models.CharField(
        max_length=7, choices=ItemType.choices, default=ItemType.OTHERS
    )
    location = models.CharField(max_length=200)
    contact_email = models.EmailField()
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="local_reports")
    image = models.ImageField(upload_to=report_photo_path, null=True, blank=True)
    imported_image = models.BinaryField(null=True, blank=True, editable=False)
    imported_image_content_type = models.CharField(max_length=20, blank=True, editable=False)
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title

class EmailVerification(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="email_verification",
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    token_hash = models.CharField(max_length=64, blank=True)
    token_expires_at = models.DateTimeField(null=True, blank=True)
    last_sent_at = models.DateTimeField(null=True, blank=True)


class BlogPost(models.Model):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    description = models.TextField(blank=True)
    content = models.TextField()
    image = models.ImageField(upload_to="blog-images/", blank=True)
    category = models.CharField(max_length=100, blank=True)
    author = models.CharField(max_length=100, blank=True)
    is_published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.title
