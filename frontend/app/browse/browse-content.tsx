"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import MatchResults from "../components/MatchResults";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authenticatedWrite } from "../lib/auth";
import { API_BASE, ITEM_TAGS, formatDate, reportApiError, type Item, type ItemType } from "../lib/items";

type ReportFilter = "all" | "lost" | "found";
type StatusFilter = "all" | "open" | "resolved";
type SortOrder = "newest" | "oldest" | "az";
const SAVED_REPORTS_KEY = "lost-found-saved-reports";

export default function BrowseContent() {
  const params = useSearchParams();
  const initialType = params.get("item_type");
  const initialCategory = params.get("category");
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [category, setCategory] = useState<ReportFilter>(initialCategory === "lost" || initialCategory === "found" ? initialCategory : "all");
  const [itemType, setItemType] = useState<ItemType | "all">(ITEM_TAGS.some((tag) => tag.value === initialType) ? initialType as ItemType : "all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [matchingId, setMatchingId] = useState<number | null>(null);
  const [matches, setMatches] = useState<Record<number, Item[]>>({});
  const [matchErrors, setMatchErrors] = useState<Record<number, string>>({});

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(SAVED_REPORTS_KEY) ?? "[]");
      if (Array.isArray(stored)) setSavedIds(stored.filter((id): id is number => Number.isSafeInteger(id) && id > 0));
    } catch {
      // Browsing still works when local storage is unavailable or contains old data.
    }
  }, []);

  function toggleSaved(id: number) {
    const next = savedIds.includes(id) ? savedIds.filter((savedId) => savedId !== id) : [...savedIds, id];
    setSavedIds(next);
    try { window.localStorage.setItem(SAVED_REPORTS_KEY, JSON.stringify(next)); } catch { /* Storage is optional. */ }
  }

  async function copyReportLink(id: number) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/items/${id}`);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((current) => current === id ? null : current), 2500);
    } catch {
      setActionError("Could not copy the link. Open the report and copy its address instead.");
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (category !== "all") query.set("category", category);
    if (itemType !== "all") query.set("item_type", itemType);
    setLoading(true);
    setError("");
    fetch(`${API_BASE}?${query}`, { signal: controller.signal, credentials: "include" })
      .then((response) => { if (!response.ok) throw reportApiError(response, "Could not load reports. Check that the backend is running."); return response.json() as Promise<Item[]>; })
      .then(setItems)
      .catch((reason) => { if (reason.name !== "AbortError") setError(reason instanceof Error ? reason.message : "Could not load reports."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, category, itemType, refresh]);

  const visibleItems = items
    .filter((item) => (statusFilter === "all" || (statusFilter === "resolved" ? item.is_resolved : !item.is_resolved)) && (!savedOnly || savedIds.includes(item.id)))
    .sort((a, b) => {
      if (sortOrder === "az") return a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) || a.id - b.id;
      const difference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      return sortOrder === "oldest" ? difference || a.id - b.id : -difference || b.id - a.id;
    });
  const hasFilters = Boolean(searchInput || category !== "all" || itemType !== "all" || statusFilter !== "all" || sortOrder !== "newest" || savedOnly);

  function clearFilters() {
    setSearchInput("");
    setCategory("all");
    setItemType("all");
    setStatusFilter("all");
    setSortOrder("newest");
    setSavedOnly(false);
  }

  async function resolveItem(id: number) {
    if (!window.confirm("Mark this report as resolved?")) return;
    setActionError("");
    setResolvingId(id);
    try {
      const response = await authenticatedWrite(`${API_BASE}${id}/`, "PATCH", { is_resolved: true });
      if (response.status === 403) throw new Error("Only the report owner can mark it resolved.");
      if (!response.ok) throw new Error("Could not update the report.");
      setRefresh((value) => value + 1);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Could not update the report.");
    } finally { setResolvingId(null); }
  }

  async function showMatches(id: number) {
    setMatchingId(id);
    setMatchErrors((current) => ({ ...current, [id]: "" }));
    try {
      const response = await fetch(`${API_BASE}${id}/matches/`);
      if (!response.ok) throw new Error("Could not load possible matches.");
      const data: Item[] = await response.json();
      setMatches((current) => ({ ...current, [id]: data }));
    } catch (reason) {
      setMatchErrors((current) => ({ ...current, [id]: reason instanceof Error ? reason.message : "Could not load matches." }));
    } finally { setMatchingId(null); }
  }

  return <main className="min-h-screen bg-slate-50 text-slate-950">
    <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6"><Link href="/" className="flex items-center gap-3 font-bold text-emerald-950"><Image src="/logo.png" alt="" width={40} height={40} className="size-10 object-contain" /><span>Lost &amp; Found</span></Link><nav aria-label="Main navigation" className="flex items-center gap-5 text-sm font-semibold"><Link href="/" className="hover:text-emerald-800">Home</Link><Link href="/blog" className="hover:text-emerald-800">Blog</Link><Link href="/account" className="hover:text-emerald-800">Account</Link><Link href="/#report-form" className="rounded-full bg-emerald-800 px-4 py-2 text-white hover:bg-emerald-900">Report an item</Link></nav></div></header>
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14"><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Community reports</p><h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Browse items</h1><p className="mt-2 text-slate-600">Find an item by name, place, report type, or hashtag. Save reports to compare later on this device.</p>
      <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]"><div><label htmlFor="browse-search" className="mb-1 block text-xs font-bold uppercase text-slate-600">Search</label><input id="browse-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Item name or location" className="w-full rounded-xl border border-slate-300 px-4 py-3" /></div><div><label htmlFor="browse-category" className="mb-1 block text-xs font-bold uppercase text-slate-600">Report type</label><select id="browse-category" value={category} onChange={(event) => setCategory(event.target.value as ReportFilter)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="all">Lost and found</option><option value="lost">Lost only</option><option value="found">Found only</option></select></div><div><label htmlFor="browse-status" className="mb-1 block text-xs font-bold uppercase text-slate-600">Status</label><select id="browse-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3"><option value="all">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option></select></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><p aria-live="polite" className="text-slate-600">{loading ? "Searching reports..." : `${visibleItems.length} ${visibleItems.length === 1 ? "report" : "reports"} found`}</p>{hasFilters && <button onClick={clearFilters} className="font-bold text-emerald-800 hover:underline">Clear all filters</button>}</div></div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div className="flex flex-wrap gap-2" aria-label="Filter by item category"><button type="button" onClick={() => setSavedOnly((value) => !value)} aria-pressed={savedOnly} className={`rounded-full border px-4 py-2 text-sm font-semibold ${savedOnly ? "border-emerald-800 bg-emerald-800 text-white" : "border-slate-300 bg-white text-slate-800 hover:border-emerald-700"}`}>Saved on this device{savedIds.length ? ` (${savedIds.length})` : ""}</button><button onClick={() => setItemType("all")} aria-pressed={itemType === "all"} className={`rounded-full px-4 py-2 text-sm font-semibold ${itemType === "all" ? "bg-emerald-800 text-white" : "border border-slate-300 bg-white"}`}>All items</button>{ITEM_TAGS.map((tag) => <button key={tag.value} onClick={() => setItemType(tag.value)} aria-pressed={itemType === tag.value} className={`rounded-full px-4 py-2 text-sm font-semibold ${itemType === tag.value ? "bg-emerald-800 text-white" : "border border-slate-300 bg-white"}`}>{tag.label}</button>)}</div><div className="min-w-44"><label htmlFor="browse-sort" className="mb-1 block text-xs font-bold uppercase text-slate-600">Sort by</label><select id="browse-sort" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm"><option value="newest">Newest to oldest</option><option value="oldest">Oldest to newest</option><option value="az">Name A–Z</option></select></div></div>
      {actionError && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-red-800">{actionError}</p>}
      {error ? <p role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">{error}</p> : loading ? <p role="status" className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">Loading reports...</p> : visibleItems.length === 0 ? <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center"><p className="text-lg font-bold">No reports found</p><p className="mt-2 text-slate-600">{savedOnly ? "No saved reports match these filters. Save a report from the list to find it here later." : hasFilters ? "Try a different search or remove a filter." : "No items have been reported yet."}</p>{hasFilters && <button type="button" onClick={clearFilters} className="mt-4 font-bold text-emerald-800 hover:underline">Clear filters</button>}{!hasFilters && <Link href="/#report-form" className="mt-4 inline-flex rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-900">Report an item</Link>}</div> : <div className="mt-5 grid gap-4 md:grid-cols-2">{visibleItems.map((item) => <article key={item.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><Link href={`/items/${item.id}`} className="mb-4 flex h-48 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-50">{item.image_url ? <Image unoptimized src={item.image_url} alt={`Photo of ${item.title}`} width={640} height={360} className="h-full w-full object-contain" /> : <span className="text-sm text-slate-400">No photo</span>}</Link><div className="flex flex-wrap items-center gap-2 text-xs font-bold"><button type="button" onClick={() => toggleSaved(item.id)} aria-pressed={savedIds.includes(item.id)} aria-label={`${savedIds.includes(item.id) ? "Remove" : "Save"} ${item.title}${savedIds.includes(item.id) ? " from" : " to"} saved reports`} className={`rounded-full border px-3 py-1 text-xs font-bold ${savedIds.includes(item.id) ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white text-slate-700 hover:border-emerald-700"}`}>{savedIds.includes(item.id) ? "★ Saved" : "☆ Save"}</button><span className={item.category === "lost" ? "rounded-full bg-amber-100 px-3 py-1 text-amber-900" : "rounded-full bg-sky-100 px-3 py-1 text-sky-900"}>{item.category === "lost" ? "LOST" : "FOUND"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">#{item.item_type}</span><span className={item.is_resolved ? "rounded-full bg-slate-100 px-3 py-1 text-slate-600" : "rounded-full bg-emerald-100 px-3 py-1 text-emerald-800"}>{item.is_resolved ? "Resolved" : "Open"}</span></div><h2 className="mt-4 text-xl font-bold"><Link href={`/items/${item.id}`} className="hover:text-emerald-800 hover:underline">{item.title}</Link></h2><p className="mt-2 text-sm text-slate-500">{item.location} · {formatDate(item.created_at)}</p><p className="mt-4 line-clamp-3 flex-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.description}</p><div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-sm"><Link href={`/items/${item.id}`} className="font-bold text-emerald-800 hover:underline">View details →</Link><button type="button" onClick={() => void copyReportLink(item.id)} aria-label={`Copy link to ${item.title}`} className="font-semibold text-slate-600 hover:text-emerald-800 hover:underline">{copiedId === item.id ? "Link copied" : "Copy link"}</button><button type="button" onClick={() => void showMatches(item.id)} disabled={matchingId === item.id} className="rounded-xl bg-violet-700 px-4 py-2.5 font-bold text-white hover:bg-violet-800 disabled:opacity-60">{matchingId === item.id ? "Finding matches..." : "Find matches"}</button>{item.can_manage && !item.is_resolved && <button onClick={() => void resolveItem(item.id)} disabled={resolvingId === item.id} className="ml-auto font-semibold text-slate-600 hover:text-emerald-800 hover:underline disabled:opacity-60">{resolvingId === item.id ? "Updating..." : "Mark resolved"}</button>}</div>{matchErrors[item.id] && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{matchErrors[item.id]}</p>}{matches[item.id] && <MatchResults source={item} matches={matches[item.id]} />}</article>)}</div>}
    </div>
  </main>;
}
