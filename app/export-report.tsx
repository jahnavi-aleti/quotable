"use client";

type ReportRow = {
  rank: string;
  theme: string;
  messages: number;
  users: number;
  severity: string;
  trend: string;
  quotes: string;
};

type TrendReport = {
  theme: string;
  thisWeek: number;
  lastWeek: number;
  changeLabel: string;
  sentiment: string;
};

export function ExportReport({
  rangeLabel,
  messageCount,
  sentiment,
  problems,
  strengths,
  fallingStrengths,
  currentLabel,
  previousLabel,
  issues,
  working,
}: {
  rangeLabel: string;
  messageCount: number;
  sentiment: { negative: number; neutral: number; positive: number };
  problems: TrendReport[];
  strengths: TrendReport[];
  fallingStrengths: TrendReport[];
  currentLabel: string;
  previousLabel: string;
  issues: ReportRow[];
  working: ReportRow[];
}) {
  function download() {
    const table = (rows: ReportRow[]) =>
      [
        "# | Theme | Msgs | Users | Severity | Trend | Evidence",
        ...rows.map(
          (row) =>
            `${row.rank} | ${row.theme} | ${row.messages} | ${row.users} | ${row.severity} | ${row.trend} | ${row.quotes}`,
        ),
      ].join("\n");
    const trendTable = (rows: TrendReport[]) =>
      [
        `Theme | ${currentLabel} | ${previousLabel} | Change | Sentiment`,
        ...rows.map(
          (row) =>
            `${row.theme} | ${row.thisWeek} | ${row.lastWeek} | ${row.changeLabel} | ${row.sentiment}`,
        ),
      ].join("\n");
    const markdown = [
      "# Feedback",
      rangeLabel,
      "",
      `Total messages: ${messageCount}`,
      `Negative: ${sentiment.negative}`,
      `Neutral: ${sentiment.neutral}`,
      `Positive: ${sentiment.positive}`,
      "",
      "## Rising problems",
      problems.length > 0 ? trendTable(problems) : "No rising problems this week.",
      "",
      "## Rising strengths",
      strengths.length > 0 ? trendTable(strengths) : "No rising strengths this week.",
      "",
      "## Falling strengths",
      fallingStrengths.length > 0 ? trendTable(fallingStrengths) : "No strengths are falling this week.",
      "",
      "## Top issues",
      table(issues),
      "",
      "## What's working",
      working.length > 0 ? table(working) : "None in this window.",
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "feedback-report.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={download}
      className="bg-stone-950 px-6 py-3.5 text-lg font-medium text-white"
    >
      Export report
    </button>
  );
}
