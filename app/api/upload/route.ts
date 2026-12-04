import { insertFeedback } from "@/lib/feedback-store";
import { parseFeedbackCsv } from "@/lib/parse-feedback-csv";

const MAX_BYTES = 5_000_000;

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

  const inserted = await insertFeedback(parsed.accepted);
  if (!inserted.ok) {
    return Response.json({ error: inserted.error }, { status: 500 });
  }
  if (inserted.saved.length === 0) {
    const alreadyStored =
      inserted.rejected.length > 0 &&
      inserted.rejected.every((row) => row.reason === "This id is already stored.");
    if (alreadyStored) {
      return Response.json({ accepted: 0, alreadyStored: true });
    }
    const reason = parsed.rejected[0]?.reason ?? "No new rows were stored.";
    return Response.json({ error: reason }, { status: 400 });
  }

  return Response.json({ accepted: inserted.saved.length });
}
