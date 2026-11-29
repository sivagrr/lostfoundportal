"use client";

import { useEffect, useState, type FormEvent } from "react";

type Item = {
  id: number;
  title: string;
  description: string;
  category: "lost" | "found";
  location: string;
  contact_email: string;
  is_resolved: boolean;
};

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [refresh, setRefresh] = useState(0);
  const [matches, setMatches] = useState<Record<number, Item[]>>({});

 useEffect(() => {
  const params = new URLSearchParams();

  if (search) params.set("search", search);
  if (category !== "all") params.set("category", category);

  fetch(`http://127.0.0.1:8000/api/items/?${params}`)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load items");
      return response.json();
    })
    .then((data: Item[]) => {
      setItems(data);
      setError("");
    })
    .catch((err: Error) => setError(err.message));
}, [search, category, refresh]);

async function handleSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();

  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));

  try {
    const response = await fetch("http://127.0.0.1:8000/api/items/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error("Could not save item. Check all fields.");
    }

    form.reset();
    setSearch("");
    setCategory("all");
    setRefresh((value) => value + 1);
    setError("");
  } catch (err) {
    setError(err instanceof Error ? err.message : "Something went wrong");
  }
}

async function resolveItem(id: number) {
  try {
    const response = await fetch(`http://127.0.0.1:8000/api/items/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_resolved: true }),
    });

    if (!response.ok) throw new Error("Could not resolve item");

    setRefresh((value) => value + 1);
    setError("");
  } catch (err) {
    setError(err instanceof Error ? err.message : "Something went wrong");
  }
}

async function showMatches(id: number) {
  try {
    const response = await fetch(
      `http://127.0.0.1:8000/api/items/${id}/matches/`
    );

    if (!response.ok) throw new Error("Could not load matches");

    const data: Item[] = await response.json();
    setMatches((current) => ({ ...current, [id]: data }));
    setError("");
  } catch (err) {
    setError(err instanceof Error ? err.message : "Something went wrong");
  }
}
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="mb-6 text-3xl font-bold">Lost & Found</h1>

      <form onSubmit={handleSubmit} className="mb-8 space-y-3 rounded border p-4">
  <h2 className="text-xl font-semibold">Report an item</h2>

  <input
    name="title"
    placeholder="Title"
    maxLength={200}
    required
    className="w-full rounded border p-2"
  />

  <textarea
    name="description"
    placeholder="Description"
    required
    className="w-full rounded border p-2"
  />

  <select name="category" required className="w-full rounded border p-2">
    <option value="lost">Lost</option>
    <option value="found">Found</option>
  </select>

  <input
    name="location"
    placeholder="Location"
    maxLength={200}
    required
    className="w-full rounded border p-2"
  />

  <input
    name="contact_email"
    type="email"
    placeholder="Contact email"
    required
    className="w-full rounded border p-2"
  />

  <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white">
    Submit report
  </button>
</form>

      {error && <p className="text-red-600">{error}</p>}

      <div className="mb-6 flex gap-3">
  <input
    className="flex-1 rounded border p-2"
    placeholder="Search title or location"
    value={search}
    onChange={(event) => setSearch(event.target.value)}
  />

  <select
    className="rounded border p-2"
    value={category}
    onChange={(event) => setCategory(event.target.value)}
  >
    <option value="all">All</option>
    <option value="lost">Lost</option>
    <option value="found">Found</option>
  </select>
</div>

<div className="space-y-4">
  {items.map((item) => (
    <article key={item.id} className="rounded border p-4">
      <h2 className="text-xl font-semibold">{item.title}</h2>
      <p>Category: {item.category}</p>
      <p>Location: {item.location}</p>
      <p>{item.description}</p>
      <p>Contact: {item.contact_email}</p>
      <p>Status: {item.is_resolved ? "Resolved" : "Open"}</p>
      {!item.is_resolved && (
  <button
    type="button"
    onClick={() => resolveItem(item.id)}
    className="mt-3 rounded bg-green-700 px-3 py-2 text-white"
  >
    Mark resolved
  </button>
)}

{item.category === "found" && (
  <>
    <button
      type="button"
      onClick={() => showMatches(item.id)}
      className="mt-3 ml-2 rounded bg-purple-700 px-3 py-2 text-white"
    >
      Suggest matches
    </button>

    {matches[item.id] && (
      <div className="mt-3 rounded border p-3">
        <h3 className="font-semibold">Possible lost items</h3>
        {matches[item.id].length === 0 ? (
          <p>No matches found.</p>
        ) : (
          matches[item.id].map((match) => (
            <p key={match.id}>
              {match.title} — {match.location} — {match.contact_email}
            </p>
          ))
        )}
      </div>
    )}
  </>
)}

    </article>
  ))}
</div>

    </main>
  );
}