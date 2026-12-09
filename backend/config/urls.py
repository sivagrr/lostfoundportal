"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path
from django.urls import re_path
from django.views.static import serve
import os
from rest_framework.routers import DefaultRouter

from items.views import LostFoundItemViewSet
from items import auth_views
from items import blog_local
from items.moderation import moderate_reports


router = DefaultRouter()
router.register("items", LostFoundItemViewSet, basename="items")
router.register("local-items", LostFoundItemViewSet, basename="local-items")

urlpatterns = [
    path("api/blog/manage/", blog_local.staff_posts),
    path("api/blog/manage/<int:pk>/", blog_local.staff_post),
    path("api/blog/posts/", blog_local.published_posts),
    path("api/blog/posts/<slug:slug>/", blog_local.published_post),
    path("admin/reports/", moderate_reports, name="moderate-reports"),
    path("admin/", admin.site.urls),
    path("api/auth/csrf/", auth_views.csrf_token),
    path("api/auth/signup/", auth_views.signup),
    path("api/auth/verify-email/", auth_views.verify_email),
    path("api/auth/resend-verification/", auth_views.resend_verification),
    path("api/auth/login/", auth_views.sign_in),
    path("api/auth/logout/", auth_views.sign_out),
    path("api/auth/me/", auth_views.me),
    path("api/", include(router.urls)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif os.environ.get("DJANGO_EPHEMERAL_MEDIA", "").lower() == "true":
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
