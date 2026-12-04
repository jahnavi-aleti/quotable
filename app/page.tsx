"use client";

import { useRef, useState } from "react";
import { Instrument_Serif } from "next/font/google";
import { useRouter } from "next/navigation";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"] });

const REQUIRED = ["id", "text", "date", "source"];
const SAMPLE = `id,text,date,source,rating,user_type
1,"The export button is impossible to find",2026-11-02,app store,2,free
2,"Love it but sync keeps failing on Android",2026-11-03,support,3,pro
3,"Export to CSV took me 10 minutes to locate",2026-11-04,survey,2,pro
`;

export default function Home() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function pickFile(next: File | undefined) {
    setError("");
    setFile(null);
    if (!next) return;
    if (!next.name.toLowerCase().endsWith(".csv")) {
      setError("Please choose a .csv file.");
      return;
    }
    const header = (await next.text()).split(/\r?\n/)[0].toLowerCase();
    const cols = header.split(",").map((column) => column.trim().replaceAll('"', ""));
    const missing = REQUIRED.filter((column) => !cols.includes(column));
    if (missing.length) {
      setError(`Missing required column(s): ${missing.join(", ")}`);
      return;
    }
    setFile(next);
  }

  async function upload() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body });
      if (!res.ok) throw new Error((await res.json()).error ?? "Upload failed");
      router.push("/board");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed");
      setLoading(false);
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

          <section
            aria-label="Upload your feedback"
            className="bg-white px-8 py-10 sm:px-10"
          >
            <p className="font-mono text-sm uppercase tracking-[0.2em] text-stone-950/50">Upload</p>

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
              {loading ? "Uploading..." : "Analyze feedback"}
              <ArrowIcon />
            </button>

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
          </section>
        </section>

        <footer className="border-t border-stone-950/15 py-4 text-right font-mono text-[9px] uppercase tracking-[0.16em] text-stone-950/40">
          Less noise. More knowing.
        </footer>
      </div>
    </main>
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
