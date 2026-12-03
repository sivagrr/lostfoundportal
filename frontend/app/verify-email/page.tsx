"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { verifyEmail } from "../lib/auth";

function VerificationContent() {
  const params = useSearchParams();
  const uid = params.get("uid");
  const token = params.get("token");
  const started = useRef<string | null>(null);
  const [state, setState] = useState<"checking" | "success" | "error">("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!uid || !token) {
      if (started.current) return;
      setState("error");
      setMessage("This verification link is incomplete.");
      return;
    }
    const linkId = `${uid}:${token}`;
    if (started.current === linkId) return;
    started.current = linkId;
    verifyEmail(uid, token)
      .then((result) => {
        setState("success");
        setMessage(result.detail);
      })
      .catch((reason) => {
        setState("error");
        setMessage(reason instanceof Error ? reason.message : "This link could not be verified.");
      })
      .finally(() => window.history.replaceState(null, "", "/verify-email"));
  }, [uid, token]);

  return (
    <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-3xl font-bold text-slate-950">Verify your email</h1>
      {state === "checking" ? <p role="status" className="mt-5 text-slate-600">Checking your verification link...</p> : (
        <p role={state === "error" ? "alert" : "status"} className={`mt-5 rounded-xl p-4 ${state === "success" ? "bg-emerald-50 text-emerald-950" : "bg-red-50 text-red-800"}`}>{message}</p>
      )}
      {state === "success" && <Link href="/login" className="mt-6 inline-block rounded-xl bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900">Log in</Link>}
      {state === "error" && <Link href="/signup" className="mt-6 inline-block font-semibold text-emerald-800 hover:underline">Back to sign up</Link>}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-md">
        <Link href="/" className="font-semibold text-emerald-800 hover:underline">← Lost &amp; Found</Link>
        <Suspense fallback={<p className="mt-8 text-slate-600">Loading verification link...</p>}>
          <VerificationContent />
        </Suspense>
      </div>
    </main>
  );
}
