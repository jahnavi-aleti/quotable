# Quotable

Turn messy user feedback into ranked issues, backed by real quotes.

Drop in a CSV of reviews. Quotable groups them by what people mention, ranks those themes by how many messages mention them, and opens the original quotes behind each one.

## What you can do

- Upload a CSV on the homepage. The page shows how long tagging should take, then a progress bar: reading the file, tagging messages, checking quotes, and ranking themes. It also shows a live count, the theme that is showing up most, and one verified quote at a time.
- When the job finishes, the board opens. If tagging fails, the page keeps the error and the same file can be tried again.
- The board defaults to the newest seven days of stored reviews. Switch the date filter to the previous week or to every stored message.
- **What’s trending** has three lists: rising problems, rising strengths, and falling strengths. Each row shows this period, the period before it, the change, the sentiment of the messages, and a sparkline.
- On a single week, the change is this week against the seven days before it. A rising theme needs at least 3 messages this week. A falling strength needs at least 3 from the week before. On the full file, when the dates span more than two weeks, the later half of the file is compared with the earlier half.
- Issues are ranked by message count. Severity is High, Med, or Low. A theme with fewer than 3 messages is marked Low evidence.
- The users column matches the message count. Each review is one person, and the file has no account id, so there is no separate user total.
- The quote count opens that issue. The page shows the pattern, then the numbered quotes with source and date.
- **Generate story file** writes a markdown story for that issue: a finding, an “As a … I want … so that …” story, acceptance criteria, and a confidence line. Criteria cite real message numbers from that issue.

A review is counted only when its quote appears in the original text. Sentiment is stored on each message, so one theme can contain both praise and complaints. Praise that names a feature is its own theme. A review that does not say what broke stays under Unclear. Generic praise with no subject is counted in the Positive total and is not listed as its own theme.

Uploading a new file replaces the stored set. A row whose id and text are unchanged keeps its tags, so uploading the same file again does not retag those messages.

## CSV

Required columns: `id`, `text`, `date`, `source`. Optional: `rating` (1–5), `user_type`.

Dates are `YYYY-MM-DD`. A sample file is at `public/sample-feedback.csv`. Larger sets are in `data/`:

- `paypal-us-reviews.csv`
- `venmo-us-reviews.csv`
- `revolut-us-reviews.csv`
- `cash-app-us-reviews.csv`
- `cash-app-mixed-reviews.csv`
- `app_store_reviews_quotable.csv`

A file that uses semicolons, or dates like `7.07.2023`, has to be converted to this shape before upload.

## Setup

```bash
npm install
```

Create `.env.local` (this file stays uncommitted):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NVIDIA_API_KEY=
```

Run `supabase/schema.sql` in the Supabase SQL editor. It creates `fb_feedback`, `fb_themes`, `fb_tags`, `fb_stories`, and `fb_jobs`. `fb_jobs` stores upload progress. If that table is missing, progress is still saved locally so the page can poll it.

`NVIDIA_API_KEY` is a free key from [build.nvidia.com](https://build.nvidia.com/settings). Tagging uses a smaller model. Story files use a larger one. Quotes are checked in code against the stored review.

```bash
npm run dev
```

Open [http://127.0.0.1:3210](http://127.0.0.1:3210).

```bash
npm test
```
