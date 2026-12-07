import "server-only";
import { repairStoredTags, splitStoredPraise, tagOutstanding } from "@/lib/tag-feedback";
import {
  barPercent,
  leadingTheme,
  stepText,
  type JobStatus,
  type JobView,
} from "@/lib/job-progress";
import { readJob, saveJob } from "@/lib/job-store";
import { getServiceClient } from "@/lib/supabase-admin";

async function withFindings(job: JobView, status: JobStatus): Promise<JobView> {
  const supabase = getServiceClient();
  const next: JobView = {
    ...job,
    status,
    step: stepText(status, job.processed, job.total),
    percent: barPercent(status, job.processed, job.total),
  };
  if (!supabase) return next;

  const [tagged, feedback] = await Promise.all([
    supabase
      .from("fb_tags")
      .select("feedback_id,theme,sentiment,quote")
      .eq("quote_verified", true)
      .limit(1000),
    supabase.from("fb_feedback").select("id,source").limit(1000),
  ]);
  if (tagged.error || feedback.error) return next;

  const sources = new Map(
    ((feedback.data ?? []) as { id: string; source: string }[]).map((row) => [row.id, row.source]),
  );
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  const sentiment = { negative: 0, neutral: 0, positive: 0 };
  const quotes: JobView["quotes"] = [];

  for (const row of (tagged.data ?? []) as {
    feedback_id: string;
    theme: string;
    sentiment: string;
    quote: string;
  }[]) {
    counts.set(row.theme, (counts.get(row.theme) ?? 0) + 1);
    if (row.quote?.trim() && quotes.length < 8) {
      quotes.push({ quote: row.quote.trim(), source: sources.get(row.feedback_id) || "feedback" });
    }
    if (seen.has(row.feedback_id)) continue;
    seen.add(row.feedback_id);
    if (row.sentiment === "negative" || row.sentiment === "neutral" || row.sentiment === "positive") {
      sentiment[row.sentiment] += 1;
    }
  }

  const leader = leadingTheme([...counts.entries()].map(([theme, count]) => ({ theme, count })));
  const processed = status === "tagging" ? seen.size : job.total;
  return {
    ...next,
    processed,
    tagged: seen.size,
    negative: sentiment.negative,
    neutral: sentiment.neutral,
    positive: sentiment.positive,
    theme: leader?.theme ?? null,
    themeCount: leader?.count ?? 0,
    quotes,
    step: stepText(status, processed, job.total),
    percent: barPercent(status, processed, job.total),
  };
}

export async function describeJob(job: JobView, status: JobStatus = job.status) {
  return withFindings(job, status);
}

export async function runTagJob(id: string) {
  const existing = await readJob(id);
  if (!existing || existing.status === "done") return;

  try {
    const result = await tagOutstanding(async () => {
      const current = await readJob(id);
      if (!current) return;
      await saveJob(await withFindings(current, "tagging"));
    });

    const tagged = await withFindings(existing, "tagging");
    if (result.error && tagged.tagged === 0) {
      await saveJob({
        ...tagged,
        status: "error",
        step: stepText("error", tagged.processed, tagged.total),
        error: result.error,
        percent: barPercent("error", tagged.processed, tagged.total),
      });
      return;
    }

    let job = await withFindings({ ...tagged, estimateSeconds: existing.estimateSeconds }, "checking");
    await saveJob(job);
    try {
      await splitStoredPraise();
      await repairStoredTags();
    } catch {
      // Tags are already stored. Ranking can still open the board.
    }
    job = await withFindings(job, "checking");

    job = {
      ...job,
      status: "ranking",
      step: stepText("ranking", job.total, job.total),
      processed: job.total,
      percent: barPercent("ranking", job.total, job.total),
    };
    await saveJob(job);

    await saveJob({
      ...job,
      status: "done",
      step: "Done",
      processed: job.total,
      percent: 100,
      error: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tagging failed.";
    const current = (await readJob(id)) ?? existing;
    await saveJob({
      ...current,
      status: "error",
      step: stepText("error", current.processed, current.total),
      error: message,
    });
  }
}
