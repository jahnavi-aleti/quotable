import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quotable — Find the story in your feedback",
  description: "Turn messy user feedback into ranked issues, backed by real quotes.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#ffd4a8] bg-[url('/background.png')] bg-cover bg-center bg-no-repeat bg-fixed text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
