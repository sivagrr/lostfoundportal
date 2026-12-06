from rest_framework import serializers
from .models import LostFoundItem

class LostFoundItemSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()

    def get_image_url(self, obj):
        request = self.context.get("request")
        return request.build_absolute_uri(obj.image.url) if request and obj.image else None

    def get_can_manage(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and (request.user.is_staff or obj.owner_id == request.user.pk))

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
            "image",
            "image_url",
            "can_manage",
        ]
        read_only_fields = ["id", "created_at", "image_url", "can_manage"]
