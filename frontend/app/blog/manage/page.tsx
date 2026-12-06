"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { authenticatedWrite, currentUser, type PortalUser } from "../../lib/auth";

const MANAGE_URL = "http://localhost:8000/api/blog/manage/";
type Entry = { id: number; title: string; slug: string; is_published: boolean; image: string | null };

export default function ManageBlogPage() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [posts, setPosts] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");

  async function loadPosts() {
    const response = await fetch(MANAGE_URL, { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("Could not load blog posts.");
    setPosts(await response.json());
  }

  useEffect(() => {
    currentUser()
      .then(async (account) => { setUser(account); if (account?.is_staff) await loadPosts(); })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Could not check your account."))
      .finally(() => setChecking(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setSaved(""); setBusy(true);
    const form = event.currentTarget;
    const data = new FormData(form);
    const photo = data.get("image");
    if (photo instanceof File && !photo.size) data.delete("image");
    data.set("is_published", data.get("is_published") === "on" ? "true" : "false");
    try {
      const response = await authenticatedWrite(MANAGE_URL, "POST", data);
      const result: { detail?: string; is_published?: boolean } = await response.json();
      if (!response.ok) throw new Error(result.detail ?? "Could not save the post.");
      form.reset();
      setSaved(result.is_published ? "Article published." : "Draft saved.");
      await loadPosts();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the post."); }
    finally { setBusy(false); }
  }

  async function changePublish(post: Entry) {
    setError(""); setBusy(true);
    try {
      const response = await authenticatedWrite(`${MANAGE_URL}${post.id}/`, "PATCH", { is_published: !post.is_published });
      if (!response.ok) throw new Error("Could not update the post.");
      await loadPosts();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update the post."); }
    finally { setBusy(false); }
  }

  async function remove(post: Entry) {
    if (!window.confirm(`Delete “${post.title}” permanently?`)) return;
    setError(""); setBusy(true);
    try {
      const response = await authenticatedWrite(`${MANAGE_URL}${post.id}/`, "DELETE", {});
      if (!response.ok) throw new Error("Could not delete the post.");
      await loadPosts();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete the post."); }
    finally { setBusy(false); }
  }

  const field = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 focus:border-emerald-700 focus:outline-none";
  return <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-950"><div className="mx-auto max-w-4xl">
    <nav className="mb-9 flex flex-wrap gap-5 text-sm font-semibold text-emerald-800"><Link href="/blog">← Blog</Link><Link href="/account">Account</Link></nav>
    <p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Staff workspace</p><h1 className="mt-2 text-4xl font-bold tracking-tight">Manage blog</h1><p className="mt-3 text-slate-600">Write a guide, save it as a draft, or publish it for everyone to read.</p>
    {checking ? <p role="status" className="mt-8">Checking your account...</p> : !user ? <p className="mt-8 rounded-2xl bg-white p-6">Please <Link href="/login" className="font-bold text-emerald-800 underline">log in</Link> with a staff account.</p> : !user.is_staff ? <p className="mt-8 rounded-2xl bg-white p-6">Only staff can manage blog posts.</p> : <>
      <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-2xl font-bold">New post</h2>
        <label className="block text-sm font-semibold">Title<input name="title" required maxLength={200} className={field} placeholder="A clear title for your guide" /></label>
        <label className="block text-sm font-semibold">Summary<textarea name="description" rows={2} className={field} placeholder="A short introduction shown on the blog page" /></label>
        <label className="block text-sm font-semibold">Article<textarea name="content" required rows={12} className={field} placeholder="Write your article here" /></label>
        <div className="grid gap-5 sm:grid-cols-2"><label className="block text-sm font-semibold">Category<input name="category" maxLength={100} className={field} placeholder="e.g. Community guide" /></label><label className="block text-sm font-semibold">Cover image (optional)<input name="image" type="file" accept="image/jpeg,image/png,image/webp" className={field} /></label></div>
        <label className="flex items-center gap-3 text-sm font-semibold"><input name="is_published" type="checkbox" className="size-5 accent-emerald-800" />Publish now</label>
        <button disabled={busy} className="rounded-xl bg-emerald-800 px-6 py-3 font-bold text-white hover:bg-emerald-900 disabled:opacity-60">{busy ? "Saving..." : "Save post"}</button>
      </form>
      <section className="mt-10"><h2 className="text-2xl font-bold">Your posts</h2>{posts.length === 0 ? <p className="mt-4 text-slate-600">No posts yet. Start with a guide above.</p> : <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">{posts.map((post) => <li key={post.id} className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="font-bold">{post.title}</p><p className="mt-1 text-sm text-slate-500">{post.is_published ? "Published" : "Draft"}</p></div><div className="flex flex-wrap items-center gap-4 text-sm font-semibold">{post.is_published && <Link href={`/blog/${post.slug}`} className="text-emerald-800 hover:underline">View</Link>}<button type="button" disabled={busy} onClick={() => void changePublish(post)} className="text-emerald-800 hover:underline disabled:opacity-60">{post.is_published ? "Unpublish" : "Publish"}</button><button type="button" disabled={busy} onClick={() => void remove(post)} className="text-red-700 hover:underline disabled:opacity-60">Delete</button></div></li>)}</ul>}</section>
    </>}
    {saved && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-emerald-900">{saved}</p>}{error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
  </div></main>;
}
