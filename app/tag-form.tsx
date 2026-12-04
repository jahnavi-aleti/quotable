"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { runTagging } from "@/app/tag-actions";
import type { TagRunResult } from "@/lib/tag-result";

const initial: TagRunResult = {
  error: null,
  tagged: 0,
  verified: 0,
  unverified: 0,
  rejected: [],
  promptTokens: 0,
  completionTokens: 0,
  estimatedUsd: 0,
  remaining: 0,
};

export function TagForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(runTagging, initial);
  const ran =
    state.error !== null ||
    state.tagged > 0 ||
    state.rejected.length > 0 ||
    state.promptTokens > 0;

  useEffect(() => {
    if (state.tagged > 0) router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Tagging…" : "Tag stored reviews"}
      </button>
      {ran ? (
        <div className="space-y-2 text-sm" aria-live="polite">
          {state.error ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">
              {state.error}
            </p>
          ) : (
            <p>
              {state.verified} verified · {state.unverified} quote failed ·{" "}
              {state.rejected.length} rejected
              {state.remaining > 0 ? ` · ${state.remaining} still waiting` : ""}
            </p>
          )}
          {state.promptTokens + state.completionTokens > 0 ? (
            <p className="text-stone-600">
              Tokens {state.promptTokens + state.completionTokens}. NVIDIA free
              tier, so this run costs $0.
            </p>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
