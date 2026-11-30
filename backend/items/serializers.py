from rest_framework import serializers
from .models import LostFoundItem

class LostFoundItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = LostFoundItem
        fields = [
            "id",
            "title",
            "description",
            "category",
            "item_type",
            "location",
            "contact_email",
            "is_resolved",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
