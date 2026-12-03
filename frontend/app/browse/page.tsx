import { Suspense } from "react";
import BrowseContent from "./browse-content";

export const metadata = {
  title: "Browse items | Lost & Found",
  description: "Search lost and found reports by name, location, category, and status.",
};

export default function BrowsePage() {
  return <Suspense fallback={<main className="min-h-screen bg-slate-50 p-8 text-slate-600">Loading reports...</main>}><BrowseContent /></Suspense>;
}
