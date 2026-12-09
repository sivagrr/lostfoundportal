"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { authenticatedWrite, currentUser, signOut, type PortalUser } from "../lib/auth";
import { API_BASE, formatDate, type Item } from "../lib/items";

type Filter = "all" | "open" | "resolved";

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<PortalUser | null>(null);
  const [reports, setReports] = useState<Item[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}my-reports/`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error("Could not load your reports. Check that the backend is running.");
      setReports(await response.json());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load your reports.");
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    currentUser()
      .then((result) => { if (active) { setUser(result); if (result) void loadReports(); } })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load your account."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadReports]);

  async function logout() {
    setLoggingOut(true);
    setError("");
    try {
      await signOut();
      router.replace("/login");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log out.");
      setLoggingOut(false);
    }
  }

  async function resolve(report: Item) {
    if (!window.confirm(`Mark “${report.title}” as resolved?`)) return;
    setPendingId(report.id);
    setError("");
    try {
      const response = await authenticatedWrite(`${API_BASE}${report.id}/`, "PATCH", { is_resolved: true });
      if (!response.ok) throw new Error("Could not update this report. Please try again.");
      setReports((current) => current.map((item) => item.id === report.id ? { ...item, is_resolved: true } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this report.");
    } finally {
      setPendingId(null);
    }
  }

  async function deleteReport(report: Item) {
    if (!window.confirm(`Permanently delete "${report.title}"? This cannot be undone.`)) return;
    setDeletingId(report.id);
    setError("");
    try {
      const response = await authenticatedWrite(`${API_BASE}${report.id}/`, "DELETE", {});
      if (response.status === 403) throw new Error("Only the report owner can delete it.");
      if (!response.ok) throw new Error("Could not delete this report. Please try again.");
      setReports((current) => current.filter((item) => item.id !== report.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete this report.");
    } finally {
      setDeletingId(null);
    }
  }

  const openCount = reports.filter((report) => !report.is_resolved).length;
  const visibleReports = reports.filter((report) => filter === "all" || (filter === "open" ? !report.is_resolved : report.is_resolved));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6"><Link href="/" className="flex items-center gap-3 font-bold text-emerald-950"><Image src="/logo.png" alt="" width={40} height={40} className="size-10 object-contain" /><span>Lost &amp; Found</span></Link><Link href="/" className="text-sm font-semibold text-emerald-800 hover:underline">Back to portal</Link></div></header>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {loading ? <p role="status" className="rounded-2xl border border-slate-200 bg-white p-7 text-slate-600">Checking your account...</p> : !user ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"><h1 className="text-3xl font-bold">Your account</h1><p className="mt-3 text-slate-600">Log in to see and manage the reports you have submitted.</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/login" className="rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white">Log in</Link><Link href="/signup" className="rounded-xl border border-slate-300 px-5 py-3 font-bold">Create an account</Link></div></section>
        ) : <>
          <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Your space</p><h1 className="mt-2 text-4xl font-bold tracking-tight">Welcome, {user.username}</h1><p className="mt-3 text-slate-600">Track the items you reported and keep their status up to date.</p></div><div className="flex flex-wrap gap-2"><Link href="/#report-form" className="rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-900">+ Report an item</Link><button type="button" onClick={logout} disabled={loggingOut} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">{loggingOut ? "Logging out..." : "Log out"}</button></div></div>
          <section aria-labelledby="profile-heading" className="mt-9 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-4">
              <div aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold uppercase text-emerald-900">{user.username.charAt(0)}</div>
              <div><h2 id="profile-heading" className="text-xl font-bold">Profile information</h2><p className="mt-1 text-sm text-slate-600">Your account details</p></div>
            </div>
            <dl className="mt-6 grid gap-5 border-t border-slate-100 pt-6 sm:grid-cols-2">
              <div><dt className="text-sm font-semibold text-slate-500">Username</dt><dd className="mt-1 break-words font-medium">{user.username}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Email</dt><dd className="mt-1 break-all font-medium">{user.email || "No email on this account"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Member since</dt><dd className="mt-1 font-medium">{formatDate(user.date_joined)}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Account type</dt><dd className="mt-1 font-medium">{user.is_staff ? "Staff" : "Member"}</dd></div>
            </dl>
          </section>
          <div className="mt-9 grid gap-4 sm:grid-cols-3">{([ ["Total reports", reports.length], ["Open", openCount], ["Resolved", reports.length - openCount] ] as const).map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><p className="text-sm font-semibold text-slate-600">{label}</p><p className="mt-3 text-4xl font-bold text-emerald-900">{reportsLoading ? "—" : value}</p></div>)}</div>
          <section className="mt-10" aria-labelledby="reports-heading"><div className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="reports-heading" className="text-2xl font-bold">My reports</h2><p className="mt-1 text-sm text-slate-600">Reports submitted while signed in to this account.</p></div><button type="button" onClick={() => void loadReports()} disabled={reportsLoading} className="text-sm font-semibold text-emerald-800 hover:underline disabled:opacity-60">Refresh reports</button></div>
            <div className="mt-5 flex gap-2" role="group" aria-label="Filter your reports">{(["all", "open", "resolved"] as const).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={`rounded-full px-4 py-2 text-sm font-semibold capitalize ${filter === value ? "bg-emerald-800 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"}`}>{value}</button>)}</div>
            {reportsLoading ? <p role="status" className="mt-5 rounded-2xl border border-slate-200 bg-white p-7 text-slate-600">Loading your reports...</p> : visibleReports.length === 0 ? <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center"><p className="font-semibold">{reports.length ? `No ${filter} reports.` : "You have not submitted any reports yet."}</p><p className="mt-2 text-sm text-slate-600">{reports.length ? "Choose another filter to see your reports." : "Share what you lost or found to get started."}</p>{reports.length === 0 && <Link href="/#report-form" className="mt-5 inline-block rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white">Create a report</Link>}</div> : <div className="mt-5 grid gap-4 md:grid-cols-2">{visibleReports.map((report) => <article key={report.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-center gap-2 text-xs font-bold"><span className={report.category === "lost" ? "rounded-full bg-amber-100 px-3 py-1 text-amber-900" : "rounded-full bg-sky-100 px-3 py-1 text-sky-900"}>{report.category === "lost" ? "LOST" : "FOUND"}</span><span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">#{report.item_type}</span><span className={report.is_resolved ? "rounded-full bg-slate-100 px-3 py-1 text-slate-600" : "rounded-full bg-emerald-100 px-3 py-1 text-emerald-800"}>{report.is_resolved ? "Resolved" : "Open"}</span></div><h3 className="mt-4 text-xl font-bold">{report.title}</h3><p className="mt-2 text-sm text-slate-600">{report.location} · {formatDate(report.created_at)}</p><p className="mt-3 line-clamp-2 flex-1 text-sm text-slate-700">{report.description}</p><div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-sm"><Link href={`/items/${report.id}`} className="font-bold text-emerald-800 hover:underline">View report</Link><Link href={`/items/${report.id}/edit`} className="font-semibold text-emerald-800 hover:underline">Edit</Link><button type="button" onClick={() => void deleteReport(report)} disabled={deletingId === report.id} className="font-semibold text-red-700 hover:underline disabled:opacity-60">{deletingId === report.id ? "Deleting..." : "Delete"}</button>{!report.is_resolved && <button type="button" onClick={() => void resolve(report)} disabled={pendingId === report.id} className="ml-auto font-semibold text-slate-600 hover:text-emerald-800 hover:underline disabled:opacity-60">{pendingId === report.id ? "Updating..." : "Mark resolved"}</button>}</div></article>)}</div>}
          </section>
          {user.is_staff && <div className="mt-8 flex flex-wrap gap-5 text-sm font-semibold text-emerald-800"><Link href="/blog/manage" className="hover:underline">Write a blog post →</Link>{process.env.NEXT_PUBLIC_DJANGO_ADMIN_URL && <a href={process.env.NEXT_PUBLIC_DJANGO_ADMIN_URL} className="hover:underline">Open Django admin →</a>}</div>}
        </>}
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
      </div>
    </main>
  );
}
