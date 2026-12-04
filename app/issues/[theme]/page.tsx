import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import { notFound } from "next/navigation";
import { detailSummary, getThemeDetail } from "@/lib/theme-detail-store";
import { formatMessageDate, issuePath } from "@/lib/theme-detail";

const display = Instrument_Serif({ weight: "400", subsets: ["latin"] });

export const dynamic = "force-dynamic";

function severityText(severity: string) {
  if (severity === "high") return "High (3)";
  if (severity === "medium") return "Med (2)";
  if (severity === "low") return "Low (1)";
  return severity;
}

function severityTone(severity: string) {
  if (severity === "high") return "bg-[#f6ebe4] text-[#9a6a50]";
  return "bg-[#f1f1f1] text-[#6d6d6d]";
}

export default async function IssuePage({
  params,
}: {
  params: Promise<{ theme: string }>;
}) {
  const { theme: encoded } = await params;
  const theme = decodeURIComponent(encoded);
  const detail = await getThemeDetail(theme);
  if (!detail) notFound();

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

        <div className="flex-1 py-10">
          <div className="bg-white px-8 py-10 sm:px-10">
            <div className="flex items-center justify-end gap-4">
              <Link href="/board" className="text-lg underline decoration-stone-950/25 underline-offset-4">
                All issues
              </Link>
              <a
                href={`${issuePath(detail.theme)}/story`}
                className="bg-stone-950 px-6 py-3.5 text-lg font-medium text-white"
              >
                Generate story file
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-stone-950/15 pt-8">
              <h1 className={`${display.className} text-6xl tracking-tight`}>{detail.theme}</h1>
              <span className={`inline-flex rounded-full px-3 py-1 text-lg ${severityTone(detail.severity)}`}>
                {severityText(detail.severity)}
              </span>
            </div>
            <p className="mt-3 text-lg text-stone-950/60">{detailSummary(detail)}</p>
            {detail.pattern ? (
              <p className="mt-4 text-lg leading-relaxed">
                <span className="font-medium">Pattern:</span> {detail.pattern}
              </p>
            ) : null}

            <ol className="mt-8">
              {detail.messages.map((message) => (
                <li key={message.id} className="grid grid-cols-[4.5rem_1fr] gap-x-4 border-t border-stone-950/10 py-4 text-lg">
                  <span className="font-mono text-stone-950/40">#{message.number}</span>
                  <div>
                    <p>“{message.quote}”</p>
                    <p className="mt-1 text-base text-stone-950/60">
                      {[message.source, formatMessageDate(message.date), message.userType]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <footer className="border-t border-stone-950/15 py-4 text-right font-mono text-[9px] uppercase tracking-[0.16em] text-stone-950/40">
          Less noise. More knowing.
        </footer>
      </div>
    </main>
  );
}
