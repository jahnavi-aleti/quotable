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

export function ExportReport({
  rangeLabel,
  messageCount,
  sentiment,
  issues,
  working,
}: {
  rangeLabel: string;
  messageCount: number;
  sentiment: { negative: number; neutral: number; positive: number };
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
    const markdown = [
      "# Feedback",
      rangeLabel,
      "",
      `Total messages: ${messageCount}`,
      `Negative: ${sentiment.negative}`,
      `Neutral: ${sentiment.neutral}`,
      `Positive: ${sentiment.positive}`,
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
