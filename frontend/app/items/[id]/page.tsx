"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { API_BASE, formatDate, type Item } from "../../lib/items";
import { authenticatedWrite } from "../../lib/auth";

export default function ItemDetails() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-3xl px-4 py-12">Loading report...</p>}>
      <ItemDetailsContent />
    </Suspense>
  );
}

function ItemDetailsContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [matches, setMatches] = useState<Item[] | null>(null);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState("");
  const [resolving, setResolving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const loading = loadedId !== id;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}${id}/`, { signal: controller.signal, credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error(response.status === 404 ? "Report not found." : "Could not load this report.");
        return response.json();
      })
      .then((data: Item) => {
        setItem(data);
        setError("");
        setLoadedId(id);
      })
      .catch((reason: Error) => {
        if (reason.name !== "AbortError") {
          setItem(null);
          setError(reason.message);
          setLoadedId(id);
        }
      });
    return () => controller.abort();
  }, [id, refresh]);

  async function showMatches() {
    setMatchesLoading(true);
    setMatchesError("");
    try {
      const response = await fetch(`${API_BASE}${id}/matches/`);
      if (!response.ok) throw new Error("Could not load possible matches.");
      setMatches(await response.json());
    } catch (reason) {
      setMatchesError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setMatchesLoading(false);
    }
  }

  async function resolveItem() {
    if (!window.confirm("Mark this report as resolved?")) return;
    setResolving(true);
    setError("");
    try {
      const response = await authenticatedWrite(`${API_BASE}${id}/`, "PATCH", { is_resolved: true });
      if (response.status === 403) throw new Error("Only the report owner can mark it resolved.");
      if (!response.ok) throw new Error("Could not update the report.");
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setResolving(false);
    }
  }

  async function deleteItem() {
    if (!item || !window.confirm(`Permanently delete "${item.title}"? This cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    try {
      const response = await authenticatedWrite(`${API_BASE}${id}/`, "DELETE", {});
      if (response.status === 403) throw new Error("Only the report owner can delete it.");
      if (!response.ok) throw new Error("Could not delete the report.");
      router.replace("/account");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete the report.");
      setDeleting(false);
    }
  }

  return (
    <>
      <header className="border-b border-emerald-950/10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3 font-bold text-emerald-950"><Image src="/logo.png" alt="" width={40} height={40} className="size-10 object-contain" /><span className="text-lg tracking-tight">Lost &amp; Found</span></Link>
          <Link href="/browse" className="text-sm font-bold text-emerald-800 hover:underline">Browse items →</Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <Link href="/browse" className="text-sm font-bold text-emerald-800 hover:underline">← Back to all items</Link>
        {loading ? (
          <div role="status" className="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-slate-600">Loading report...</div>
        ) : error && !item ? (
          <div role="alert" className="mt-6 rounded-3xl border border-red-200 bg-red-50 p-8 text-red-800"><h1 className="text-xl font-bold">{error}</h1><p className="mt-2">Return to the list and choose another item.</p></div>
        ) : item ? (
          <>
            <article className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
              <div className="flex flex-wrap gap-2 text-xs font-bold"><span className={item.category === "lost" ? "rounded-full bg-amber-100 px-3 py-1 text-amber-900" : "rounded-full bg-sky-100 px-3 py-1 text-sky-900"}>{item.category === "lost" ? "LOST" : "FOUND"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">#{item.item_type}</span><span className={item.is_resolved ? "rounded-full bg-slate-100 px-3 py-1 text-slate-600" : "rounded-full bg-emerald-100 px-3 py-1 text-emerald-800"}>{item.is_resolved ? "Resolved" : "Open"}</span></div>
              <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">{item.title}</h1>
              {item.image_url && <Image unoptimized src={item.image_url} alt={`Photo of ${item.title}`} width={960} height={640} className="mt-6 max-h-[32rem] w-full rounded-2xl object-contain bg-slate-50" />}
              <p className="mt-3 text-sm text-slate-500">Reported {formatDate(item.created_at)}</p>
              <div className="mt-8 grid gap-6 border-t border-slate-100 pt-7 sm:grid-cols-2"><div><h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Location</h2><p className="mt-2 text-lg font-semibold">{item.location}</p></div><div><h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Contact</h2><a href={`mailto:${item.contact_email}`} className="mt-2 inline-block break-all font-semibold text-emerald-800 hover:underline">{item.contact_email}</a></div></div>
              <div className="mt-8 border-t border-slate-100 pt-7"><h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Description</h2><p className="mt-3 whitespace-pre-wrap leading-7 text-slate-700">{item.description}</p></div>
              <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-100 pt-7"><a href={`mailto:${item.contact_email}`} className="rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white hover:bg-emerald-900">Email reporter</a>{item.category === "found" && <button type="button" onClick={showMatches} disabled={matchesLoading} className="rounded-xl border border-violet-300 px-5 py-3 font-bold text-violet-800 hover:bg-violet-50 disabled:opacity-60">{matchesLoading ? "Finding matches..." : "See possible matches"}</button>}{item.can_manage && <Link href={`/items/${id}/edit`} className="rounded-xl border border-emerald-300 px-5 py-3 font-semibold text-emerald-800 hover:bg-emerald-50">Edit report</Link>}{item.can_manage && <button type="button" onClick={deleteItem} disabled={deleting} className="rounded-xl border border-red-200 px-5 py-3 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">{deleting ? "Deleting..." : "Delete report"}</button>}{item.can_manage && !item.is_resolved && <button type="button" onClick={resolveItem} disabled={resolving} className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{resolving ? "Updating..." : "Mark resolved"}</button>}</div>
              {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
            </article>
            {item.category === "found" && (matchesError || matches) && <section className="mt-7 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><h2 className="text-xl font-bold">Possible lost items</h2><p className="mt-1 text-sm text-slate-600">Suggestions share a title word, location, or hashtag. They are not confirmed matches.</p>{matchesError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">{matchesError}</p>}{matches && (matches.length === 0 ? <p className="mt-5 rounded-xl bg-slate-50 p-5 text-slate-600">No possible matches yet.</p> : <ul className="mt-5 space-y-3">{matches.map((match) => <li key={match.id}><Link href={`/items/${match.id}`} className="block rounded-xl border border-slate-200 p-4 hover:border-emerald-300 hover:bg-emerald-50"><span className="block font-bold">{match.title}</span><span className="mt-1 block text-sm text-slate-600">{match.location} · #{match.item_type}</span></Link></li>)}</ul>)}</section>}
          </>
        ) : null}
      </main>
    </>
  );
}
