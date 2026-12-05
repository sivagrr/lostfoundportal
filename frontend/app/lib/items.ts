export const API_BASE = "http://localhost:8000/api/items/";

export function reportApiError(response: Response, fallback: string): Error {
  if (response.status === 402) {
    return new Error("Reports are unavailable because Blog API Service requires payment or a plan change. Check that service account; then refresh this page.");
  }
  return new Error(fallback);
}

export type ItemType =
  | "bags"
  | "books"
  | "tools"
  | "pencil"
  | "pen"
  | "clothes"
  | "keys"
  | "watches"
  | "others";

export type Item = {
  id: number;
  title: string;
  description: string;
  category: "lost" | "found";
  item_type: ItemType;
  location: string;
  contact_email: string;
  is_resolved: boolean;
  created_at: string;
  image_url: string | null;
  can_manage: boolean;
};

export const ITEM_TAGS: { value: ItemType; label: string; icon: string; color: string }[] = [
  { value: "bags", label: "Bags", icon: "🎒", color: "bg-emerald-600" },
  { value: "books", label: "Books", icon: "📚", color: "bg-amber-600" },
  { value: "tools", label: "Tools", icon: "🛠️", color: "bg-slate-700" },
  { value: "pencil", label: "Pencil", icon: "✏️", color: "bg-indigo-600" },
  { value: "pen", label: "Pen", icon: "🖊️", color: "bg-sky-700" },
  { value: "clothes", label: "Clothes", icon: "👕", color: "bg-pink-600" },
  { value: "keys", label: "Keys", icon: "🔑", color: "bg-orange-600" },
  { value: "watches", label: "Watches", icon: "⌚", color: "bg-violet-600" },
  { value: "others", label: "Others", icon: "✨", color: "bg-teal-700" },
];

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
