from django.contrib import admin
from django.urls import reverse
from django.utils.html import format_html
from django.utils import timezone
from .models import BlogPost, LostFoundItem, ReportFlag, ReportOwnership, ReportPhoto


@admin.register(BlogPost)
class BlogPostAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "is_published", "published_at")
    list_filter = ("is_published", "category")
    search_fields = ("title", "description", "content")
    prepopulated_fields = {"slug": ("title",)}

    def save_model(self, request, obj, form, change):
        if obj.is_published and not obj.published_at:
            obj.published_at = timezone.now()
        super().save_model(request, obj, form, change)


@admin.register(LostFoundItem)
class LostFoundItemAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "item_type", "owner", "is_resolved", "created_at")
    list_filter = ("category", "item_type", "is_resolved")
    search_fields = ("title", "location", "description")


@admin.register(ReportFlag)
class ReportFlagAdmin(admin.ModelAdmin):
    list_display = ("item", "remote_item_id", "reason", "reporter", "created_at", "open_moderation")
    list_filter = ("reason", "created_at")
    search_fields = ("item__title", "remote_item_id", "reporter__username", "details")
    readonly_fields = ("item", "remote_item_id", "reporter", "reason", "details", "created_at")

    @admin.display(description="Moderation")
    def open_moderation(self, obj):
        return format_html('<a href="{}">Review report</a>', reverse("moderate-reports"))


@admin.register(ReportOwnership)
class ReportOwnershipAdmin(admin.ModelAdmin):
    list_display = ("remote_item_id", "owner", "created_at")
    readonly_fields = ("remote_item_id", "owner", "created_at")


@admin.register(ReportPhoto)
class ReportPhotoAdmin(admin.ModelAdmin):
    list_display = ("remote_item_id", "image")


admin.site.index_template = "admin/items/index_with_moderation.html"
