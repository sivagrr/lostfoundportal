from django.db import models

class LostFoundItem(models.Model):
    class Category(models.TextChoices):
        LOST = "lost", "Lost"
        FOUND = "found", "Found"

    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(max_length=5, choices=Category.choices)
    location = models.CharField(max_length=200)
    contact_email = models.EmailField()
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title