"use server";

import { insertFeedback } from "@/lib/feedback-store";
import { parseFeedbackCsv } from "@/lib/parse-feedback-csv";
import { emptyUploadState, type UploadState } from "@/lib/types";

const MAX_BYTES = 5_000_000;

export async function uploadFeedbackCsv(
  _prev: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ...emptyUploadState, error: "Choose a CSV file." };
  }

  if (!file.name.toLowerCase().endsWith(".csv")) {
    return { ...emptyUploadState, error: "Upload a .csv file." };
  }

  if (file.size > MAX_BYTES) {
    return { ...emptyUploadState, error: "CSV is larger than 5 MB." };
  }

  let text = "";
  try {
    text = await file.text();
  } catch {
    return { ...emptyUploadState, error: "Could not read that file." };
  }

  const parsed = parseFeedbackCsv(text);
  if (parsed.fileError) {
    return { ...emptyUploadState, error: parsed.fileError };
  }

  const inserted = await insertFeedback(parsed.accepted);
  if (!inserted.ok) {
    return {
      ...emptyUploadState,
      error: inserted.error,
      rejectedCount: parsed.rejected.length,
      skippedEmpty: parsed.skippedEmpty,
      rejected: parsed.rejected,
    };
  }

  const rejected = [...parsed.rejected, ...inserted.rejected];
  return {
    error: null,
    acceptedCount: inserted.saved.length,
    rejectedCount: rejected.length,
    skippedEmpty: parsed.skippedEmpty,
    accepted: inserted.saved,
    rejected,
  };
}
