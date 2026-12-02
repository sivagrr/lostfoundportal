import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { BlogPost } from "../../lib/blog";

function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const key = process.env.BLOG_API_KEY;
  if (!key) throw new Error("BLOG_API_KEY is missing");

  const response = await fetch(
    `https://api.blogapiservice.com/api/v1/posts/${encodeURIComponent(slug)}/`,
    {
      headers: { "X-Api-Key": key, Accept: "application/json" },
      cache: "no-store",
    }
  );

  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Could not load this article.");

  const post: BlogPost & { status: string } = await response.json();
  if (post.status !== "published") notFound();

  return (
    <article className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
      {post.category_details?.name && (
        <p className="font-semibold text-emerald-700">
          {post.category_details.name}
        </p>
      )}

      <h1 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">
        {post.title}
      </h1>

      {post.image && (
        // The service provides a public image URL, so the browser loads it directly.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.image}
          alt={post.title}
          className="mt-6 aspect-video w-full rounded-2xl object-cover"
        />
      )}

      {post.description && (
        <p className="mt-5 text-lg text-slate-600">
          {plainText(post.description)}
        </p>
      )}

      <div className="mt-8 whitespace-pre-line border-t border-slate-200 pt-8 leading-8 text-slate-800">
        {plainText(post.content)}
      </div>
    </article>
  );
}

export default function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12">
      <div className="mx-auto max-w-3xl">
        <nav className="flex justify-between gap-4">
          <Link href="/blog" className="font-semibold text-emerald-800 hover:underline">
            ← Back to blog
          </Link>
          <Link href="/" className="font-semibold text-emerald-800 hover:underline">
            Lost & Found
          </Link>
        </nav>

        <Suspense fallback={<p className="mt-10">Loading article...</p>}>
          <Article params={params} />
        </Suspense>
      </div>
    </main>
  );
}
