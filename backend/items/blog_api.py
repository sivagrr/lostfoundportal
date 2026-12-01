"""Server-side access to the Blog API Service custom model."""

import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


BASE_URL = "https://api.blogapiservice.com/api/v1/custom/lost-found-item/lostfounditem/"
KEY_FILE = Path(__file__).resolve().parents[1] / ".blog-api-key"


class BlogApiError(Exception):
    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code


def request_blog_api(method="GET", item_id=None, params=None, data=None):
    key = os.environ.get("BLOG_API_KEY", "").strip()
    if not key and KEY_FILE.exists():
        key = KEY_FILE.read_text(encoding="utf-8").strip()
    if not key:
        raise BlogApiError(503, "Blog API key is not configured on the backend.")

    url = BASE_URL + (f"{item_id}/" if item_id is not None else "")
    if params:
        url += "?" + urlencode(params)
    body = json.dumps(data).encode("utf-8") if data is not None else None
    request = Request(
        url,
        data=body,
        method=method,
        headers={"X-Api-Key": key, "Accept": "application/json", "Content-Type": "application/json"},
    )
    try:
        with urlopen(request, timeout=15) as response:
            raw = response.read()
            return json.loads(raw) if raw else None
    except HTTPError as error:
        try:
            payload = json.loads(error.read())
            message = payload.get("detail") or payload.get("message") or str(payload)
        except (ValueError, UnicodeError):
            message = f"Blog API Service returned HTTP {error.code}."
        raise BlogApiError(error.code, message) from error
    except (URLError, TimeoutError) as error:
        raise BlogApiError(502, "Blog API Service is unavailable.") from error


def unwrap_item(payload):
    """Accept direct items and the service's common data envelope."""
    for _ in range(2):
        if isinstance(payload, dict) and isinstance(payload.get("data"), dict):
            payload = {**payload, **payload["data"]}
        else:
            break
    if not isinstance(payload, dict):
        raise BlogApiError(502, "Blog API Service returned an unexpected item.")
    fields = payload.get("fields")
    if isinstance(fields, dict):
        payload = {**payload, **fields}
    return {
        "id": payload.get("id"),
        "slug": payload.get("slug", ""),
        "title": payload.get("title", ""),
        "description": payload.get("description", ""),
        "category": payload.get("category", ""),
        "item_type": payload.get("item_type", "others"),
        "location": payload.get("location", ""),
        "contact_email": payload.get("contact_email", ""),
        "is_resolved": payload.get("is_resolved", False),
        "created_at": payload.get("created_at") or payload.get("createdAt") or "",
    }


def unwrap_list(payload):
    if isinstance(payload, list):
        return [unwrap_item(item) for item in payload]
    if not isinstance(payload, dict):
        raise BlogApiError(502, "Blog API Service returned an unexpected list.")
    for key in ("data", "results", "items"):
        value = payload.get(key)
        if isinstance(value, list):
            return [unwrap_item(item) for item in value]
    raise BlogApiError(502, "Blog API Service returned an unexpected list.")
