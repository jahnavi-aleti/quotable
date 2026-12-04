// Pull public App Store reviews into the FeedbackBoard CSV.
// Usage: node scripts/app-store-reviews-to-csv.mjs 283646709 paypal-us-reviews.csv

const appId = process.argv[2];
const outName = process.argv[3] ?? "reviews.csv";

if (!appId || !/^\d+$/.test(appId)) {
  console.error("Usage: node scripts/app-store-reviews-to-csv.mjs <app id> [file.csv]");
  process.exit(1);
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

const rows = [["id", "text", "date", "rating", "source", "user_type"]];
const seen = new Set();

for (let page = 1; page <= 2; page += 1) {
  const url = `https://itunes.apple.com/us/rss/customerreviews/page=${page}/id=${appId}/sortBy=mostRecent/json`;
  const response = await fetch(url);
  if (!response.ok) {
    console.error(`Page ${page} failed: ${response.status}`);
    break;
  }
  const feed = await response.json();
  const entries = feed.feed?.entry ?? [];
  for (const entry of entries) {
    if (!entry["im:rating"]?.label) continue;
    const id = String(entry.id?.label ?? "").trim();
    const title = String(entry.title?.label ?? "").trim();
    const body = String(entry.content?.label ?? "").trim();
    const text = title && body && title !== body ? `${title}. ${body}` : body || title;
    const date = String(entry.updated?.label ?? "").slice(0, 10);
    const rating = String(entry["im:rating"].label ?? "").trim();
    if (!id || !text || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[1-5]$/.test(rating)) {
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push([id, text, date, rating, "app store", ""]);
  }
}

const csv = `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
const { writeFile } = await import("node:fs/promises");
const path = new URL(`../data/${outName}`, import.meta.url);
await writeFile(path, csv);
console.log(`Wrote ${rows.length - 1} reviews to data/${outName}`);
