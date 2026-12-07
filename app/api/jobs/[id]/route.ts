import { readJob } from "@/lib/job-store";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await readJob(id);
  if (!job) return Response.json({ error: "That job was not found." }, { status: 404 });
  return Response.json({ job });
}
