import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { JobView } from "@/lib/job-progress";
import { getServiceClient } from "@/lib/supabase-admin";

const JOBS_DIR = path.join(process.cwd(), ".data", "jobs");
let jobsTableMissing = false;

function fileFor(id: string) {
  return path.join(JOBS_DIR, `${id.replace(/[^a-zA-Z0-9-]/g, "")}.json`);
}

async function writeFileJob(job: JobView) {
  await mkdir(JOBS_DIR, { recursive: true });
  const destination = fileFor(job.id);
  const temporary = `${destination}.tmp`;
  await writeFile(temporary, JSON.stringify(job));
  await rename(temporary, destination);
}

async function readFileJob(id: string) {
  try {
    const raw = await readFile(fileFor(id), "utf8");
    return JSON.parse(raw) as JobView;
  } catch {
    return null;
  }
}

export async function saveJob(job: JobView) {
  await writeFileJob(job);
  if (jobsTableMissing) return;
  const supabase = getServiceClient();
  if (!supabase) return;
  const written = await supabase.from("fb_jobs").upsert({
    id: job.id,
    status: job.status,
    step: job.step,
    processed: job.processed,
    total: job.total,
    snapshot: job,
  });
  if (
    written.error &&
    (written.error.message.includes("schema cache") || written.error.message.includes("does not exist"))
  ) {
    jobsTableMissing = true;
  }
}

export async function readJob(id: string) {
  const stored = await readFileJob(id);
  if (stored) return stored;
  if (jobsTableMissing) return null;
  const supabase = getServiceClient();
  if (!supabase) return null;
  const row = await supabase.from("fb_jobs").select("snapshot").eq("id", id).maybeSingle();
  if (row.error) {
    if (row.error.message.includes("schema cache") || row.error.message.includes("does not exist")) {
      jobsTableMissing = true;
    }
    return null;
  }
  return (row.data?.snapshot as JobView | undefined) ?? null;
}
