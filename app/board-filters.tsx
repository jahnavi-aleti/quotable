"use client";

import { useRouter } from "next/navigation";

const pill =
  "inline-flex items-center gap-1.5 border border-stone-950/25 bg-white/40 px-4 py-2 text-xl text-stone-950";
const choice = "bg-transparent text-xl text-stone-950 outline-none";

export function BoardFilters({
  date,
  source,
  userType,
  sources,
  userTypes,
  unsetUserType,
}: {
  date: string;
  source: string;
  userType: string;
  sources: string[];
  userTypes: string[];
  unsetUserType: boolean;
}) {
  const router = useRouter();
  const sourceValue = source || (sources.length === 1 ? sources[0] : "");

  function apply(form: HTMLFormElement) {
    const data = new FormData(form);
    const params = new URLSearchParams();
    const nextDate = String(data.get("date") ?? "this-week");
    const nextSource = String(data.get("source") ?? "");
    const nextUserType = String(data.get("userType") ?? "");
    if (nextDate !== "this-week") params.set("date", nextDate);
    if (nextSource) params.set("source", nextSource);
    if (nextUserType) params.set("userType", nextUserType);
    const query = params.toString();
    router.push(query ? `/board?${query}` : "/board");
  }

  return (
    <form onChange={(event) => apply(event.currentTarget)} className="flex flex-wrap gap-2">
      <label className={pill}>
        <span className="text-stone-500">Source</span>
        <span className="text-stone-300">·</span>
        <select name="source" defaultValue={sourceValue} className={choice}>
          <option value="">All</option>
          {sources.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label className={pill}>
        <span className="text-stone-500">Date</span>
        <span className="text-stone-300">·</span>
        <select name="date" defaultValue={date === "range" ? "this-week" : date} className={choice}>
          <option value="this-week">This week</option>
          <option value="last-week">Previous week</option>
          <option value="all">All</option>
        </select>
      </label>
      <label className={pill}>
        <span className="text-stone-500">User type</span>
        <span className="text-stone-300">·</span>
        <select name="userType" defaultValue={userType} className={choice}>
          <option value="">All</option>
          {unsetUserType ? <option value="unset">Not set</option> : null}
          {userTypes.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
