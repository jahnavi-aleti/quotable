import { getThemeDetail, writeStoryFile } from "@/lib/theme-detail-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ theme: string }> },
) {
  const { theme: encoded } = await context.params;
  const detail = await getThemeDetail(decodeURIComponent(encoded));
  if (!detail) {
    return new Response("Issue not found.", { status: 404 });
  }

  try {
    const { markdown, filename } = await writeStoryFile(detail);
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Story request failed.";
    return new Response(message, { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
