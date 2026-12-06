"""Public, read-only access to articles managed in Django admin."""

from django.shortcuts import get_object_or_404
from django.http import JsonResponse
from django.utils import timezone
from django.utils.text import slugify
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import BlogPost


def present(post, request):
    return {
        "id": post.pk,
        "title": post.title,
        "slug": post.slug,
        "description": post.description,
        "content": post.content,
        "image": request.build_absolute_uri(post.image.url) if post.image else None,
        "published_at": post.published_at.isoformat() if post.published_at else None,
        "category_details": {"name": post.category} if post.category else None,
        "author_details": {"name": post.author} if post.author else None,
    }


@api_view(["GET"])
@permission_classes([AllowAny])
def published_posts(request):
    posts = BlogPost.objects.filter(is_published=True).order_by("-published_at", "-pk")
    return Response([present(post, request) for post in posts])


@api_view(["GET"])
@permission_classes([AllowAny])
def published_post(request, slug):
    post = get_object_or_404(BlogPost, slug=slug, is_published=True)
    return Response(present(post, request))


@csrf_protect
@require_http_methods(["GET", "POST"])
def staff_posts(request):
    if not request.user.is_authenticated or not request.user.is_staff:
        return JsonResponse({"detail": "Staff access required."}, status=403)
    if request.method == "GET":
        posts = BlogPost.objects.order_by("-id")
        return JsonResponse([{"id": post.pk, "title": post.title, "slug": post.slug,
                              "is_published": post.is_published, "image": request.build_absolute_uri(post.image.url) if post.image else None}
                             for post in posts], safe=False)
    title = request.POST.get("title", "").strip()
    content = request.POST.get("content", "").strip()
    if not title or not content or len(title) > 200:
        return JsonResponse({"detail": "A title and article text are required."}, status=400)
    image = request.FILES.get("image")
    if image and (image.size > 5 * 1024 * 1024 or image.content_type not in {"image/jpeg", "image/png", "image/webp"}):
        return JsonResponse({"detail": "Choose a JPEG, PNG, or WebP image under 5 MB."}, status=400)
    base = slugify(title)[:180] or "post"
    slug = base
    number = 2
    while BlogPost.objects.filter(slug=slug).exists():
        slug = f"{base}-{number}"
        number += 1
    published = request.POST.get("is_published") == "true"
    post = BlogPost.objects.create(
        title=title, slug=slug, content=content,
        description=request.POST.get("description", "").strip(),
        category=request.POST.get("category", "").strip()[:100],
        author=request.user.get_username()[:100],
        image=image, is_published=published,
        published_at=timezone.now() if published else None,
    )
    return JsonResponse({"id": post.pk, "slug": post.slug, "is_published": post.is_published}, status=201)


@csrf_protect
@require_http_methods(["PATCH", "DELETE"])
def staff_post(request, pk):
    if not request.user.is_authenticated or not request.user.is_staff:
        return JsonResponse({"detail": "Staff access required."}, status=403)
    post = get_object_or_404(BlogPost, pk=pk)
    if request.method == "DELETE":
        post.delete()
        return JsonResponse({"detail": "Post deleted."})
    import json
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeError):
        return JsonResponse({"detail": "Send valid JSON."}, status=400)
    if not isinstance(data, dict) or not isinstance(data.get("is_published"), bool):
        return JsonResponse({"detail": "Choose a publish status."}, status=400)
    post.is_published = data["is_published"]
    if post.is_published and not post.published_at:
        post.published_at = timezone.now()
    post.save(update_fields=["is_published", "published_at"])
    return JsonResponse({"id": post.pk, "is_published": post.is_published})
