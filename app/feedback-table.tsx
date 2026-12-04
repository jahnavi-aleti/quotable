import type { StoredFeedback } from "@/lib/types";

export function FeedbackTable({ rows }: { rows: StoredFeedback[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-stone-600">No rows to show.</p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
          <tr>
            <th className="px-3 py-2 font-medium">id</th>
            <th className="px-3 py-2 font-medium">text</th>
            <th className="px-3 py-2 font-medium">date</th>
            <th className="px-3 py-2 font-medium">rating</th>
            <th className="px-3 py-2 font-medium">source</th>
            <th className="px-3 py-2 font-medium">user type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-stone-100 align-top last:border-0">
              <td className="px-3 py-2 font-mono text-xs">{row.id}</td>
              <td className="max-w-md px-3 py-2">{row.text}</td>
              <td className="whitespace-nowrap px-3 py-2">{row.date}</td>
              <td className="px-3 py-2">{row.rating ?? "—"}</td>
              <td className="px-3 py-2">{row.source}</td>
              <td className="px-3 py-2">{row.userType ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
