from django.db import models
from uuid import uuid4
from pathlib import Path


def report_photo_path(instance, filename):
    return f"report-photos/{uuid4().hex}{Path(filename).suffix.lower()}"


class ReportPhoto(models.Model):
    remote_item_id = models.PositiveBigIntegerField(unique=True)
    image = models.ImageField(upload_to=report_photo_path)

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
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title
