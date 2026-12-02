"""The existing portal API backed by Blog API Service instead of SQLite."""

import re
from PIL import Image, UnidentifiedImageError
from django.core.exceptions import ValidationError

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticatedOrReadOnly

from .blog_api import BlogApiError, request_blog_api, unwrap_item, unwrap_list
from .serializers import LostFoundItemSerializer
from .models import ReportPhoto


def api_error(error):
    code = error.status_code if 400 <= error.status_code < 600 else 502
    return Response({"detail": str(error)}, status=code)


class BlogLostFoundItemViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticatedOrReadOnly]

    def _with_photos(self, request, items):
        ids = [item["id"] for item in items if item.get("id") is not None]
        photos = ReportPhoto.objects.filter(remote_item_id__in=ids)
        urls = {photo.remote_item_id: request.build_absolute_uri(photo.image.url) for photo in photos}
        for item in items:
            item["image_url"] = urls.get(item.get("id"))
        return items

    def _validate_photo(self, photo):
        if not photo:
            return None
        if photo.size > 5 * 1024 * 1024 or photo.size == 0:
            raise ValidationError("Choose an image smaller than 5 MB.")
        try:
            with Image.open(photo) as image:
                if image.format not in ("JPEG", "PNG", "WEBP"):
                    raise ValidationError("Choose a JPEG, PNG, or WebP image.")
                if image.width * image.height > 20_000_000:
                    raise ValidationError("Choose an image smaller than 20 megapixels.")
                image.verify()
                image_format = image.format
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            raise ValidationError("Choose a valid image file.")
        finally:
            photo.seek(0)
        extension = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}[image_format]
        photo.name = f"upload{extension}"
        return photo

    def _list_all(self):
        items = []
        for page in range(1, 51):
            batch = unwrap_list(request_blog_api(params={"page": page, "per_page": 100}))
            items.extend(batch)
            if len(batch) < 100:
                break
        return sorted(items, key=lambda item: item["created_at"], reverse=True)

    def _slug_for_id(self, pk):
        for item in self._list_all():
            if str(item["id"]) == str(pk) and item["slug"]:
                return item["slug"]
        raise BlogApiError(404, "Report not found.")

    def list(self, request):
        try:
            items = self._list_all()
        except BlogApiError as error:
            return api_error(error)
        for field in ("category", "item_type"):
            value = request.query_params.get(field)
            if value:
                items = [item for item in items if item[field] == value]
        search = request.query_params.get("search", "").strip().casefold()
        if search:
            items = [
                item for item in items
                if search in item["title"].casefold() or search in item["location"].casefold()
            ]
        return Response(self._with_photos(request, items))

    def retrieve(self, request, pk=None):
        try:
            return Response(self._with_photos(request, [unwrap_item(request_blog_api(item_id=self._slug_for_id(pk)))])[0])
        except BlogApiError as error:
            return api_error(error)

    def create(self, request):
        try:
            photo = self._validate_photo(request.FILES.get("image"))
        except ValidationError as error:
            return Response({"image": error.messages}, status=status.HTTP_400_BAD_REQUEST)
        serializer = LostFoundItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            item = unwrap_item(request_blog_api("POST", data={"data": serializer.validated_data}))
            if photo:
                if item.get("id") is None:
                    return Response({"detail": "Report was saved, but the image could not be linked."}, status=status.HTTP_502_BAD_GATEWAY)
                ReportPhoto.objects.create(remote_item_id=item["id"], image=photo)
            self._with_photos(request, [item])
            return Response(item, status=status.HTTP_201_CREATED)
        except BlogApiError as error:
            return api_error(error)

    def partial_update(self, request, pk=None):
        serializer = LostFoundItemSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            item = unwrap_item(request_blog_api("PATCH", item_id=self._slug_for_id(pk), data={"data": serializer.validated_data}))
            return Response(item)
        except BlogApiError as error:
            return api_error(error)

    def update(self, request, pk=None):
        serializer = LostFoundItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            item = unwrap_item(request_blog_api("PATCH", item_id=self._slug_for_id(pk), data={"data": serializer.validated_data}))
            return Response(item)
        except BlogApiError as error:
            return api_error(error)

    def destroy(self, request, pk=None):
        try:
            request_blog_api("DELETE", item_id=self._slug_for_id(pk))
            photo = ReportPhoto.objects.filter(remote_item_id=pk).first()
            if photo:
                photo.image.delete(save=False)
                photo.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except BlogApiError as error:
            return api_error(error)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        try:
            found = unwrap_item(request_blog_api(item_id=self._slug_for_id(pk)))
            if found["category"] != "found":
                return Response(
                    {"detail": "Matching is available for found items only."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            lost_items = [
                item for item in self._list_all()
                if item["category"] == "lost" and not item["is_resolved"]
            ]
        except BlogApiError as error:
            return api_error(error)

        words = lambda title: {
            word for word in re.findall(r"[a-z0-9]+", title.lower()) if len(word) >= 3
        }
        found_words = words(found["title"])
        found_location = found["location"].strip().casefold()
        matches = [
            item for item in lost_items
            if found_words & words(item["title"])
            or (found_location and found_location == item["location"].strip().casefold())
            or (found["item_type"] != "others" and found["item_type"] == item["item_type"])
        ]
        return Response(self._with_photos(request, matches))
