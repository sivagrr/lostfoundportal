"""Staff-only moderation of reports stored in Blog API Service."""

from django.conf import settings
from django.contrib import messages
from django.contrib.admin.views.decorators import staff_member_required
from django.shortcuts import redirect, render
from django.views.decorators.http import require_http_methods

from .blog_api import BlogApiError, request_blog_api, unwrap_item
from .blog_views import BlogLostFoundItemViewSet
from .models import ReportFlag, ReportOwnership, ReportPhoto
from .serializers import LostFoundItemSerializer


@staff_member_required
@require_http_methods(["GET", "POST"])
def moderate_reports(request):
    service = BlogLostFoundItemViewSet()
    if request.method == "POST":
        report_id = request.POST.get("report_id", "")
        action = request.POST.get("action", "")
        if not report_id.isdecimal() or action not in {"edit", "delete", "dismiss"}:
            messages.error(request, "Invalid moderation request.")
            return redirect("moderate-reports")
        try:
            slug = service._slug_for_id(report_id)
            if action == "delete":
                request_blog_api("DELETE", item_id=slug)
                photo = ReportPhoto.objects.filter(remote_item_id=report_id).first()
                if photo:
                    photo.image.delete(save=False)
                    photo.delete()
                ReportOwnership.objects.filter(remote_item_id=report_id).delete()
                ReportFlag.objects.filter(remote_item_id=report_id).delete()
                messages.success(request, "Report deleted.")
            elif action == "dismiss":
                ReportFlag.objects.filter(remote_item_id=report_id).delete()
                messages.success(request, "Flags dismissed.")
            else:
                raw_report = request_blog_api(item_id=slug)
                current = unwrap_item(raw_report)
                fields = {field: request.POST.get(field, "").strip() for field in (
                    "title", "description", "category", "item_type", "location", "contact_email"
                )}
                fields["is_resolved"] = request.POST.get("is_resolved") == "on"
                serializer = LostFoundItemSerializer(data=fields)
                if not serializer.is_valid():
                    messages.error(request, f"Report not saved: {serializer.errors}")
                    return redirect("moderate-reports")
                saved_fields = dict(serializer.validated_data)
                raw_fields = raw_report.get("data", raw_report)
                if isinstance(raw_fields, dict) and isinstance(raw_fields.get("data"), dict):
                    raw_fields = raw_fields["data"]
                if isinstance(raw_fields, dict) and raw_fields.get("category") in {
                    "bags", "books", "tools", "pencil", "pen", "clothes", "keys", "watches", "others"
                }:
                    saved_fields["category"] = fields["item_type"]
                    saved_fields["item_type"] = "I lost an item" if fields["category"] == "lost" else "I found an item"
                request_blog_api("PATCH", item_id=slug, data={"data": saved_fields})
                messages.success(request, f"Report {current['id']} updated.")
        except BlogApiError as error:
            messages.error(request, f"Blog API error: {error}")
        return redirect("moderate-reports")

    try:
        reports = service._list_all()
        service._with_photos(request, reports)
    except BlogApiError as error:
        reports = []
        messages.error(request, f"Could not load reports: {error}")
    flags = ReportFlag.objects.select_related("reporter").order_by("-created_at")
    flag_counts = {}
    for flag in flags:
        flag_counts[flag.remote_item_id] = flag_counts.get(flag.remote_item_id, 0) + 1
    for report in reports:
        report["flag_count"] = flag_counts.get(report["id"], 0)
    reports.sort(key=lambda report: (report["flag_count"] == 0, -report["flag_count"], report["created_at"]))
    return render(request, "admin/items/moderate_reports.html", {
        "title": "Moderate lost and found reports",
        "reports": reports,
        "flags": flags,
        "frontend_base_url": settings.FRONTEND_BASE_URL,
    })
