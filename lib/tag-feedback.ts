import "server-only";
import { getServiceClient } from "@/lib/supabase-admin";
import {
  parseTagPayload,
  type TagDraft,
  type TagRejection,
  type TagRunResult,
} from "@/lib/tag-result";
import { selectBoard } from "@/lib/board";
import type { BoardFilters } from "@/lib/board";
import { groupThemes, trendFor, type ThemeGroup } from "@/lib/group-themes";
import { normalizeTag } from "@/lib/tag-normalize";
import { praiseTheme, tagPrompt } from "@/lib/tag-prompt";
import { buildTrends, type TrendRow } from "@/lib/trending";
import { STORY_MODEL, TAG_MODEL } from "@/lib/models";

const TAGS_TABLE = "fb_tags";
const THEMES_TABLE = "fb_themes";
const BATCH_SIZE = 8;
const PARALLEL_BATCHES = 3;
const MAX_PER_RUN = 40;
let activeTagModel = TAG_MODEL;
const MISSING_KEY =
  "Add NVIDIA_API_KEY to feedback-board/.env.local. Get a free key at build.nvidia.com/settings, then restart the site.";

export type StoredTag = {
  id: string;
  theme: string;
  severity: string;
  sentiment: string;
  quote: string;
  quoteVerified: boolean;
};

type ReviewRow = { id: string; text: string };

const tagJsonSchema = {
  name: "review_tags",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["tags"],
    properties: {
      tags: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "theme", "severity", "sentiment", "quote"],
          properties: {
            id: { type: "string" },
            theme: { type: "string" },
            severity: { type: "string", enum: ["high", "medium", "low"] },
            sentiment: {
              type: "string",
              enum: ["negative", "neutral", "positive"],
            },
            quote: { type: "string" },
          },
        },
      },
    },
  },
} as const;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageText(content: unknown) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

function parseModelJson(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced?.[1] ?? trimmed).trim();
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1)) as unknown;
    }
    throw new Error("Model did not return JSON.");
  }
}

async function callModel(reviews: ReviewRow[]) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new Error(MISSING_KEY);

  let lastError = "Model request failed.";
  let useSchema = true;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(
        "https://integrate.api.nvidia.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            model: activeTagModel,
            temperature: 0,
            max_tokens: 2500,
            chat_template_kwargs: { enable_thinking: false },
            messages: [
              {
                role: "system",
                content:
                  "You tag customer reviews and reply only with the requested JSON.",
              },
              { role: "user", content: tagPrompt(reviews) },
            ],
            ...(useSchema
              ? {
                  response_format: {
                    type: "json_schema",
                    json_schema: tagJsonSchema,
                  },
                }
              : {}),
          }),
        },
      );
      let body: {
        error?: { message?: string };
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        choices?: { message?: { content?: unknown } }[];
      } = {};
      try {
        const raw = await response.text();
        body = raw ? (JSON.parse(raw) as typeof body) : {};
      } catch {
        lastError = "Model returned an empty response.";
        await sleep(attempt * 1000);
        continue;
      }
      if (!response.ok) {
        lastError = body.error?.message || `Model request failed (${response.status}).`;
        if (response.status === 401 || response.status === 403) break;
        if (
          activeTagModel !== STORY_MODEL &&
          (response.status === 404 || /not found|unknown model|does not exist/i.test(lastError))
        ) {
          activeTagModel = STORY_MODEL;
          continue;
        }
        if (response.status === 400 && useSchema) {
          useSchema = false;
          continue;
        }
        if (response.status === 429) {
          await sleep(attempt * 2000);
          continue;
        }
      } else {
        const content = messageText(body.choices?.[0]?.message?.content);
        if (!content) {
          lastError = "Model returned an empty response.";
        } else {
          return {
            payload: parseModelJson(content),
            promptTokens: body.usage?.prompt_tokens ?? 0,
            completionTokens: body.usage?.completion_tokens ?? 0,
          };
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Model request failed.";
    }
    await sleep(attempt * 1000);
  }
  throw new Error(lastError);
}

async function saveTags(tags: TagDraft[]) {
  const supabase = getServiceClient();
  if (!supabase) {
    return "Supabase is not configured.";
  }
  if (tags.length === 0) return null;

  const themes = [...new Set(tags.map((tag) => tag.theme))].map((name) => ({
    name,
  }));
  const themeWrite = await supabase.from(THEMES_TABLE).upsert(themes, {
    onConflict: "name",
    ignoreDuplicates: true,
  });
  if (themeWrite.error) {
    return `Could not save themes: ${themeWrite.error.message}`;
  }

  const ids = [...new Set(tags.map((tag) => tag.id))];
  const removed = await supabase.from(TAGS_TABLE).delete().in("feedback_id", ids);
  if (removed.error) {
    return `Could not replace old tags: ${removed.error.message}`;
  }

  const inserted = await supabase.from(TAGS_TABLE).insert(
    tags.map((tag) => ({
      feedback_id: tag.id,
      theme: tag.theme,
      severity: tag.severity,
      sentiment: tag.sentiment,
      quote: tag.quote,
      quote_verified: tag.quoteVerified,
    })),
  );
  if (inserted.error) {
    return `Could not save tags: ${inserted.error.message}. If this says permission denied, run: grant all on table public.fb_tags to service_role; grant all on table public.fb_themes to service_role;`;
  }
  return null;
}

export async function listThemeGroups(filters: BoardFilters): Promise<
  | {
      ok: true;
      issues: ThemeGroup[];
      working: ThemeGroup[];
      trends: {
        problems: TrendRow[];
        strengths: TrendRow[];
        fallingStrengths: TrendRow[];
        currentLabel: string;
        previousLabel: string;
      };
      sentiment: { negative: number; neutral: number; positive: number };
      messageCount: number;
      range: { start: string; end: string };
      isThisWeek: boolean;
      earliest: string;
      newest: string;
      sources: string[];
      userTypes: string[];
      unsetUserType: boolean;
    }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const [tagged, feedback] = await Promise.all([
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id,theme,severity,sentiment,quote")
      .eq("quote_verified", true)
      .limit(1000),
    supabase.from("fb_feedback").select("id,date,source,user_type").limit(1000),
  ]);
  if (tagged.error) return { ok: false, error: tagged.error.message };
  if (feedback.error) return { ok: false, error: feedback.error.message };

  const messages = ((feedback.data ?? []) as {
    id: string;
    date: string;
    source: string;
    user_type: string | null;
  }[]).map((row) => ({
    id: row.id,
    date: row.date,
    source: row.source,
    userType: row.user_type,
  }));
  const tags = ((tagged.data ?? []) as {
    feedback_id: string;
    theme: string;
    severity: string;
    sentiment: string;
    quote: string;
  }[]).map((row) => ({
    id: row.feedback_id,
    theme: row.theme,
    severity: row.severity,
    sentiment: row.sentiment,
    quote: row.quote,
  }));
  const selected = selectBoard(messages, tags, filters);
  const grouped = groupThemes(selected.rows, selected.previousCounts);
  if (selected.currentTrendCounts) {
    for (const group of [...grouped.issues, ...grouped.working]) {
      group.trend = trendFor(
        selected.currentTrendCounts.get(group.theme) ?? 0,
        selected.previousCounts.get(group.theme) ?? 0,
      );
    }
  }
  const seenTrend = new Set<string>();
  const trendRows = tags.flatMap((tag) => {
    const message = messages.find((item) => item.id === tag.id);
    if (!message?.date) return [];
    if (filters.source && message.source !== filters.source) return [];
    if (filters.userType === "unset" && message.userType) return [];
    if (filters.userType && filters.userType !== "unset" && message.userType !== filters.userType) {
      return [];
    }
    const key = `${tag.id}\n${tag.theme}`;
    if (seenTrend.has(key)) return [];
    seenTrend.add(key);
    return [{ theme: tag.theme, sentiment: tag.sentiment, date: message.date }];
  });
  const trends = buildTrends(
    trendRows,
    selected.windows.selected.end,
    selected.windows.compareHalves
      ? { current: selected.windows.trendCurrent, previous: selected.windows.trendPrevious }
      : undefined,
  );
  const hideCatchAll = (group: ThemeGroup) => group.theme !== "positive feedback";

  return {
    ok: true,
    issues: grouped.issues.filter(hideCatchAll),
    working: grouped.working.filter(hideCatchAll),
    trends,
    sentiment: selected.sentiment,
    messageCount: selected.messageCount,
    range: selected.windows.selected,
    isThisWeek: selected.windows.isThisWeek,
    earliest: messages.map((message) => message.date).filter(Boolean).sort()[0] ?? "",
    newest: messages.map((message) => message.date).filter(Boolean).sort().at(-1) ?? "",
    sources: [...new Set(messages.map((message) => message.source).filter(Boolean))].sort(),
    userTypes: [...new Set(messages.flatMap((message) => (message.userType ? [message.userType] : [])))].sort(),
    unsetUserType: messages.some((message) => !message.userType),
  };
}

export async function listStoredTags(): Promise<
  | { ok: true; rows: StoredTag[]; verified: number; unverified: number }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const [recent, verifiedCount, unverifiedCount] = await Promise.all([
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id,theme,severity,sentiment,quote,quote_verified")
      .order("feedback_id", { ascending: true })
      .limit(50),
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id", { count: "exact", head: true })
      .eq("quote_verified", true),
    supabase
      .from(TAGS_TABLE)
      .select("feedback_id", { count: "exact", head: true })
      .eq("quote_verified", false),
  ]);

  if (recent.error) return { ok: false, error: recent.error.message };
  if (verifiedCount.error) return { ok: false, error: verifiedCount.error.message };
  if (unverifiedCount.error) {
    return { ok: false, error: unverifiedCount.error.message };
  }

  const rows = ((recent.data ?? []) as {
    feedback_id: string;
    theme: string;
    severity: string;
    sentiment: string;
    quote: string;
    quote_verified: boolean;
  }[]).map((row) => ({
    id: row.feedback_id,
    theme: row.theme,
    severity: row.severity,
    sentiment: row.sentiment,
    quote: row.quote,
    quoteVerified: row.quote_verified,
  }));

  return {
    ok: true,
    rows,
    verified: verifiedCount.count ?? 0,
    unverified: unverifiedCount.count ?? 0,
  };
}

async function pendingReviews(): Promise<
  | { ok: true; rows: ReviewRow[] }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const [feedback, verified] = await Promise.all([
    supabase.from("fb_feedback").select("id,text").limit(1000),
    supabase.from(TAGS_TABLE).select("feedback_id").eq("quote_verified", true).limit(1000),
  ]);
  if (feedback.error) return { ok: false, error: feedback.error.message };
  if (verified.error) return { ok: false, error: verified.error.message };

  const done = new Set(
    ((verified.data ?? []) as { feedback_id: string }[]).map((row) => row.feedback_id),
  );
  const pending = ((feedback.data ?? []) as ReviewRow[]).filter((row) => !done.has(row.id));
  return { ok: true, rows: pending };
}

async function reviewsNeedingTags(): Promise<
  | { ok: true; rows: ReviewRow[]; remainingAfterCap: number }
  | { ok: false; error: string }
> {
  const pending = await pendingReviews();
  if (!pending.ok) return pending;
  return {
    ok: true,
    rows: pending.rows.slice(0, MAX_PER_RUN),
    remainingAfterCap: Math.max(0, pending.rows.length - MAX_PER_RUN),
  };
}

async function tagOneBatch(batch: ReviewRow[]): Promise<{ error: string | null; tagged: number }> {
  const messages = new Map(batch.map((row) => [row.id, row.text]));
  try {
    const model = await callModel(batch);
    const parsed = parseTagPayload(model.payload, messages);
    for (const tag of parsed.tags) {
      const fixed = normalizeTag({
        theme: tag.theme,
        sentiment: tag.sentiment,
        text: messages.get(tag.id) ?? "",
      });
      tag.theme = fixed.theme;
      tag.sentiment = fixed.sentiment;
    }
    const writeError = await saveTags(parsed.tags);
    if (writeError) return { error: writeError, tagged: 0 };
    console.info(
      JSON.stringify({
        event: "tag_batch",
        model: activeTagModel,
        reviews: batch.length,
        promptTokens: model.promptTokens,
        completionTokens: model.completionTokens,
        estimatedUsd: 0,
      }),
    );
    return { error: null, tagged: parsed.tags.length };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Tagging failed.", tagged: 0 };
  }
}

export async function tagOutstanding(onWave?: () => Promise<void>): Promise<{ error: string | null; tagged: number }> {
  let tagged = 0;
  let lastError: string | null = null;
  const retryable = /429|rate|timeout|empty response|fetch failed|network|model request failed|model returned/i;

  for (let pass = 0; pass < 3; pass += 1) {
    const pending = await pendingReviews();
    if (!pending.ok) return { error: pending.error, tagged };
    if (pending.rows.length === 0) return { error: null, tagged };

    lastError = null;
    for (let index = 0; index < pending.rows.length; index += BATCH_SIZE * PARALLEL_BATCHES) {
      const wave = pending.rows.slice(index, index + BATCH_SIZE * PARALLEL_BATCHES);
      const batches: ReviewRow[][] = [];
      for (let start = 0; start < wave.length; start += BATCH_SIZE) {
        batches.push(wave.slice(start, start + BATCH_SIZE));
      }
      const results = await Promise.all(batches.map((batch) => tagOneBatch(batch)));
      for (const result of results) {
        tagged += result.tagged;
        if (result.error) lastError = result.error;
      }
      if (onWave) await onWave();
    }

    if (!lastError) return { error: null, tagged };
    if (!retryable.test(lastError)) return { error: lastError, tagged };
  }

  return { error: lastError, tagged };
}

async function tagReviews(
  pending: { rows: ReviewRow[]; remainingAfterCap: number },
): Promise<TagRunResult> {
  const empty: TagRunResult = {
    error: null,
    tagged: 0,
    verified: 0,
    unverified: 0,
    rejected: [],
    promptTokens: 0,
    completionTokens: 0,
    estimatedUsd: 0,
    remaining: pending.remainingAfterCap,
  };

  if (!process.env.NVIDIA_API_KEY) {
    return { ...empty, error: MISSING_KEY };
  }
  if (pending.rows.length === 0) return empty;

  const rejected: TagRejection[] = [];
  const saved: TagDraft[] = [];
  let promptTokens = 0;
  let completionTokens = 0;

  for (let index = 0; index < pending.rows.length; index += BATCH_SIZE) {
    const batch = pending.rows.slice(index, index + BATCH_SIZE);
    const messages = new Map(batch.map((row) => [row.id, row.text]));
    try {
      const model = await callModel(batch);
      promptTokens += model.promptTokens;
      completionTokens += model.completionTokens;
      const parsed = parseTagPayload(model.payload, messages);
      for (const tag of parsed.tags) {
        const fixed = normalizeTag({
          theme: tag.theme,
          sentiment: tag.sentiment,
          text: messages.get(tag.id) ?? "",
        });
        tag.theme = fixed.theme;
        tag.sentiment = fixed.sentiment;
      }
      rejected.push(...parsed.rejected);
      const writeError = await saveTags(parsed.tags);
      if (writeError) return { ...empty, error: writeError, rejected };
      saved.push(...parsed.tags);
      console.info(
        JSON.stringify({
          event: "tag_batch",
          model: activeTagModel,
          reviews: batch.length,
          promptTokens: model.promptTokens,
          completionTokens: model.completionTokens,
          estimatedUsd: 0,
        }),
      );
    } catch (error) {
      return {
        ...empty,
        error: error instanceof Error ? error.message : "Tagging failed.",
        tagged: saved.length,
        verified: saved.filter((tag) => tag.quoteVerified).length,
        unverified: saved.filter((tag) => !tag.quoteVerified).length,
        rejected,
        promptTokens,
        completionTokens,
        estimatedUsd: 0,
        remaining: pending.rows.length - index + pending.remainingAfterCap,
      };
    }
  }

  return {
    error: null,
    tagged: saved.length,
    verified: saved.filter((tag) => tag.quoteVerified).length,
    unverified: saved.filter((tag) => !tag.quoteVerified).length,
    rejected,
    promptTokens,
    completionTokens,
    estimatedUsd: 0,
    remaining: pending.remainingAfterCap,
  };
}

async function reviewsTaggedUnclear(): Promise<
  | { ok: true; rows: ReviewRow[] }
  | { ok: false; error: string }
> {
  const supabase = getServiceClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const tagged = await supabase
    .from(TAGS_TABLE)
    .select("feedback_id")
    .eq("theme", "unclear")
    .limit(1000);
  if (tagged.error) return { ok: false, error: tagged.error.message };

  const ids = [
    ...new Set(
      ((tagged.data ?? []) as { feedback_id: string }[]).map((row) => row.feedback_id),
    ),
  ];
  if (ids.length === 0) return { ok: true, rows: [] };

  const feedback = await supabase.from("fb_feedback").select("id,text").in("id", ids);
  if (feedback.error) return { ok: false, error: feedback.error.message };
  return { ok: true, rows: (feedback.data ?? []) as ReviewRow[] };
}

export async function retagUnclearFeedback(): Promise<TagRunResult> {
  const pending = await reviewsTaggedUnclear();
  if (!pending.ok) {
    return {
      error: pending.error,
      tagged: 0,
      verified: 0,
      unverified: 0,
      rejected: [],
      promptTokens: 0,
      completionTokens: 0,
      estimatedUsd: 0,
      remaining: 0,
    };
  }
  return tagReviews({ rows: pending.rows.slice(0, MAX_PER_RUN), remainingAfterCap: 0 });
}

export async function splitStoredPraise(): Promise<{ moved: number; left: number }> {
  const supabase = getServiceClient();
  if (!supabase) return { moved: 0, left: 0 };

  const tagged = await supabase
    .from(TAGS_TABLE)
    .select("feedback_id")
    .eq("theme", "positive feedback")
    .eq("quote_verified", true)
    .limit(1000);
  if (tagged.error || !tagged.data?.length) return { moved: 0, left: 0 };

  const ids = tagged.data.map((row) => row.feedback_id as string);
  const feedback = await supabase.from("fb_feedback").select("id,text").in("id", ids);
  if (feedback.error || !feedback.data) return { moved: 0, left: ids.length };

  const names = new Set<string>();
  let moved = 0;
  for (const row of feedback.data as { id: string; text: string }[]) {
    const named = praiseTheme(row.text);
    if (!named) continue;
    names.add(named);
    const updated = await supabase
      .from(TAGS_TABLE)
      .update({ theme: named, sentiment: "positive", severity: "low" })
      .eq("feedback_id", row.id)
      .eq("theme", "positive feedback");
    if (!updated.error) moved += 1;
  }

  if (names.size > 0) {
    await supabase.from(THEMES_TABLE).upsert(
      [...names].map((name) => ({ name })),
      { onConflict: "name", ignoreDuplicates: true },
    );
  }
  return { moved, left: ids.length - moved };
}

export async function retagAllFeedback(): Promise<TagRunResult> {
  const empty: TagRunResult = {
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
  const supabase = getServiceClient();
  if (!supabase) return { ...empty, error: "Supabase is not configured." };
  const feedback = await supabase.from("fb_feedback").select("id,text").limit(1000);
  if (feedback.error) return { ...empty, error: feedback.error.message };
  return tagReviews({
    rows: (feedback.data ?? []) as ReviewRow[],
    remainingAfterCap: 0,
  });
}

export async function repairStoredTags(): Promise<{ repaired: number }> {
  const supabase = getServiceClient();
  if (!supabase) return { repaired: 0 };

  const [tagged, feedback] = await Promise.all([
    supabase.from(TAGS_TABLE).select("feedback_id,theme,sentiment").limit(1000),
    supabase.from("fb_feedback").select("id,text").limit(1000),
  ]);
  if (tagged.error || feedback.error) return { repaired: 0 };

  const text = new Map(
    ((feedback.data ?? []) as { id: string; text: string }[]).map((row) => [row.id, row.text]),
  );
  let repaired = 0;
  const names = new Set<string>();

  for (const tag of (tagged.data ?? []) as { feedback_id: string; theme: string; sentiment: string }[]) {
    const fixed = normalizeTag({
      theme: tag.theme,
      sentiment: tag.sentiment,
      text: text.get(tag.feedback_id) ?? "",
    });
    if (fixed.theme === tag.theme && fixed.sentiment === tag.sentiment) continue;
    names.add(fixed.theme);

    if (fixed.theme === tag.theme) {
      const updated = await supabase
        .from(TAGS_TABLE)
        .update({ sentiment: fixed.sentiment })
        .eq("feedback_id", tag.feedback_id)
        .eq("theme", tag.theme);
      if (!updated.error) repaired += 1;
      continue;
    }

    const existing = await supabase
      .from(TAGS_TABLE)
      .select("feedback_id")
      .eq("feedback_id", tag.feedback_id)
      .eq("theme", fixed.theme)
      .maybeSingle();
    if (existing.data) {
      const removed = await supabase
        .from(TAGS_TABLE)
        .delete()
        .eq("feedback_id", tag.feedback_id)
        .eq("theme", tag.theme);
      if (!removed.error) repaired += 1;
      continue;
    }

    const updated = await supabase
      .from(TAGS_TABLE)
      .update({ theme: fixed.theme, sentiment: fixed.sentiment })
      .eq("feedback_id", tag.feedback_id)
      .eq("theme", tag.theme);
    if (!updated.error) repaired += 1;
  }

  if (names.size > 0) {
    await supabase.from(THEMES_TABLE).upsert(
      [...names].map((name) => ({ name })),
      { onConflict: "name", ignoreDuplicates: true },
    );
  }
  return { repaired };
}

export async function tagStoredFeedback(): Promise<TagRunResult> {
  const empty: TagRunResult = {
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

  const pending = await reviewsNeedingTags();
  if (!pending.ok) return { ...empty, error: pending.error };
  return tagReviews(pending);
}
