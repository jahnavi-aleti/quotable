"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { uploadFeedbackCsv } from "@/app/actions";
import { FeedbackTable } from "@/app/feedback-table";
import { emptyUploadState } from "@/lib/types";

export function UploadForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    uploadFeedbackCsv,
    emptyUploadState,
  );

  useEffect(() => {
    if (state.acceptedCount > 0) router.refresh();
  }, [state, router]);
  const hasResult =
    state.error !== null ||
    state.acceptedCount > 0 ||
    state.rejectedCount > 0 ||
    state.skippedEmpty > 0;

  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4">
        <label className="block text-sm font-medium" htmlFor="file">
          CSV file
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="block w-full text-sm file:mr-4 file:rounded-md file:border-0 file:bg-stone-900 file:px-3 file:py-2 file:text-sm file:text-white"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Uploading…" : "Upload"}
        </button>
      </form>

      {hasResult ? (
        <section className="space-y-4" aria-live="polite">
          {state.error ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {state.error}
            </p>
          ) : null}
          <p className="text-sm">
            {state.acceptedCount} accepted · {state.rejectedCount} rejected
            {state.skippedEmpty > 0
              ? ` · ${state.skippedEmpty} empty ${state.skippedEmpty === 1 ? "row" : "rows"} skipped`
              : ""}
          </p>
          {state.accepted.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-base font-semibold">Accepted preview</h2>
              <FeedbackTable rows={state.accepted} />
            </div>
          ) : null}
          {state.rejected.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-base font-semibold">Rejected rows</h2>
              <ul className="space-y-1 text-sm">
                {state.rejected.map((row) => (
                  <li key={`${row.row}-${row.id}-${row.reason}`}>
                    Row {row.row}
                    {row.id ? ` (${row.id})` : ""}: {row.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
