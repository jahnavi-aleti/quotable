import "server-only";
import type { FeedbackDraft } from "@/lib/parse-feedback-csv";
import { partitionFeedback } from "@/lib/merge-feedback";
import { getServiceClient } from "@/lib/supabase-admin";
import type { RowRejection, StoredFeedback } from "@/lib/types";

export const FEEDBACK_TABLE = "fb_feedback";

type FeedbackDbRow = {
  id: string;
  text: string;
  date: string;
  rating: number | null;
  source: string;
  user_type: string | null;
};

function toStored(row: FeedbackDbRow): StoredFeedback {
  return {
    id: row.id,
    text: row.text,
    date: row.date,
    rating: row.rating,
    source: row.source,
    userType: row.user_type,
  };
}

function toDb(row: FeedbackDraft) {
  return {
    id: row.id,
    text: row.text,
    date: row.date,
    rating: row.rating,
    source: row.source,
    user_type: row.userType,
  };
}

export async function insertFeedback(rows: FeedbackDraft[]): Promise<
  | { ok: true; saved: StoredFeedback[]; rejected: RowRejection[] }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) {
    return {
      ok: false,
      error:
        "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to feedback-board/.env.local.",
    };
  }

  if (rows.length === 0) {
    return { ok: true, saved: [], rejected: [] };
  }

  const ids = rows.map((row) => row.id);
  let existing: { id: string }[] | null = null;
  try {
    const read = await supabase.from(FEEDBACK_TABLE).select("id").in("id", ids);
    if (read.error) {
      return { ok: false, error: `Could not check existing ids: ${read.error.message}` };
    }
    existing = (read.data ?? []) as { id: string }[];
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { ok: false, error: `Could not check existing ids: ${message}` };
  }

  const existingIds = new Set(
    ((existing ?? []) as { id: string }[]).map((row) => row.id),
  );
  const rejected: RowRejection[] = [];
  const fresh = rows.filter((row) => {
    if (!existingIds.has(row.id)) return true;
    rejected.push({
      row: row.row,
      id: row.id,
      reason: "This id is already stored.",
    });
    return false;
  });

  const saved: StoredFeedback[] = [];

  try {
    for (let index = 0; index < fresh.length; index += 200) {
      const chunk = fresh.slice(index, index + 200);
      const { data, error } = await supabase
        .from(FEEDBACK_TABLE)
        .insert(chunk.map(toDb))
        .select("id,text,date,rating,source,user_type");

      if (!error) {
        saved.push(...((data ?? []) as FeedbackDbRow[]).map(toStored));
        continue;
      }

      for (const row of chunk) {
        const { data: one, error: rowError } = await supabase
          .from(FEEDBACK_TABLE)
          .insert(toDb(row))
          .select("id,text,date,rating,source,user_type")
          .single();

        if (rowError) {
          rejected.push({
            row: row.row,
            id: row.id,
            reason: rowError.message,
          });
          continue;
        }

        saved.push(toStored(one as FeedbackDbRow));
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { ok: false, error: `Could not store feedback: ${message}` };
  }

  return { ok: true, saved, rejected };
}

async function deleteFeedbackIds(
  supabase: NonNullable<ReturnType<typeof getServiceClient>>,
  ids: string[],
) {
  for (let index = 0; index < ids.length; index += 100) {
    const chunk = ids.slice(index, index + 100);
    const removed = await supabase.from(FEEDBACK_TABLE).delete().in("id", chunk);
    if (removed.error) return removed.error.message;
  }
  return null;
}

export async function replaceFeedback(rows: FeedbackDraft[]): Promise<
  | { ok: true; saved: StoredFeedback[]; rejected: RowRejection[]; unchanged: number }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) {
    return {
      ok: false,
      error:
        "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to feedback-board/.env.local.",
    };
  }

  const existing = await supabase
    .from(FEEDBACK_TABLE)
    .select("id,text,date,rating,source,user_type")
    .limit(1000);
  if (existing.error) return { ok: false, error: existing.error.message };

  const stored = (existing.data ?? []) as FeedbackDbRow[];
  const parts = partitionFeedback(stored, rows);
  const dropError = await deleteFeedbackIds(supabase, [...parts.remove, ...parts.replace]);
  if (dropError) return { ok: false, error: `Could not replace changed rows: ${dropError}` };

  const byId = new Map(rows.map((row) => [row.id, row]));
  const toInsert = [...parts.insert, ...parts.replace].flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
  const inserted = await insertFeedback(toInsert);
  if (!inserted.ok) return inserted;

  const kept = new Set(parts.keep);
  const unchanged = stored.filter((row) => kept.has(row.id)).map(toStored);
  return {
    ok: true,
    saved: [...unchanged, ...inserted.saved],
    rejected: inserted.rejected,
    unchanged: unchanged.length,
  };
}
