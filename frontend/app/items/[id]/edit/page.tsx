"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { authenticatedWrite } from "../../../lib/auth";
import { API_BASE, ITEM_TAGS, type Item, type ItemType } from "../../../lib/items";

export default function EditReportPage() {
  return <Suspense fallback={<main className="min-h-screen bg-slate-50 p-8 text-slate-600">Loading report...</main>}><EditReportContent /></Suspense>;
}

function EditReportContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"lost" | "found">("lost");
  const [itemType, setItemType] = useState<ItemType>("others");
  const [location, setLocation] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}${id}/`, { credentials: "include", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status === 404 ? "Report not found." : "Could not load this report.");
        return response.json() as Promise<Item>;
      })
      .then((report) => {
        setItem(report);
        setTitle(report.title);
        setDescription(report.description);
        setCategory(report.category);
        setItemType(report.item_type);
        setLocation(report.location);
        setContactEmail(report.contact_email);
      })
      .catch((reason) => { if (reason.name !== "AbortError") setError(reason instanceof Error ? reason.message : "Could not load this report."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const data = new FormData();
      data.set("title", title.trim());
      data.set("description", description.trim());
      data.set("category", category);
      data.set("item_type", itemType);
      data.set("location", location.trim());
      data.set("contact_email", contactEmail.trim());
      if (image) data.set("image", image);
      if (removeImage && !image) data.set("remove_image", "true");
      const response = await authenticatedWrite(`${API_BASE}${id}/`, "PATCH", data);
      if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        throw new Error(response.status === 403 ? "Only the report owner can edit it." : details.detail || "Could not save the report. Check the fields and try again.");
      }
      router.push(`/items/${id}`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the report.");
      setSaving(false);
    }
  }

  const inputClass = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-200";
  return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950">
    <div className="mx-auto max-w-2xl">
      <Link href={`/items/${id}`} className="font-semibold text-emerald-800 hover:underline">← Back to report</Link>
      <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
        <h1 className="text-3xl font-bold">Edit report</h1>
        {loading ? <p role="status" className="mt-5 text-slate-600">Loading report...</p> : !item ? <p className="mt-5 text-red-700">{error}</p> : !item.can_manage ? <p role="alert" className="mt-5 text-red-700">Only the person who submitted this report can edit it.</p> :
          <form onSubmit={save} className="mt-7 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Report type<select value={category} onChange={(event) => setCategory(event.target.value as "lost" | "found")} className={inputClass}><option value="lost">Lost</option><option value="found">Found</option></select></label>
              <label className="block text-sm font-semibold">Item category<select value={itemType} onChange={(event) => setItemType(event.target.value as ItemType)} className={inputClass}>{ITEM_TAGS.map((tag) => <option key={tag.value} value={tag.value}>{tag.label}</option>)}</select></label>
            </div>
            <label className="block text-sm font-semibold">Item name<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required className={inputClass} /></label>
            <label className="block text-sm font-semibold">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} required rows={5} className={inputClass} /></label>
            <label className="block text-sm font-semibold">Location<input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={200} required className={inputClass} /></label>
            <label className="block text-sm font-semibold">Contact email<input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required className={inputClass} /></label>
            {item.image_url && !removeImage && <div><p className="text-sm font-semibold">Current photo</p><Image src={item.image_url} alt={`Photo of ${item.title}`} width={240} height={160} unoptimized className="mt-2 max-h-40 rounded-xl object-contain" /></div>}
            {item.image_url && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={removeImage} onChange={(event) => { setRemoveImage(event.target.checked); if (event.target.checked) setImage(null); }} />Remove current photo</label>}
            <label className="block text-sm font-semibold">{item.image_url ? "Replace photo" : "Add photo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { setImage(event.target.files?.[0] ?? null); if (event.target.files?.[0]) setRemoveImage(false); }} className="mt-2 block w-full text-sm" /><span className="mt-1 block font-normal text-slate-600">Optional. One image, up to 5 MB.</span></label>
            {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
            <div className="flex flex-wrap gap-3 pt-2"><button disabled={saving} className="rounded-xl bg-emerald-800 px-6 py-3 font-bold text-white hover:bg-emerald-900 disabled:opacity-60">{saving ? "Saving..." : "Save changes"}</button><Link href={`/items/${id}`} className="rounded-xl border border-slate-300 px-6 py-3 font-semibold hover:bg-slate-50">Cancel</Link></div>
          </form>}
      </section>
    </div>
  </main>;
}
