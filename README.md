# Quotable

Turn messy user feedback into ranked issues, backed by real quotes.

Drop in a CSV of reviews. Quotable groups them by what is broken, ranks those issues by how many messages mention them, and opens the original quotes behind each one.

## What you can do

- Upload a CSV on the homepage. **Analyze feedback** stores the rows and opens the board.
- The board defaults to the newest seven days of stored reviews. Switch the date filter to the previous week or to every stored message.
- Issues are ranked by message count. Severity is High, Med, or Low. Trend compares this window with the week before it: new, rising, falling, or flat.
- The users column matches the message count. Each review is one person, and the file has no account id, so there is no separate user total.
- The quote count opens that issue. The page shows the pattern, then the numbered quotes with source and date.
- **Generate story file** writes a markdown story for that issue: a finding, an “As a … I want … so that …” story, acceptance criteria, and a confidence line. Criteria cite real message numbers from that issue.

A review is counted only when its quote appears in the original text. Praise is listed under What’s working. A review that does not say what broke stays under Unclear.

## CSV

Required columns: `id`, `text`, `date`, `source`. Optional: `rating` (1–5), `user_type`.

Dates are `YYYY-MM-DD`. A sample file is at `public/sample-feedback.csv`. The PayPal US App Store set used for this board is `data/paypal-us-reviews.csv`.

Uploading a file whose ids are already stored opens the board without duplicating those rows.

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

Run `supabase/schema.sql` in the Supabase SQL editor. It creates `fb_feedback`, `fb_themes`, `fb_tags`, and `fb_stories`.

`NVIDIA_API_KEY` is a free key from [build.nvidia.com](https://build.nvidia.com/settings). The server uses it to tag reviews and draft story files. Quotes are checked in code against the stored review.

```bash
npm run dev
```

Open [http://127.0.0.1:3210](http://127.0.0.1:3210).

```bash
npm test
```
