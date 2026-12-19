import Link from "next/link";
import { ChurchEmblem } from "@/components/ChurchEmblem";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090b10] px-4 text-center text-slate-100">
      <ChurchEmblem color="#e5b454" size={64} />
      <h1 className="mt-4 text-2xl font-extrabold text-white">
        Church Space Not Found
      </h1>
      <p className="mt-1 max-w-md text-sm text-slate-400">
        We couldn&apos;t find the church link you visited. You can search the directory or create
        your own church space on ChurchOne.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/"
          className="rounded-xl border border-white/15 bg-[#141821] px-4 py-2.5 text-xs font-bold text-white hover:bg-white/10"
        >
          Back to Directory
        </Link>
        <Link
          href="/create-church"
          className="rounded-xl bg-[#e5b454] px-4 py-2.5 text-xs font-extrabold text-[#090b10]"
        >
          Create Your Church
        </Link>
      </div>
    </div>
  );
}
