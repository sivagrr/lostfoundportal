// Keep browser sessions on the same origin as the site.
const backend = process.env.DJANGO_BACKEND_URL ?? "http://localhost:8000";

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  if (!path.length || !["auth", "items", "local-items", "blog"].includes(path[0])) {
    return Response.json({ detail: "Not found." }, { status: 404 });
  }

  const incoming = new URL(request.url);
  const destination = new URL(`/api/${path.map(encodeURIComponent).join("/")}/${incoming.search}`, backend);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("connection");
  headers.set("origin", incoming.origin);

  try {
    const response = await fetch(destination, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
    });
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete("transfer-encoding");
    responseHeaders.set("cache-control", "no-store");
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return Response.json({ detail: "The report server is unavailable." }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
