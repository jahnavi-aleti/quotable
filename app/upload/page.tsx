import Link from "next/link";
import { UploadForm } from "@/app/upload-form";

export const dynamic = "force-dynamic";

export default function UploadPage() {
  return (
    <div className="px-6 pb-10 pt-16">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-[28px] bg-white px-6 py-8 shadow-[0_18px_50px_rgba(90,50,20,0.08)] sm:px-8">
        <p>
          <Link href="/board" className="text-sm font-medium underline">
            Back to board
          </Link>
        </p>
        <h1 className="text-xl font-semibold">Upload dataset</h1>
        <UploadForm />
      </main>
    </div>
  );
}
