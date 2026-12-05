from django.contrib import admin
from django.urls import reverse
from django.utils.html import format_html
from .models import ReportFlag, ReportOwnership, ReportPhoto


@admin.register(ReportFlag)
class ReportFlagAdmin(admin.ModelAdmin):
    list_display = ("remote_item_id", "reason", "reporter", "created_at", "open_moderation")
    list_filter = ("reason", "created_at")
    search_fields = ("remote_item_id", "reporter__username", "details")
    readonly_fields = ("remote_item_id", "reporter", "reason", "details", "created_at")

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
