"use server";

import { tagStoredFeedback } from "@/lib/tag-feedback";
import type { TagRunResult } from "@/lib/tag-result";

export async function runTagging(): Promise<TagRunResult> {
  return tagStoredFeedback();
}
