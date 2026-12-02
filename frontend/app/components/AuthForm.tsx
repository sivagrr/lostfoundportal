"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signUp } from "../lib/auth";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const registering = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const username = String(form.get("username") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");

    if (registering && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    setError("");
    try {
      if (registering) await signUp(username, email, password);
      else await signIn(username, password);
      router.replace("/account");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-md">
        <Link href="/" className="font-semibold text-emerald-800 hover:underline">← Lost &amp; Found</Link>
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Your account</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-950">{registering ? "Create an account" : "Log in"}</h1>
          <p className="mt-2 text-slate-600">
            {registering ? "Join the Lost & Found community." : "Welcome back to Lost & Found."}
          </p>
          <form onSubmit={submit} className="mt-7 space-y-5">
            <label className="block text-sm font-semibold text-slate-800">
              Username
              <input name="username" autoComplete="username" required maxLength={150} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-emerald-700" />
            </label>
            {registering && (
              <label className="block text-sm font-semibold text-slate-800">
                Email
                <input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-emerald-700" />
              </label>
            )}
            <label className="block text-sm font-semibold text-slate-800">
              Password
              <input name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={8} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-emerald-700" />
            </label>
            {registering && (
              <label className="block text-sm font-semibold text-slate-800">
                Confirm password
                <input name="confirm" type="password" autoComplete="new-password" required minLength={8} className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-emerald-700" />
              </label>
            )}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <button type="submit" disabled={pending} className="w-full rounded-xl bg-emerald-800 px-5 py-3 font-bold text-white hover:bg-emerald-900 disabled:opacity-60">
              {pending ? "Please wait..." : registering ? "Create account" : "Log in"}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-600">
            {registering ? "Already have an account? " : "New here? "}
            <Link href={registering ? "/login" : "/signup"} className="font-semibold text-emerald-800 hover:underline">
              {registering ? "Log in" : "Create an account"}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
