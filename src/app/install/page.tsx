import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { InstallShareSection } from "@/components/InstallShareSection";

export const dynamic = "force-dynamic";

export default async function InstallPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col bg-[#090b10] text-slate-100">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-[#e5b454]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to ChurchOne Hub
        </Link>
        <InstallShareSection compact />
      </main>
    </div>
  );
}
