import re

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.filters import SearchFilter
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticatedOrReadOnly

from .models import LostFoundItem
from .serializers import LostFoundItemSerializer


class LostFoundItemViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticatedOrReadOnly]
    queryset = LostFoundItem.objects.all().order_by("-created_at")
    serializer_class = LostFoundItemSerializer
    filter_backends = [SearchFilter]
    search_fields = ["title", "location"]

    def get_queryset(self):
        queryset = super().get_queryset()
        category = self.request.query_params.get("category")
        item_type = self.request.query_params.get("item_type")

        if category in ["lost", "found"]:
            queryset = queryset.filter(category=category)

        if item_type in LostFoundItem.ItemType.values:
            queryset = queryset.filter(item_type=item_type)

        return queryset

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        found_item = self.get_object()

        if found_item.category != "found":
            return Response(
                {"detail": "Matching is available for found items only."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        found_words = {
            word
            for word in re.findall(r"[a-z0-9]+", found_item.title.lower())
            if len(word) >= 3
        }
        found_location = found_item.location.strip().lower()

        suggestions = []
        lost_items = LostFoundItem.objects.filter(
            category="lost", is_resolved=False
        )

        for lost_item in lost_items:
            lost_words = {
                word
                for word in re.findall(r"[a-z0-9]+", lost_item.title.lower())
                if len(word) >= 3
            }
            shared_words = found_words & lost_words
            same_location = found_location == lost_item.location.strip().lower()
            same_type = (
                found_item.item_type != LostFoundItem.ItemType.OTHERS
                and found_item.item_type == lost_item.item_type
            )

            if shared_words or same_location or same_type:
                suggestions.append(lost_item)

        serializer = self.get_serializer(suggestions, many=True)
        return Response(serializer.data)
