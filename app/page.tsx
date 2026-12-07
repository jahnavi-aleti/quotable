"use client";

import { useEffect, useRef, useState } from "react";
import { Instrument_Serif } from "next/font/google";
import { useRouter } from "next/navigation";
import { findingLine, estimateSeconds, themeLine, type JobView } from "@/lib/job-progress";
import { parseFeedbackCsv } from "@/lib/parse-feedback-csv";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"] });

const SAMPLE = `id,text,date,source,rating,user_type
1,"The export button is impossible to find",2026-11-02,app store,2,free
2,"Love it but sync keeps failing on Android",2026-11-03,support,3,pro
3,"Export to CSV took me 10 minutes to locate",2026-11-04,survey,2,pro
`;

const TIPS = [
  "Every issue links to its exact quotes.",
  "Positive feedback is kept separate from problems.",
  "What's trending compares this week with last week.",
  "A theme needs a few messages before it counts as rising.",
];

export default function Home() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rowCount, setRowCount] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    if (!job?.id || job.status === "done" || job.status === "error") return;
    const current = job;
    let stopped = false;

    async function poll() {
      const response = await fetch(`/api/jobs/${current.id}`, { cache: "no-store" });
      const raw = await response.text();
      if (stopped || !raw) return;
      let payload: { job?: JobView; error?: string } = {};
      try {
        payload = JSON.parse(raw) as { job?: JobView; error?: string };
      } catch {
        return;
      }
      if (!payload.job) return;
      setJob(payload.job);
      if (payload.job.status === "done") router.push("/board");
      if (payload.job.status === "error") {
        setError(payload.job.error || "Tagging failed.");
        setLoading(false);
      }
    }

    const timer = setInterval(() => void poll(), 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [job?.id, job?.status, router]);

  useEffect(() => {
    if (!job || job.quotes.length < 2) return;
    const timer = setInterval(() => setQuoteIndex((index) => index + 1), 4000);
    return () => clearInterval(timer);
  }, [job?.id, job?.quotes.length]);

  async function pickFile(next: File | undefined) {
    setError("");
    setFile(null);
    setRowCount(0);
    setJob(null);
    if (!next) return;
    if (!next.name.toLowerCase().endsWith(".csv")) {
      setError("Please choose a .csv file.");
      return;
    }
    const parsed = parseFeedbackCsv(await next.text());
    if (parsed.fileError) {
      setError(parsed.fileError);
      return;
    }
    if (parsed.accepted.length === 0) {
      setError(parsed.rejected[0]?.reason ?? "No rows were found.");
      return;
    }
    setRowCount(parsed.accepted.length);
    setFile(next);
  }

  async function upload() {
    if (!file) return;
    setLoading(true);
    setError("");
    setQuoteIndex(0);
    setJob({
      id: "",
      status: "reading",
      step: `Reading file, ${rowCount} of ${rowCount} rows`,
      processed: rowCount,
      total: rowCount,
      tagged: 0,
      negative: 0,
      neutral: 0,
      positive: 0,
      theme: null,
      themeCount: 0,
      quotes: [],
      estimateSeconds: estimateSeconds(rowCount),
      error: null,
      percent: 6,
    });
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body });
      const raw = await response.text();
      let payload: { error?: string; job?: JobView } = {};
      if (raw) {
        try {
          payload = JSON.parse(raw) as { error?: string; job?: JobView };
        } catch {
          payload = {};
        }
      }
      if (!response.ok || !payload.job) throw new Error(payload.error || "Upload failed");
      setJob(payload.job);
      if (payload.job.status === "done") router.push("/board");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed");
      setLoading(false);
      setJob(null);
    }
  }

  function downloadSample() {
    const url = URL.createObjectURL(new Blob([SAMPLE], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "quotable-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen text-stone-950">
      <div className="mx-auto flex min-h-screen max-w-[1840px] flex-col px-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-stone-950/15 py-5">
          <a href="/" className="flex items-baseline gap-2" aria-label="Quotable home">
            <span aria-hidden="true" className={`${display.className} text-5xl leading-none`}>
              “
            </span>
            <span className={`${display.className} text-5xl tracking-tight`}>Quotable</span>
          </a>
          <span className="font-mono text-sm uppercase tracking-[0.2em] text-stone-950/45">
            Voice of the customer
          </span>
        </header>

        <section className="grid flex-1 items-center gap-14 py-16 md:grid-cols-[1.05fr_.95fr] md:gap-12 lg:gap-20 lg:py-20">
          <div>
            <h1
              className={`${display.className} text-[clamp(4.5rem,7.5vw,8rem)] leading-[0.92] tracking-[-0.03em]`}
            >
              Your users
              <br />
              already told you
              <br />
              <em>what to fix.</em>
            </h1>
            <p className="mt-8 max-w-lg text-xl leading-relaxed text-stone-950/70">
              Turn messy feedback into a ranked list of issues, with the real quotes behind every one.
            </p>
          </div>

          <section aria-label="Upload your feedback">
            <p className="font-mono text-sm uppercase tracking-[0.2em] text-stone-950/50">Upload</p>

            {loading && job ? (
              <WaitScreen job={job} quoteIndex={quoteIndex} />
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    pickFile(event.dataTransfer.files[0]);
                  }}
                  className={`mt-5 w-full border border-dashed px-6 py-10 text-left transition-colors sm:px-8 ${
                    dragging
                      ? "border-stone-950 bg-white/70"
                      : "border-stone-950/30 bg-white/30 hover:border-stone-950 hover:bg-white/50"
                  }`}
                >
                  <span className="flex items-start gap-4">
                    {file ? <FileCheckIcon /> : <UploadIcon />}
                    <span className="min-w-0">
                      <span className="block break-words text-lg font-semibold">
                        {file ? file.name : "Drop your CSV here"}
                      </span>
                      <span className="mt-1.5 block text-base leading-relaxed text-stone-950/60">
                        {file
                          ? `${(file.size / 1024).toFixed(1)} KB · Click to choose another`
                          : "or click to browse"}
                      </span>
                    </span>
                  </span>
                </button>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(event) => pickFile(event.target.files?.[0])}
                />

                {error ? <p className="mt-3 text-base text-red-800">{error}</p> : null}

                <button
                  type="button"
                  onClick={upload}
                  disabled={!file || loading}
                  className="mt-5 flex w-full items-center justify-between bg-stone-950 px-6 py-5 text-lg font-medium text-white transition-colors hover:bg-stone-950/90 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {error ? "Try again" : "Analyze feedback"}
                  <ArrowIcon />
                </button>

                {file && rowCount > 0 ? (
                  <p className="mt-4 text-base text-stone-950/70">
                    About {estimateSeconds(rowCount)} seconds for {rowCount}{" "}
                    {rowCount === 1 ? "message" : "messages"}.
                  </p>
                ) : null}

                <p className="mt-4 text-base leading-relaxed text-stone-950/55">
                  Needs <code className="font-mono text-stone-950/75">id, text, date, source</code>
                  <span className="mx-2 text-stone-950/30">·</span>
                  <button
                    type="button"
                    onClick={downloadSample}
                    className="underline decoration-stone-950/25 underline-offset-4 hover:decoration-stone-950"
                  >
                    sample file
                  </button>
                </p>
              </>
            )}
          </section>
        </section>

        <footer className="border-t border-stone-950/15 py-4 text-right font-mono text-[9px] uppercase tracking-[0.16em] text-stone-950/40">
          Less noise. More knowing.
        </footer>
      </div>
    </main>
  );
}

function WaitScreen({ job, quoteIndex }: { job: JobView; quoteIndex: number }) {
  const quote = job.quotes.length > 0 ? job.quotes[quoteIndex % job.quotes.length] : null;
  const finding = findingLine(job.tagged, job.negative, job.positive);
  const theme = themeLine(job.theme, job.themeCount);

  return (
    <div className="mt-5 border border-stone-950/20 bg-white/30 px-6 py-8 sm:px-8">
      <p className="text-lg text-stone-950/70">
        About {job.estimateSeconds} seconds for {job.total} {job.total === 1 ? "message" : "messages"}.
      </p>
      <p className="mt-4 text-lg font-semibold">{job.step}</p>
      <div
        className="mt-3 h-2 bg-stone-950/10"
        role="progressbar"
        aria-valuenow={job.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={job.step}
      >
        <div className="h-full bg-stone-950 transition-[width] duration-500" style={{ width: `${job.percent}%` }} />
      </div>

      {finding ? <p className="mt-6 text-lg">{finding}</p> : null}
      {theme ? <p className="mt-2 text-lg text-stone-950/80">{theme}</p> : null}

      {quote ? (
        <blockquote className="mt-6 border-t border-stone-950/15 pt-6">
          <p className={`${display.className} text-3xl leading-snug`}>“{quote.quote}”</p>
          <p className="mt-3 font-mono text-sm uppercase tracking-[0.16em] text-stone-950/45">{quote.source}</p>
        </blockquote>
      ) : null}

      <ul className="mt-6 space-y-2 text-base leading-relaxed text-stone-950/60">
        {TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 size-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M12 16V4m0 0 4 4M12 4 8 8" />
      <path d="M4 16.5V19a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.5" />
    </svg>
  );
}

function FileCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 size-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 15l2 2 4-4" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}
