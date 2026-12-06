"""The existing portal API backed by Blog API Service instead of SQLite."""

import re
from PIL import Image, UnidentifiedImageError
from django.core.exceptions import ValidationError
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from .blog_api import BlogApiError, request_blog_api, unwrap_item, unwrap_list
from .serializers import LostFoundItemSerializer
from .models import ReportOwnership, ReportPhoto, ReportFlag


def api_error(error):
    code = error.status_code if 400 <= error.status_code < 600 else 502
    return Response({"detail": str(error)}, status=code)


class BlogLostFoundItemViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticatedOrReadOnly]

    def _with_photos(self, request, items):
        ids = [item["id"] for item in items if item.get("id") is not None]
        photos = ReportPhoto.objects.filter(remote_item_id__in=ids)
        urls = {photo.remote_item_id: request.build_absolute_uri(photo.image.url) for photo in photos}
        owned_ids = set()
        if request.user.is_authenticated:
            owned_ids = set(ReportOwnership.objects.filter(remote_item_id__in=ids, owner=request.user).values_list("remote_item_id", flat=True))
        for item in items:
            item["image_url"] = urls.get(item.get("id")) or item.get("image_url")
            item["can_manage"] = bool(request.user.is_authenticated and (request.user.is_staff or item.get("id") in owned_ids))
        return items

    def _can_manage(self, request, pk):
        return request.user.is_staff or ReportOwnership.objects.filter(remote_item_id=pk, owner=request.user).exists()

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

    @action(detail=False, methods=["get"], url_path="my-reports", permission_classes=[IsAuthenticated])
    def my_reports(self, request):
        owned_ids = set(ReportOwnership.objects.filter(owner=request.user).values_list("remote_item_id", flat=True))
        try:
            items = [item for item in self._list_all() if item.get("id") in owned_ids]
        except BlogApiError as error:
            return api_error(error)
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
            item = unwrap_item(request_blog_api("POST", data={"data": {key: value for key, value in serializer.validated_data.items() if key != "image"}}))
            if item.get("id") is None:
                return Response({"detail": "Report was saved, but its ID was not returned."}, status=status.HTTP_502_BAD_GATEWAY)
            ReportOwnership.objects.create(remote_item_id=item["id"], owner=request.user)
            if photo:
                ReportPhoto.objects.create(remote_item_id=item["id"], image=photo)
            self._with_photos(request, [item])
            return Response(item, status=status.HTTP_201_CREATED)
        except BlogApiError as error:
            return api_error(error)

    def partial_update(self, request, pk=None):
        return self._update_report(request, pk, partial=True)

    def update(self, request, pk=None):
        return self._update_report(request, pk, partial=False)

    def _update_report(self, request, pk, partial):
        if not self._can_manage(request, pk):
            return Response({"detail": "You can only update your own reports."}, status=status.HTTP_403_FORBIDDEN)
        try:
            photo = self._validate_photo(request.FILES.get("image"))
        except ValidationError as error:
            return Response({"image": error.messages}, status=status.HTTP_400_BAD_REQUEST)
        remove_image = str(request.data.get("remove_image", "")).lower() == "true"
        if photo and remove_image:
            return Response({"image": ["Choose a new image or remove the current one."]}, status=status.HTTP_400_BAD_REQUEST)
        fields = request.data.copy()
        fields.pop("image", None)
        fields.pop("remove_image", None)
        serializer = LostFoundItemSerializer(data=fields, partial=partial)
        serializer.is_valid(raise_exception=True)
        try:
            item = unwrap_item(request_blog_api("PATCH", item_id=self._slug_for_id(pk), data={"data": {key: value for key, value in serializer.validated_data.items() if key != "image"}}))
            record = ReportPhoto.objects.filter(remote_item_id=pk).first()
            if photo:
                if record is None:
                    ReportPhoto.objects.create(remote_item_id=pk, image=photo)
                else:
                    old_image = record.image.name
                    record.image.save(photo.name, photo, save=True)
                    record.image.storage.delete(old_image)
            elif remove_image and record:
                record.image.delete(save=False)
                record.delete()
            self._with_photos(request, [item])
            return Response(item)
        except BlogApiError as error:
            return api_error(error)

    def destroy(self, request, pk=None):
        if not self._can_manage(request, pk):
            return Response({"detail": "You can only delete your own reports."}, status=status.HTTP_403_FORBIDDEN)
        try:
            request_blog_api("DELETE", item_id=self._slug_for_id(pk))
            photo = ReportPhoto.objects.filter(remote_item_id=pk).first()
            if photo:
                photo.image.delete(save=False)
                photo.delete()
            ReportOwnership.objects.filter(remote_item_id=pk).delete()
            ReportFlag.objects.filter(remote_item_id=pk).delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except BlogApiError as error:
            return api_error(error)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def flag(self, request, pk=None):
        reason = request.data.get("reason")
        details = request.data.get("details", "")
        if reason not in ReportFlag.Reason.values or not isinstance(details, str) or len(details) > 500:
            return Response({"detail": "Choose a valid reason and keep details under 500 characters."}, status=400)
        try:
            report = unwrap_item(request_blog_api(item_id=self._slug_for_id(pk)))
        except BlogApiError as error:
            return api_error(error)
        if report.get("id") is None:
            return Response({"detail": "Report not found."}, status=404)
        if ReportFlag.objects.filter(remote_item_id=report["id"], reporter=request.user).exists():
            return Response({"detail": "You have already flagged this report."}, status=409)
        ReportFlag.objects.create(remote_item_id=report["id"], reporter=request.user, reason=reason, details=details.strip())
        return Response({"detail": "Flag sent to the moderators."}, status=201)

    @action(detail=True, methods=["get"])
    def matches(self, request, pk=None):
        try:
            source = unwrap_item(request_blog_api(item_id=self._slug_for_id(pk)))
            opposite_category = "found" if source["category"] == "lost" else "lost"
            candidates = [
                item for item in self._list_all()
                if item["category"] == opposite_category and not item["is_resolved"]
            ]
        except BlogApiError as error:
            return api_error(error)

        words = lambda title: {
            word for word in re.findall(r"[a-z0-9]+", title.lower()) if len(word) >= 3
        }
        source_words = words(source["title"])
        source_location = source["location"].strip().casefold()
        matches = [
            item for item in candidates
            if source_words & words(item["title"])
            or (source_location and source_location == item["location"].strip().casefold())
            or (source["item_type"] != "others" and source["item_type"] == item["item_type"])
        ]
        return Response(self._with_photos(request, matches))
