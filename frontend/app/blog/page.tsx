import { Suspense } from "react";
import Link from "next/link";
import { getPublishedPosts, type BlogPost } from "../lib/blog";

export const metadata = {
  title: "Blog | Lost & Found Portal",
  description: "Guides and updates from the Lost & Found Portal.",
};

function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
}

function publishedDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

async function PostList() {
  let posts: BlogPost[];
  try {
    posts = await getPublishedPosts();
  } catch {
    return (
      <p role="alert" className="rounded-2xl bg-red-50 p-6 text-red-800">
        Blog posts could not be loaded. Check that Django is running and try again.
      </p>
    );
  }

  if (posts.length === 0) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-600">
        No blog posts have been published yet.
      </p>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {posts.map((post) => (
        <article key={post.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {post.image && (
            <Link href={`/blog/${post.slug}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={post.image}
                alt={post.title}
                loading="lazy"
                className="mb-5 aspect-video w-full rounded-xl object-cover"
              />
            </Link>
          )}
          {post.category_details?.name && (
            <p className="text-sm font-semibold text-emerald-700">{post.category_details.name}</p>
          )}
          <h2 className="mt-2 text-2xl font-bold text-slate-900">
            <Link href={`/blog/${post.slug}`} className="hover:text-emerald-800">
              {post.title}
            </Link>
          </h2>
          {post.description && <p className="mt-3 text-slate-600">{plainText(post.description)}</p>}
          {post.published_at && (
            <p className="mt-4 text-sm text-slate-500">{publishedDate(post.published_at)}</p>
          )}
          <Link href={`/blog/${post.slug}`} className="mt-5 inline-block font-semibold text-emerald-800 hover:underline">
            Read article →
          </Link>
        </article>
      ))}
    </div>
  );
}

export default function BlogPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12">
      <div className="mx-auto max-w-5xl">
        <nav className="mb-10 flex items-center justify-between gap-4">
          <Link href="/" className="font-bold text-emerald-800 hover:underline">← Lost &amp; Found</Link>
          <Link href="/blog" className="font-bold text-slate-900">Blog</Link>
        </nav>
        <p className="font-semibold uppercase tracking-wider text-emerald-700">Community guides</p>
        <h1 className="mt-2 text-4xl font-bold text-slate-900">Blog</h1>
        <p className="mb-10 mt-3 text-slate-600">Advice and updates to help our community return lost items.</p>
        <Suspense fallback={<p>Loading articles...</p>}>
          <PostList />
        </Suspense>
      </div>
    </main>
  );
}
