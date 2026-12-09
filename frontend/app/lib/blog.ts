import "server-only";

const POSTS_URL = `${process.env.DJANGO_BACKEND_URL ?? "http://localhost:8000"}/api/blog/posts/`;

export type BlogPost = {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  content: string;
  image: string | null;
  published_at: string | null;
  category_details: { name: string } | null;
  author_details: { name: string } | null;
};

export async function getPublishedPosts(): Promise<BlogPost[]> {
  const response = await fetch(POSTS_URL, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`Could not load blog posts (HTTP ${response.status}).`);
  }

  const result: BlogPost[] = await response.json();
  return Array.isArray(result) ? result : [];
}
