import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import { BoardFilters } from "@/app/board-filters";
import { ExportReport } from "@/app/export-report";
import type { ThemeGroup, ThemeTrend } from "@/lib/group-themes";
import { formatMessageDate, issuePath } from "@/lib/theme-detail";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"] });

function trendText(trend: ThemeTrend) {
  if (trend === "new") return "↑ new";
  if (trend === "rising") return "↑ rising";
  if (trend === "falling") return "↓ falling";
  return "→ flat";
}

function severityText(group: ThemeGroup) {
  if (group.sentiment === "positive") return "Positive";
  if (group.severity === "high") return "High (3)";
  if (group.severity === "medium") return "Med (2)";
  if (group.severity === "low") return "Low (1)";
  return group.severity;
}

function severityTone(group: ThemeGroup) {
  if (group.sentiment === "positive") return "bg-[#e7f3e4] text-[#4d7a46]";
  if (group.severity === "high") return "bg-[#f6ebe4] text-[#9a6a50]";
  return "bg-[#f1f1f1] text-[#6d6d6d]";
}

function quoteLabel(count: number) {
  return count === 1 ? "1 quote" : `${count} quotes`;
}

function IssueTable({
  rows,
  numbered,
}: {
  rows: ThemeGroup[];
  numbered: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-lg">
        <thead className="font-mono text-sm uppercase tracking-[0.16em] text-stone-950/45">
          <tr>
            <th className="w-8 py-2 font-medium">#</th>
            <th className="py-2 font-medium">Theme</th>
            <th className="py-2 font-medium">Msgs</th>
            <th className="py-2 font-medium">Users</th>
            <th className="py-2 font-medium">Severity</th>
            <th className="py-2 font-medium">Trend</th>
            <th className="py-2 text-right font-medium">Evidence</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((group, index) => (
            <tr key={group.theme} className="border-t border-stone-950/10">
              <td className="py-3 tabular-nums text-stone-950/40">{numbered ? index + 1 : "—"}</td>
              <td className="py-3">
                <Link href={issuePath(group.theme)} className="font-semibold text-stone-950">
                  {group.theme}
                </Link>
              </td>
              <td className="py-3 tabular-nums">{group.reviews}</td>
              <td className="py-3 tabular-nums">{group.users}</td>
              <td className="py-3">
                <span className={`inline-flex rounded-full px-3 py-1 text-lg ${severityTone(group)}`}>
                  {severityText(group)}
                </span>
              </td>
              <td className="py-3 text-stone-950/70">{trendText(group.trend)}</td>
              <td className="py-3 text-right">
                <Link href={issuePath(group.theme)} className="underline decoration-stone-950/25 underline-offset-4">
                  {quoteLabel(group.quotes.length)}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function reportRows(rows: ThemeGroup[], numbered: boolean) {
  return rows.map((group, index) => ({
    rank: numbered ? String(index + 1) : "—",
    theme: group.theme,
    messages: group.reviews,
    users: group.users,
    severity: severityText(group),
    trend: trendText(group.trend),
    quotes: quoteLabel(group.quotes.length),
  }));
}

export function IssueBoard({
  periodLabel,
  range,
  messageCount,
  sentiment,
  issues,
  working,
  date,
  source,
  userType,
  sources,
  userTypes,
  unsetUserType,
}: {
  periodLabel: string;
  range: { start: string; end: string };
  messageCount: number;
  sentiment: { negative: number; neutral: number; positive: number };
  issues: ThemeGroup[];
  working: ThemeGroup[];
  date: string;
  source: string;
  userType: string;
  sources: string[];
  userTypes: string[];
  unsetUserType: boolean;
}) {
  const rangeLabel = `${formatMessageDate(range.start)} – ${formatMessageDate(range.end)}`;
  const themeCount = issues.length === 1 ? "1 THEME" : `${issues.length} THEMES`;

  return (
    <div className="bg-white px-8 py-10 sm:px-10">
      <header className="flex items-center justify-end gap-4">
        <Link href="/" className="text-lg underline decoration-stone-950/25 underline-offset-4">
          Upload dataset
        </Link>
        <ExportReport
          rangeLabel={rangeLabel}
          messageCount={messageCount}
          sentiment={sentiment}
          issues={reportRows(issues, true)}
          working={reportRows(working, false)}
        />
      </header>

      <section className="mt-8 border-t border-stone-950/15 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-sm uppercase tracking-[0.2em] text-stone-950/50">
          <span>{periodLabel}</span>
          <span>{rangeLabel}</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Count value={messageCount} label="Total messages" />
          <Count value={sentiment.negative} label="Negative" />
          <Count value={sentiment.neutral} label="Neutral" />
          <Count value={sentiment.positive} label="Positive" />
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className={`${display.className} text-6xl tracking-tight`}>Top issues</h2>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-stone-950/45">{themeCount}</p>
        </div>
        <p className="mt-2 text-lg text-stone-950/60">Ranked by number of messages.</p>
        <div className="mt-4">
          <BoardFilters
            date={date}
            source={source}
            userType={userType}
            sources={sources}
            userTypes={userTypes}
            unsetUserType={unsetUserType}
          />
        </div>
        <div className="mt-4">
          {issues.length > 0 ? (
            <IssueTable rows={issues} numbered />
          ) : (
            <p className="text-base text-stone-600">No issues in this window.</p>
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className={`${display.className} text-6xl tracking-tight`}>What’s working</h2>
        <div className="mt-3">
          {working.length > 0 ? (
            <IssueTable rows={working} numbered={false} />
          ) : (
            <p className="text-base text-stone-600">No positive themes in this window.</p>
          )}
        </div>
      </section>
    </div>
  );
}

function Count({
  value,
  label,
  tone = "text-stone-900",
}: {
  value: number;
  label: string;
  tone?: string;
}) {
  return (
    <div>
      <p className={`${display.className} text-7xl tracking-tight ${tone}`}>{value}</p>
      <p className="mt-1 font-mono text-sm uppercase tracking-[0.16em] text-stone-950/50">{label}</p>
    </div>
  );
}
