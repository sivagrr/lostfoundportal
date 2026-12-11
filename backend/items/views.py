"""Django-backed lost and found reports."""

import re

from django.core.exceptions import ValidationError
from django.http import HttpResponse
from PIL import Image, UnidentifiedImageError
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.filters import SearchFilter
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from .models import LostFoundItem, ReportFlag
from .serializers import LostFoundItemSerializer


def validate_photo(photo):
    if not photo:
        return
    if not 0 < photo.size <= 5 * 1024 * 1024:
        raise ValidationError("Choose an image smaller than 5 MB.")
    try:
        with Image.open(photo) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValidationError("Choose a JPEG, PNG, or WebP image.")
            if image.width * image.height > 20_000_000:
                raise ValidationError("Choose an image smaller than 20 megapixels.")
            image.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise ValidationError("Choose a valid image file.")
    finally:
        photo.seek(0)


class LostFoundItemViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticatedOrReadOnly]
    queryset = LostFoundItem.objects.all().defer("imported_image").order_by("-created_at")
    serializer_class = LostFoundItemSerializer
    filter_backends = [SearchFilter]
    search_fields = ["title", "location"]

    def get_queryset(self):
        queryset = super().get_queryset()
        category = self.request.query_params.get("category")
        item_type = self.request.query_params.get("item_type")
        if category in LostFoundItem.Category.values:
            queryset = queryset.filter(category=category)
        if item_type in LostFoundItem.ItemType.values:
            queryset = queryset.filter(item_type=item_type)
        return queryset

    def _may_manage(self, item):
        user = self.request.user
        return user.is_authenticated and (user.is_staff or item.owner_id == user.pk)

    def _validate_upload(self, request):
        photo = request.FILES.get("image")
        if photo:
            try:
                validate_photo(photo)
            except ValidationError as error:
                return Response({"image": error.messages}, status=status.HTTP_400_BAD_REQUEST)
        return None

    def create(self, request, *args, **kwargs):
        error = self._validate_upload(request)
        if error is not None:
            return error
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def update(self, request, *args, **kwargs):
        item = self.get_object()
        if not self._may_manage(item):
            return Response({"detail": "You can only update your own reports."}, status=403)
        error = self._validate_upload(request)
        if error is not None:
            return error
        if request.FILES.get("image") and str(request.data.get("remove_image", "")).lower() == "true":
            return Response({"image": ["Choose a new image or remove the current one."]}, status=400)
        old_image = item.image.name if item.image else None
        response = super().update(request, *args, **kwargs)
        if response.status_code < 400:
            if str(request.data.get("remove_image", "")).lower() == "true":
                item.image.delete(save=True)
            elif request.FILES.get("image") and old_image and old_image != item.image.name:
                item.image.storage.delete(old_image)
            response.data = self.get_serializer(item).data
        return response

    def partial_update(self, request, *args, **kwargs):
        kwargs["partial"] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        item = self.get_object()
        if not self._may_manage(item):
            return Response({"detail": "You can only delete your own reports."}, status=403)
        image = item.image.name if item.image else None
        response = super().destroy(request, *args, **kwargs)
        if image:
            item.image.storage.delete(image)
        return response

    @action(detail=True, methods=["get"], permission_classes=[])
    def photo(self, request, pk=None):
        item = self.get_object()
        if not item.imported_image:
            return Response({"detail": "Photo not found."}, status=404)
        response = HttpResponse(bytes(item.imported_image), content_type=item.imported_image_content_type or "application/octet-stream")
        response["Cache-Control"] = "public, max-age=3600"
        response["X-Content-Type-Options"] = "nosniff"
        return response

    @action(detail=False, methods=["get"], url_path="my-reports", permission_classes=[IsAuthenticated])
    def my_reports(self, request):
        reports = self.get_queryset().filter(owner=request.user)
        return Response(self.get_serializer(reports, many=True).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def flag(self, request, pk=None):
        item = self.get_object()
        reason = request.data.get("reason")
        details = request.data.get("details", "")
        if reason not in ReportFlag.Reason.values or not isinstance(details, str) or len(details) > 500:
            return Response({"detail": "Choose a valid reason and keep details under 500 characters."}, status=400)
        if ReportFlag.objects.filter(item=item, reporter=request.user).exists():
            return Response({"detail": "You have already flagged this report."}, status=409)
        ReportFlag.objects.create(item=item, reporter=request.user, reason=reason, details=details.strip())
        return Response({"detail": "Flag sent to the moderators."}, status=201)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        source = self.get_object()
        if source.is_resolved:
            return Response([])
        opposite = "found" if source.category == "lost" else "lost"
        candidates = LostFoundItem.objects.filter(category=opposite, is_resolved=False).exclude(pk=source.pk)
        words = lambda title: {word for word in re.findall(r"[a-z0-9]+", title.lower()) if len(word) >= 3}
        source_words = words(source.title)
        source_location = source.location.strip().casefold()
        matches = [
            item for item in candidates
            if source_words & words(item.title)
            or (source_location and source_location == item.location.strip().casefold())
            or (source.item_type != "others" and source.item_type == item.item_type)
        ]
        return Response(self.get_serializer(matches, many=True).data)
