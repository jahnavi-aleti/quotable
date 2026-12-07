import { after } from "next/server";
import { replaceFeedback } from "@/lib/feedback-store";
import { blankJob, estimateSeconds } from "@/lib/job-progress";
import { saveJob } from "@/lib/job-store";
import { parseFeedbackCsv } from "@/lib/parse-feedback-csv";
import { describeJob, runTagJob } from "@/lib/tag-job";
import { getServiceClient } from "@/lib/supabase-admin";

const MAX_BYTES = 5_000_000;

export const maxDuration = 300;

async function alreadyTaggedCount() {
  const supabase = getServiceClient();
  if (!supabase) return 0;
  const [feedback, verified] = await Promise.all([
    supabase.from("fb_feedback").select("id").limit(1000),
    supabase.from("fb_tags").select("feedback_id").eq("quote_verified", true).limit(1000),
  ]);
  if (feedback.error || verified.error) return 0;
  const ids = new Set(((feedback.data ?? []) as { id: string }[]).map((row) => row.id));
  const done = new Set(
    ((verified.data ?? []) as { feedback_id: string }[])
      .map((row) => row.feedback_id)
      .filter((id) => ids.has(id)),
  );
  return done.size;
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Choose a CSV file." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "Choose a CSV file." }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return Response.json({ error: "Upload a .csv file." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "CSV is larger than 5 MB." }, { status: 400 });
  }

  let text = "";
  try {
    text = await file.text();
  } catch {
    return Response.json({ error: "Could not read that file." }, { status: 400 });
  }

  const parsed = parseFeedbackCsv(text);
  if (parsed.fileError) {
    return Response.json({ error: parsed.fileError }, { status: 400 });
  }

  const inserted = await replaceFeedback(parsed.accepted);
  if (!inserted.ok) {
    return Response.json({ error: inserted.error }, { status: 500 });
  }
  if (inserted.saved.length === 0) {
    const reason = parsed.rejected[0]?.reason ?? "No rows were stored.";
    return Response.json({ error: reason }, { status: 400 });
  }

  const tagged = await alreadyTaggedCount();
  let job = blankJob(crypto.randomUUID(), inserted.saved.length, tagged);
  job.estimateSeconds = estimateSeconds(inserted.saved.length, tagged);
  try {
    job = await describeJob(job);
  } catch {
    job = blankJob(job.id, inserted.saved.length, tagged);
  }
  await saveJob(job);

  const task = runTagJob(job.id);
  after(() => task);

  return Response.json({ job });
}
