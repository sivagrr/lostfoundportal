"""Staff moderation for locally stored reports."""

from django.conf import settings
from django.contrib import messages
from django.contrib.admin.views.decorators import staff_member_required
from django.db.models import Count
from django.shortcuts import redirect, render
from django.views.decorators.http import require_http_methods

from .models import LostFoundItem, ReportFlag
from .serializers import LostFoundItemSerializer


@staff_member_required
@require_http_methods(["GET", "POST"])
def moderate_reports(request):
    if request.method == "POST":
        report_id = request.POST.get("report_id", "")
        action = request.POST.get("action", "")
        if not report_id.isdecimal() or action not in {"edit", "delete", "dismiss"}:
            messages.error(request, "Invalid moderation request.")
            return redirect("moderate-reports")
        item = LostFoundItem.objects.filter(pk=report_id).first()
        if item is None:
            messages.error(request, "Report not found.")
            return redirect("moderate-reports")
        if action == "delete":
            image = item.image.name if item.image else None
            item.delete()
            if image:
                item.image.storage.delete(image)
            messages.success(request, "Report deleted.")
        elif action == "dismiss":
            item.flags.all().delete()
            messages.success(request, "Flags dismissed.")
        else:
            fields = {field: request.POST.get(field, "").strip() for field in (
                "title", "description", "category", "item_type", "location", "contact_email"
            )}
            fields["is_resolved"] = request.POST.get("is_resolved") == "on"
            serializer = LostFoundItemSerializer(item, data=fields, partial=True, context={"request": request})
            if serializer.is_valid():
                serializer.save()
                messages.success(request, "Report updated.")
            else:
                messages.error(request, f"Report not saved: {serializer.errors}")
        return redirect("moderate-reports")

    reports = list(LostFoundItem.objects.annotate(flag_count=Count("flags")).order_by("-flag_count", "-created_at"))
    for report in reports:
        report.image_url = request.build_absolute_uri(report.image.url) if report.image else None
    return render(request, "admin/items/moderate_reports.html", {
        "title": "Moderate lost and found reports",
        "reports": reports,
        "flags": ReportFlag.objects.filter(item__isnull=False).select_related("reporter").order_by("-created_at"),
        "frontend_base_url": settings.FRONTEND_BASE_URL,
    })
