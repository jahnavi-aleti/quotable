import { Instrument_Serif } from "next/font/google";
import { IssueBoard } from "@/app/issue-board";
import type { BoardFilters } from "@/lib/board";
import { listThemeGroups } from "@/lib/tag-feedback";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"] });

export const dynamic = "force-dynamic";

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const from = one(params.from);
  const to = one(params.to);
  const dateParam = one(params.date);
  const date: BoardFilters["date"] =
    /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)
      ? "range"
      : dateParam === "last-week" || dateParam === "all"
        ? dateParam
        : "this-week";
  const filters: BoardFilters = {
    source: one(params.source),
    from,
    to,
    date,
    userType: one(params.userType),
  };
  const groups = await listThemeGroups(filters);
  const periodLabel = !groups.ok
    ? "FEEDBACK"
    : groups.isThisWeek
      ? "FEEDBACK THIS WEEK"
      : date === "last-week"
        ? "FEEDBACK LAST WEEK"
        : "FEEDBACK";

  return (
    <main className="min-h-screen text-stone-950">
      <div className="mx-auto flex min-h-screen max-w-[1840px] flex-col px-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-stone-950/15 py-5">
          <a href="/" className="flex items-baseline gap-2" aria-label="Quotable home">
            <span aria-hidden="true" className={`${display.className} text-5xl leading-none`}>
              “
            </span>
            <span className={`${display.className} text-5xl tracking-tight`}>Quotable</span>
          </a>
          <span className="font-mono text-sm uppercase tracking-[0.2em] text-stone-950/45">
            Voice of the customer
          </span>
        </header>
        <div className="flex-1 py-10">
          {groups.ok ? (
            <IssueBoard
              periodLabel={periodLabel}
              range={groups.range}
              messageCount={groups.messageCount}
              sentiment={groups.sentiment}
              issues={groups.issues}
              working={groups.working}
              trends={groups.trends}
              date={filters.date}
              source={filters.source}
              userType={filters.userType}
              sources={groups.sources}
              userTypes={groups.userTypes}
              unsetUserType={groups.unsetUserType}
            />
          ) : (
            <p className="text-sm text-amber-950">{groups.error}</p>
          )}
        </div>
        <footer className="border-t border-stone-950/15 py-4 text-right font-mono text-[9px] uppercase tracking-[0.16em] text-stone-950/40">
          Less noise. More knowing.
        </footer>
      </div>
    </main>
  );
}
