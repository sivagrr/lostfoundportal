"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { currentUser, signOut, type PortalUser } from "../lib/auth";

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<PortalUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    currentUser()
      .then((result) => { if (active) setUser(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load account."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function logout() {
    setPending(true);
    setError("");
    try {
      await signOut();
      router.replace("/login");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log out.");
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="font-semibold text-emerald-800 hover:underline">← Lost &amp; Found</Link>
        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-3xl font-bold text-slate-950">Your account</h1>
          {loading ? <p className="mt-5 text-slate-600">Checking your account...</p> : user ? (
            <>
              <p className="mt-5 text-slate-700">Signed in as <strong>{user.username}</strong>.</p>
              {user.is_staff && <a href="http://localhost:8000/admin/" className="mt-4 block font-semibold text-emerald-800 hover:underline">Open Django admin →</a>}
              <button type="button" onClick={logout} disabled={pending} className="mt-7 rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                {pending ? "Logging out..." : "Log out"}
              </button>
            </>
          ) : (
            <p className="mt-5 text-slate-600">You are not logged in. <Link href="/login" className="font-semibold text-emerald-800 hover:underline">Log in</Link> or <Link href="/signup" className="font-semibold text-emerald-800 hover:underline">create an account</Link>.</p>
          )}
          {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
        </section>
      </div>
    </main>
  );
}
