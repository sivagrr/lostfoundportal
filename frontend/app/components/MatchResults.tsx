import Image from "next/image";
import Link from "next/link";
import { formatDate, type Item } from "../lib/items";

type Props = {
  source: Item;
  matches: Item[];
};

export default function MatchResults({ source, matches }: Props) {
  const target = source.category === "lost" ? "found" : "lost";

  return <section aria-label={`Possible ${target} item matches`} className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/70 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-xs font-bold uppercase tracking-wider text-violet-700">Match suggestions</p><h3 className="mt-1 text-lg font-bold text-violet-950">Possible {target} items</h3></div>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-800">{matches.length} {matches.length === 1 ? "result" : "results"}</span>
    </div>
    <p className="mt-2 text-sm text-violet-800">These reports share an item type, title word, or location. Check the details before contacting the reporter.</p>
    {matches.length === 0 ? <p className="mt-4 rounded-xl bg-white p-4 text-sm text-slate-700">No possible matches yet. Check again when more items are reported.</p> :
      <ul className="mt-4 grid gap-4">{matches.map((match) => <li key={match.id} className="overflow-hidden rounded-xl border border-violet-100 bg-white shadow-sm">
        <div className="flex h-36 items-center justify-center bg-slate-50">{match.image_url ? <Image unoptimized src={match.image_url} alt={`Photo of ${match.title}`} width={480} height={240} className="h-full w-full object-contain" /> : <span className="text-sm text-slate-400">No photo</span>}</div>
        <div className="p-4"><div className="flex flex-wrap gap-2 text-xs font-bold"><span className={match.category === "lost" ? "rounded-full bg-amber-100 px-2 py-1 text-amber-900" : "rounded-full bg-sky-100 px-2 py-1 text-sky-900"}>{match.category.toUpperCase()}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">#{match.item_type}</span></div><h4 className="mt-3 line-clamp-2 text-lg font-bold text-slate-950">{match.title}</h4><p className="mt-1 text-sm text-slate-600">{match.location} · {formatDate(match.created_at)}</p><Link href={`/items/${match.id}`} className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-violet-700 px-4 py-2 text-center text-sm font-bold text-white hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">View matching report →</Link></div>
      </li>)}</ul>}
    <p className="mt-4 text-xs text-violet-700">Suggestions are not confirmed matches.</p>
  </section>;
}
