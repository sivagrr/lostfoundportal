"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { API_BASE, ITEM_TAGS, formatDate, type Item, type ItemType } from "./lib/items";
import { authenticatedWrite, currentUser, type PortalUser } from "./lib/auth";

type ReportFilter = "all" | "lost" | "found";
type StatusFilter = "all" | "open" | "resolved";
type SortOrder = "newest" | "oldest" | "az";

export default function Home() {
  const router = useRouter();
  const categoryScroller = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [account, setAccount] = useState<PortalUser | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [recentLost, setRecentLost] = useState<Item[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<ReportFilter>("all");
  const [itemType, setItemType] = useState<ItemType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [formCategory, setFormCategory] = useState<"lost" | "found">("lost");
  const [refresh, setRefresh] = useState(0);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [itemsError, setItemsError] = useState("");
  const [recentError, setRecentError] = useState("");
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [createdItem, setCreatedItem] = useState<Item | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [matchingId, setMatchingId] = useState<number | null>(null);
  const [matches, setMatches] = useState<Record<number, Item[]>>({});
  const [matchErrors, setMatchErrors] = useState<Record<number, string>>({});

  useEffect(() => {
    return () => { if (photoPreview) URL.revokeObjectURL(photoPreview); };
  }, [photoPreview]);

  useEffect(() => {
    let active = true;
    currentUser().then((user) => { if (active) setAccount(user); })
      .catch(() => { if (active) setAccount(null); })
      .finally(() => { if (active) setAccountLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (category !== "all") params.set("category", category);
    if (itemType !== "all") params.set("item_type", itemType);
    setLoadingItems(true);
    setItemsError("");
    fetch(`${API_BASE}?${params}`, { signal: controller.signal, credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load reports. Check that the backend is running.");
        return response.json();
      })
      .then((data: Item[]) => setItems(data))
      .catch((error: Error) => {
        if (error.name !== "AbortError") setItemsError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingItems(false);
      });
    return () => controller.abort();
  }, [search, category, itemType, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingRecent(true);
    setRecentError("");
    fetch(`${API_BASE}?category=lost`, { signal: controller.signal, credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load recent lost items.");
        return response.json();
      })
      .then((data: Item[]) => setRecentLost(data.slice(0, 4)))
      .catch((error: Error) => {
        if (error.name !== "AbortError") setRecentError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRecent(false);
      });
    return () => controller.abort();
  }, [refresh]);

  const visibleItems = items
    .filter((item) => statusFilter === "all" || (statusFilter === "resolved" ? item.is_resolved : !item.is_resolved))
    .sort((a, b) => {
      if (sortOrder === "az") return a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) || a.id - b.id;
      const difference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortOrder === "oldest" ? difference || a.id - b.id : -difference || b.id - a.id;
    });
  const hasFilters = Boolean(searchInput || category !== "all" || itemType !== "all" || statusFilter !== "all" || sortOrder !== "newest");

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setCategory("all");
    setItemType("all");
    setStatusFilter("all");
    setSortOrder("newest");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setIsSubmitting(true);
    setFormError("");
    setCreatedItem(null);
    try {
      const response = await authenticatedWrite(API_BASE, "POST", data);
      if (response.status === 403) throw new Error("Please log in to submit a report.");
      if (!response.ok) throw new Error("Could not save the report. Check the fields and try again.");
      const savedItem: Item = await response.json();
      form.reset();
      setPhotoPreview(null);
      setFormCategory("lost");
      setCreatedItem(savedItem);
      setRefresh((value) => value + 1);
      clearFilters();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function resolveItem(id: number) {
    if (!window.confirm("Mark this report as resolved?")) return;
    setActionError("");
    setResolvingId(id);
    try {
      const response = await authenticatedWrite(`${API_BASE}${id}/`, "PATCH", { is_resolved: true });
      if (response.status === 403) throw new Error("Only the report owner can mark it resolved.");
      if (!response.ok) throw new Error("Could not update the report. Please try again.");
      setRefresh((value) => value + 1);
      setMatches({});
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setResolvingId(null);
    }
  }

  async function showMatches(id: number) {
    setMatchingId(id);
    setMatchErrors((current) => ({ ...current, [id]: "" }));
    try {
      const response = await fetch(`${API_BASE}${id}/matches/`);
      if (!response.ok) throw new Error("Could not load possible matches. Please try again.");
      const data: Item[] = await response.json();
      setMatches((current) => ({ ...current, [id]: data }));
    } catch (error) {
      setMatchErrors((current) => ({
        ...current,
        [id]: error instanceof Error ? error.message : "Something went wrong.",
      }));
    } finally {
      setMatchingId(null);
    }
  }

  return (
    <>
      <header className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3 font-bold text-emerald-950">
            <Image src="/logo.png" alt="" width={40} height={40} className="size-10 object-contain" />
            <span className="text-lg tracking-tight">Lost &amp; Found</span>
          </Link>
          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-4 text-sm font-semibold sm:gap-7">
            <a href="#explore" className="text-slate-600 hover:text-emerald-800">Explore</a>
            <Link href="/browse" className="text-slate-600 hover:text-emerald-800">Browse</Link>
            <Link href="/blog" className="text-slate-600 hover:text-emerald-800">Blog</Link>
            <Link href="/account" className="text-slate-600 hover:text-emerald-800">Account</Link>
            <a href="#report-form" className="rounded-full bg-emerald-800 px-5 py-2.5 text-white hover:bg-emerald-900">Report an item</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-[#102c2b] text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_0.8fr] md:items-center md:py-20">
            <div>
              <p className="mb-4 inline-flex rounded-full border border-emerald-200/20 bg-emerald-100/10 px-3 py-1 text-sm font-medium text-emerald-100">A simpler way to reconnect with your things</p>
              <h1 className="max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Lost something?<br /><span className="text-[#a6e5cb]">Let&apos;s find it together.</span></h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-emerald-50/80">Report a lost or found item, explore community posts, and check possible matches in one place.</p>
              <form onSubmit={(event) => { event.preventDefault(); router.push(`/browse?search=${encodeURIComponent(searchInput.trim())}`); }} className="mt-8 flex max-w-xl gap-2 rounded-2xl bg-white p-2 text-slate-900 shadow-xl shadow-black/15">
                <label htmlFor="hero-search" className="sr-only">Search item name or location</label>
                <input id="hero-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search an item or location" className="min-w-0 flex-1 rounded-xl px-3 py-2 outline-none placeholder:text-slate-400" />
                <button type="submit" className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800">Search</button>
              </form>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#report-form" onClick={() => setFormCategory("lost")} className="rounded-full bg-[#b9eacf] px-5 py-3 font-semibold text-emerald-950 hover:bg-white">Report lost item</a>
                <a href="#report-form" onClick={() => setFormCategory("found")} className="rounded-full border border-emerald-100/50 px-5 py-3 font-semibold text-white hover:bg-white/10">Report found item</a>
              </div>
            </div>
            <div className="hidden rounded-3xl border border-white/15 bg-white/10 p-7 shadow-2xl shadow-black/10 md:block">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-200">How it works</p>
              <ol className="mt-6 space-y-6">
                <li className="flex gap-4"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-300 font-bold text-emerald-950">1</span><div><strong className="block">Make a report</strong><span className="text-sm text-emerald-50/75">Share what you lost or found.</span></div></li>
                <li className="flex gap-4"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-300 font-bold text-emerald-950">2</span><div><strong className="block">Explore the list</strong><span className="text-sm text-emerald-50/75">Search by name, location, or hashtag.</span></div></li>
                <li className="flex gap-4"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-300 font-bold text-emerald-950">3</span><div><strong className="block">Connect directly</strong><span className="text-sm text-emerald-50/75">Review suggestions and contact the reporter.</span></div></li>
              </ol>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <section id="explore" className="scroll-mt-8 py-12">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Find your way</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Explore by hashtag</h2><p className="mt-2 text-sm text-slate-600">Choose a category to filter reports</p></div><div className="flex gap-2"><button type="button" aria-label="Scroll categories left" onClick={() => categoryScroller.current?.scrollBy({ left: -360, behavior: "smooth" })} className="grid size-11 place-items-center rounded-full border border-slate-300 bg-white text-xl text-emerald-900 shadow-sm hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">‹</button><button type="button" aria-label="Scroll categories right" onClick={() => categoryScroller.current?.scrollBy({ left: 360, behavior: "smooth" })} className="grid size-11 place-items-center rounded-full border border-slate-300 bg-white text-xl text-emerald-900 shadow-sm hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">›</button></div></div>
            <div ref={categoryScroller} aria-label="Item categories" className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 pt-1">
              {ITEM_TAGS.map((tag) => (
                <Link key={tag.value} href={`/browse?item_type=${tag.value}`} className={`${tag.color} flex min-h-40 min-w-40 shrink-0 snap-start flex-col justify-between rounded-2xl p-5 text-left text-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:min-h-44 sm:min-w-44`}><span aria-hidden="true" className="text-4xl">{tag.icon}</span><span className="text-lg font-bold">{tag.label}</span></Link>
              ))}
              <Link href="/browse" className="flex min-h-40 min-w-40 shrink-0 snap-start flex-col justify-between rounded-2xl bg-emerald-950 p-5 text-left text-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:min-h-44 sm:min-w-44"><span aria-hidden="true" className="text-4xl">▦</span><span className="text-lg font-bold">All items</span></Link>
            </div>
          </section>

          <section className="pb-14">
            <div className="mb-5 flex items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">From the community</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Recently lost</h2></div><Link href="/browse?category=lost" className="text-sm font-bold text-emerald-800 hover:underline">View all lost →</Link></div>
            {loadingRecent ? <p role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Loading recent reports...</p> : recentError ? <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">{recentError}</p> : recentLost.length === 0 ? <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">No lost items have been reported yet.</p> : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {recentLost.map((item) => (
                  <Link key={item.id} href={`/items/${item.id}`} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-emerald-300 hover:shadow-md">{item.image_url && <Image unoptimized src={item.image_url} alt={`Photo of ${item.title}`} width={480} height={240} className="mb-4 h-36 w-full rounded-xl object-cover" />}<div className="mb-5 flex items-center justify-between"><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">LOST</span><span className="text-xs text-slate-500">{formatDate(item.created_at)}</span></div><h3 className="line-clamp-2 text-lg font-bold group-hover:text-emerald-800">{item.title}</h3><p className="mt-2 text-sm text-slate-600">{item.location}</p><div className="mt-5 flex items-center justify-between text-xs"><span className="font-semibold text-emerald-800">#{item.item_type}</span><span className={item.is_resolved ? "text-slate-500" : "text-emerald-700"}>{item.is_resolved ? "Resolved" : "Open"}</span></div></Link>
                ))}
              </div>
            )}
          </section>

          <section id="report-form" className="scroll-mt-8 pb-14">
            <div className="mb-5"><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Help your community</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Report an item</h2><p className="mt-2 text-slate-600">A few clear details make it easier for someone to recognize an item.</p></div>
            {accountLoading ? <p className="rounded-3xl border border-slate-200 bg-white p-8 text-slate-600">Checking your account...</p> : !account ? <div className="rounded-3xl border border-slate-200 bg-white p-8 text-slate-700"><p className="font-semibold">Log in or create an account to report an item.</p><div className="mt-4 flex gap-4"><Link href="/login" className="rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900">Log in</Link><Link href="/signup" className="rounded-xl border border-slate-300 px-5 py-3 font-semibold hover:bg-slate-50">Sign up</Link></div></div> : <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <div className="grid gap-5 md:grid-cols-2">
                <div><label htmlFor="report-category" className="mb-2 block text-sm font-bold">What happened?</label><select id="report-category" name="category" value={formCategory} onChange={(event) => setFormCategory(event.target.value as "lost" | "found")} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="lost">I lost an item</option><option value="found">I found an item</option></select></div>
                <div><label htmlFor="report-type" className="mb-2 block text-sm font-bold">Item hashtag</label><select id="report-type" name="item_type" required defaultValue="" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="" disabled>Choose a category</option>{ITEM_TAGS.map((tag) => <option key={tag.value} value={tag.value}>#{tag.value}</option>)}</select></div>
                <div><label htmlFor="report-title" className="mb-2 block text-sm font-bold">Item name</label><input id="report-title" name="title" required maxLength={200} placeholder="e.g. Blue pencil case" className="w-full rounded-xl border border-slate-300 px-4 py-3" /></div>
                <div><label htmlFor="report-location" className="mb-2 block text-sm font-bold">Location</label><input id="report-location" name="location" required maxLength={200} placeholder="e.g. School library" className="w-full rounded-xl border border-slate-300 px-4 py-3" /></div>
                <div className="md:col-span-2"><label htmlFor="report-description" className="mb-2 block text-sm font-bold">Description</label><textarea id="report-description" name="description" required rows={4} placeholder="Color, brand, identifying marks, and when you saw it" className="w-full rounded-xl border border-slate-300 px-4 py-3" /></div>
                <div className="md:col-span-2"><label htmlFor="report-image" className="mb-2 block text-sm font-bold">Photo (optional)</label><input id="report-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; setFormError(""); if (file && file.size > 5 * 1024 * 1024) { event.target.value = ""; setPhotoPreview(null); setFormError("Choose an image smaller than 5 MB."); return; } setPhotoPreview(file ? URL.createObjectURL(file) : null); }} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3" /><p className="mt-2 text-xs text-slate-500">One JPEG, PNG, or WebP image, up to 5 MB.</p>{photoPreview && <Image unoptimized src={photoPreview} alt="Selected report photo preview" width={320} height={220} className="mt-3 max-h-56 w-auto rounded-xl object-contain" />}</div>
                <div className="md:col-span-2"><label htmlFor="report-email" className="mb-2 block text-sm font-bold">Contact email</label><input id="report-email" name="contact_email" type="email" required placeholder="you@example.com" className="w-full rounded-xl border border-slate-300 px-4 py-3" /><p className="mt-2 text-xs text-slate-500">Your email is shown on the report so someone can contact you.</p></div>
              </div>
              {formError && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-800">{formError}</p>}
              <div className="mt-6 flex flex-wrap items-center gap-4"><button type="submit" disabled={isSubmitting} className="rounded-xl bg-emerald-800 px-6 py-3 font-bold text-white hover:bg-emerald-900 disabled:cursor-wait disabled:opacity-60">{isSubmitting ? "Submitting..." : "Submit report"}</button><span className="text-sm text-slate-500">All fields are required</span></div>
            </form>}
            {createdItem && <div role="status" className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"><strong>Report submitted.</strong> Your item is now listed. <Link href={`/items/${createdItem.id}`} className="font-bold underline">View your report →</Link></div>}
          </section>

          <section id="browse-items" className="scroll-mt-8">
            <div className="mb-5"><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Community reports</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Browse items</h2><p className="mt-2 text-slate-600">Find an item by name, place, report type, or hashtag.</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
                <div><label htmlFor="list-search" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">Search</label><input id="list-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Item name or location" className="w-full rounded-xl border border-slate-300 px-4 py-3" /></div>
                <div><label htmlFor="list-category" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">Report type</label><select id="list-category" value={category} onChange={(event) => setCategory(event.target.value as ReportFilter)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="all">Lost and found</option><option value="lost">Lost only</option><option value="found">Found only</option></select></div>
                <div><label htmlFor="list-status" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">Status</label><select id="list-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="all">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option></select></div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><p aria-live="polite" className="text-slate-600">{loadingItems ? "Searching reports..." : `${visibleItems.length} ${visibleItems.length === 1 ? "report" : "reports"} found${itemType !== "all" ? ` in #${itemType}` : ""}`}</p>{hasFilters && <button type="button" onClick={clearFilters} className="font-bold text-emerald-800 hover:underline">Clear all filters</button>}</div>
            </div>
            <div className="mt-4 flex justify-end"><div className="min-w-44"><label htmlFor="home-browse-sort" className="mb-1 block text-xs font-bold uppercase text-slate-600">Sort by</label><select id="home-browse-sort" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm"><option value="newest">Newest to oldest</option><option value="oldest">Oldest to newest</option><option value="az">Name A–Z</option></select></div></div>
            {actionError && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{actionError}</p>}
            {itemsError ? <p role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">{itemsError}</p> : loadingItems ? <p role="status" className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">Loading reports...</p> : visibleItems.length === 0 ? <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center"><p className="text-lg font-bold">No reports found</p><p className="mt-2 text-slate-600">Try a different search or remove a filter.</p>{hasFilters && <button type="button" onClick={clearFilters} className="mt-4 font-bold text-emerald-800 hover:underline">Clear filters</button>}</div> : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {visibleItems.map((item) => (
                  <article key={item.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <Link href={`/items/${item.id}`} className="mb-4 flex h-48 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-50">
                      {item.image_url ? <Image unoptimized src={item.image_url} alt={`Photo of ${item.title}`} width={640} height={360} className="h-full w-full object-contain" /> : <span className="text-sm text-slate-400">No photo</span>}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold"><span className={item.category === "lost" ? "rounded-full bg-amber-100 px-3 py-1 text-amber-900" : "rounded-full bg-sky-100 px-3 py-1 text-sky-900"}>{item.category === "lost" ? "LOST" : "FOUND"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">#{item.item_type}</span><span className={item.is_resolved ? "rounded-full bg-slate-100 px-3 py-1 text-slate-600" : "rounded-full bg-emerald-100 px-3 py-1 text-emerald-800"}>{item.is_resolved ? "Resolved" : "Open"}</span></div>
                    <h3 className="mt-4 text-xl font-bold tracking-tight"><Link href={`/items/${item.id}`} className="hover:text-emerald-800 hover:underline">{item.title}</Link></h3>
                    <p className="mt-2 text-sm text-slate-500">{item.location} <span aria-hidden="true">·</span> {formatDate(item.created_at)}</p>
                    <p className="mt-4 line-clamp-3 flex-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.description}</p>
                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-sm"><Link href={`/items/${item.id}`} className="font-bold text-emerald-800 hover:underline">View details →</Link>{item.category === "found" && <button type="button" onClick={() => showMatches(item.id)} disabled={matchingId === item.id} className="font-bold text-violet-700 hover:underline disabled:opacity-60">{matchingId === item.id ? "Finding matches..." : "Possible matches"}</button>}{item.can_manage && !item.is_resolved && <button type="button" onClick={() => resolveItem(item.id)} disabled={resolvingId === item.id} className="ml-auto font-semibold text-slate-600 hover:text-emerald-800 hover:underline disabled:opacity-60">{resolvingId === item.id ? "Updating..." : "Mark resolved"}</button>}</div>
                    {matchErrors[item.id] && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{matchErrors[item.id]}</p>}
                    {matches[item.id] && <div className="mt-4 rounded-xl bg-violet-50 p-4"><h4 className="font-bold text-violet-950">Possible lost items</h4>{matches[item.id].length === 0 ? <p className="mt-2 text-sm text-violet-800">No possible matches yet.</p> : <ul className="mt-2 space-y-2">{matches[item.id].map((match) => <li key={match.id} className="text-sm"><Link href={`/items/${match.id}`} className="font-semibold text-violet-800 hover:underline">{match.title}</Link><span className="text-slate-600"> · {match.location}</span></li>)}</ul>}<p className="mt-3 text-xs text-violet-700">Suggestions are not confirmed matches.</p></div>}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      <footer className="border-t border-emerald-950/10 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-7 text-sm text-slate-600 sm:px-6"><span className="font-bold text-emerald-950">Lost &amp; Found</span><span>A simple place to help lost items find their way home.</span></div></footer>
    </>
  );
}
