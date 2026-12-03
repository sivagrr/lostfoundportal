const AUTH_BASE =
  process.env.NEXT_PUBLIC_DJANGO_AUTH_URL ?? "http://localhost:8000/api/auth/";

export type PortalUser = {
  username: string;
  email: string;
  date_joined: string;
  is_staff: boolean;
};

async function csrfToken(): Promise<string> {
  const response = await fetch(`${AUTH_BASE}csrf/`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not connect to the login server.");
  const data: { csrfToken: string } = await response.json();
  return data.csrfToken;
}

export async function authenticatedWrite(url: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body: object | FormData): Promise<Response> {
  const token = await csrfToken();
  const isForm = body instanceof FormData;
  return fetch(url, {
    method,
    credentials: "include",
    headers: isForm ? { "X-CSRFToken": token } : { "Content-Type": "application/json", "X-CSRFToken": token },
    body: isForm ? body : JSON.stringify(body),
  });
}

async function postAuth<T>(path: string, body: object): Promise<T> {
  const token = await csrfToken();
  const response = await fetch(`${AUTH_BASE}${path}/`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRFToken": token },
    body: JSON.stringify(body),
  });
  const data: { detail?: string } = await response.json();
  if (!response.ok) throw new Error(data.detail ?? "Please try again.");
  return data as T;
}

export function signIn(username: string, password: string): Promise<PortalUser> {
  return postAuth("login", { username, password });
}

export type VerificationNotice = { detail: string; delivery: "smtp" | "console" };

export function signUp(username: string, email: string, password: string): Promise<VerificationNotice> {
  return postAuth("signup", { username, email, password });
}

export function verifyEmail(uid: string, token: string): Promise<{ detail: string }> {
  return postAuth("verify-email", { uid, token });
}

export function resendVerification(username: string): Promise<VerificationNotice> {
  return postAuth("resend-verification", { username });
}

export function signOut(): Promise<{ detail: string }> {
  return postAuth("logout", {});
}

export async function currentUser(): Promise<PortalUser | null> {
  const response = await fetch(`${AUTH_BASE}me/`, {
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not check your account.");
  return response.json();
}
