"""The existing portal API backed by Blog API Service instead of SQLite."""

import re

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .blog_api import BlogApiError, request_blog_api, unwrap_item, unwrap_list
from .serializers import LostFoundItemSerializer


def api_error(error):
    code = error.status_code if 400 <= error.status_code < 600 else 502
    return Response({"detail": str(error)}, status=code)


class BlogLostFoundItemViewSet(viewsets.ViewSet):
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
        return Response(items)

    def retrieve(self, request, pk=None):
        try:
            return Response(unwrap_item(request_blog_api(item_id=self._slug_for_id(pk))))
        except BlogApiError as error:
            return api_error(error)

    def create(self, request):
        serializer = LostFoundItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            item = unwrap_item(request_blog_api("POST", data={"data": serializer.validated_data}))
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
        return Response(matches)
