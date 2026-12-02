import "server-only";

const POSTS_URL =
  "https://api.blogapiservice.com/api/v1/posts/project/lost-found-item/";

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
  const key = process.env.BLOG_API_KEY;

  if (!key) {
    throw new Error("BLOG_API_KEY is missing from frontend/.env.local");
  }

  const url = new URL(POSTS_URL);
  url.searchParams.set("status", "published");
  url.searchParams.set("page", "1");
  url.searchParams.set("per_page", "20");

  const response = await fetch(url, {
    headers: {
      "X-Api-Key": key,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Could not load blog posts (HTTP ${response.status}).`);
  }

  const result: { data?: BlogPost[] } = await response.json();
  return Array.isArray(result.data) ? result.data : [];
}