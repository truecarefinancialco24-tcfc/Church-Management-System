"use client";

import { useState } from "react";
import { ArrowLeft, Award, Printer, Sparkles } from "lucide-react";
import { ChurchEmblem } from "../ChurchEmblem";
import { AppScreen, ChurchInfo, MemberItem } from "./types";

interface CertificatesViewProps {
  church: ChurchInfo;
  members: MemberItem[];
  onNavigate: (screen: AppScreen) => void;
}

type CertificateType =
  | "WATER_BAPTISM"
  | "CHILD_DEDICATION"
  | "MEMBERSHIP"
  | "COMMISSIONING";

const CERT_META: Record<
  CertificateType,
  {
    label: string;
    heading: string;
    subheading: string;
    defaultBody: string;
    defaultVerse: string;
    witnessLabel: string;
    witnessPlaceholder: string;
  }
> = {
  WATER_BAPTISM: {
    label: "Water Baptism",
    heading: "Certificate of Water Baptism",
    subheading: "THIS CERTIFIES THAT",
    defaultBody:
      "has publicly professed faith in Jesus Christ as Lord and Savior and was baptized in water in the Name of the Father, and of the Son, and of the Holy Spirit.",
    defaultVerse:
      '"Therefore go and make disciples of all nations, baptizing them in the name of the Father and of the Son and of the Holy Spirit." — Matthew 28:19',
    witnessLabel: "Witness / Life Group Leader",
    witnessPlaceholder: "e.g., Life Group Leader or Church Secretary",
  },
  CHILD_DEDICATION: {
    label: "Child Dedication",
    heading: "Certificate of Child Dedication",
    subheading: "THIS CERTIFIES THAT",
    defaultBody:
      "was lovingly presented and dedicated unto the Lord Jesus Christ in the presence of God and the congregation, committing to raise this child in the nurture and admonition of the Lord.",
    defaultVerse:
      '"Start children off on the way they should go, and even when they are old they will not turn from it." — Proverbs 22:6',
    witnessLabel: "Parents' Names",
    witnessPlaceholder: "e.g., Mr. & Mrs. Juan Dela Cruz",
  },
  MEMBERSHIP: {
    label: "Church Membership",
    heading: "Certificate of Church Membership",
    subheading: "THIS CERTIFIES THAT",
    defaultBody:
      "has completed the Church Foundations class and is hereby welcomed into full covenant membership and fellowship of our local church family.",
    defaultVerse:
      '"Now you are the body of Christ, and each one of you is a part of it." — 1 Corinthians 12:27',
    witnessLabel: "Church Secretary / Elder",
    witnessPlaceholder: "e.g., Church Administrator",
  },
  COMMISSIONING: {
    label: "Leadership Commissioning",
    heading: "Certificate of Commissioning",
    subheading: "THIS CERTIFIES THAT",
    defaultBody:
      "has been faithfully trained, affirmed, and commissioned to serve in Christian leadership and discipleship ministry for the glory of God.",
    defaultVerse:
      '"And the things you have heard me say in the presence of many witnesses entrust to reliable people who will also be qualified to teach others." — 2 Timothy 2:2',
    witnessLabel: "Ministry Director / Elder",
    witnessPlaceholder: "e.g., Discipleship Director",
  },
};

function formatPrettyDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }
  return isoDate;
}

export function CertificatesView({
  church,
  members,
  onNavigate,
}: CertificatesViewProps) {
  const defaultPastor =
    members.find(
      (m) =>
        m.role === "OWNER" ||
        (m.ministryTitle || "").toLowerCase().includes("senior pastor") ||
        (m.ministryTitle || "").toLowerCase().includes("pastor")
    )?.fullName || "Senior Pastor";

  const [certType, setCertType] = useState<CertificateType>("WATER_BAPTISM");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [ceremonyDate, setCeremonyDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [venue, setVenue] = useState(
    `${church.name}${church.city ? `, ${church.city}` : ""}`
  );
  const [officiatingPastor, setOfficiatingPastor] = useState(defaultPastor);
  const [witnessOrParents, setWitnessOrParents] = useState("");
  const [scripture, setScripture] = useState(
    CERT_META.WATER_BAPTISM.defaultVerse
  );

  const meta = CERT_META[certType];

  function handleTypeChange(nextType: CertificateType) {
    setCertType(nextType);
    setScripture(CERT_META[nextType].defaultVerse);
  }

  function handlePickMember(memberId: string) {
    setSelectedMemberId(memberId);
    const found = members.find((m) => m.id === memberId);
    if (found) {
      setRecipientName(found.fullName);
    }
  }

  const displayName = recipientName.trim() || "Recipient Full Name";

  return (
    <div className="space-y-5">
      {/* Top Bar (Hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => onNavigate("more")}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:text-[#e5b454]"
        >
          <ArrowLeft className="h-4 w-4 text-[#e5b454]" />
          Baptism &amp; Dedication Certificates
        </button>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f0c76e] to-[#d49a35] px-4 py-2 text-xs font-extrabold text-[#090b10] shadow-md hover:brightness-110"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
      </div>

      {/* Builder Controls (Hidden when printing) */}
      <div className="no-print rounded-3xl border border-white/10 bg-[#141821] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#e5b454]">
          <Award className="h-4 w-4" />
          Official Printable Church Certificate Studio
        </div>

        {/* Certificate Type Selector */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(CERT_META) as CertificateType[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => handleTypeChange(key)}
              className={`rounded-xl px-3 py-2 text-[11px] font-extrabold transition ${
                certType === key
                  ? "bg-[#e5b454] text-[#090b10]"
                  : "border border-white/10 bg-[#0b0e15] text-slate-300 hover:border-white/25"
              }`}
            >
              {CERT_META[key].label}
            </button>
          ))}
        </div>

        {/* Form Inputs */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              Pick From Church Members (Optional)
            </label>
            <select
              value={selectedMemberId}
              onChange={(e) => handlePickMember(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white"
            >
              <option value="">-- Type custom name below --</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              Recipient Full Name *
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="e.g., Juan Dela Cruz"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              Date of Ceremony
            </label>
            <input
              type="date"
              value={ceremonyDate}
              onChange={(e) => setCeremonyDate(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              Venue / Location
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Church name & city"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              Officiating Senior Pastor / Minister
            </label>
            <input
              type="text"
              value={officiatingPastor}
              onChange={(e) => setOfficiatingPastor(e.target.value)}
              placeholder="e.g., Pastor Cris Gonzales"
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
              {meta.witnessLabel}
            </label>
            <input
              type="text"
              value={witnessOrParents}
              onChange={(e) => setWitnessOrParents(e.target.value)}
              placeholder={meta.witnessPlaceholder}
              className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-white outline-none focus:border-[#e5b454]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
            Scripture Verse (Editable)
          </label>
          <textarea
            rows={2}
            value={scripture}
            onChange={(e) => setScripture(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b0e15] px-3 py-2 text-xs text-slate-200 outline-none focus:border-[#e5b454]"
          />
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-[#e5b454]" />
          Tip: Click <strong className="text-white">Print / Save PDF</strong> and choose{" "}
          <strong className="text-white">Landscape</strong> orientation &amp;{" "}
          <strong className="text-white">Background Graphics</strong> for the sharpest gold-bordered certificate!
        </p>
      </div>

      {/* OFFICIAL PRINTABLE CERTIFICATE CANVAS */}
      <div className="certificate-sheet rounded-2xl bg-[#fdfaf2] p-4 sm:p-6 text-[#1a1814] shadow-2xl">
        <div className="relative border-[4px] border-double border-[#b8892b] p-5 sm:p-8">
          {/* Inner hairline gold border */}
          <div className="pointer-events-none absolute inset-2 border border-[#d4af5a]/60" />

          {/* Corner Ornamental Accents */}
          <div className="pointer-events-none absolute left-3 top-3 h-5 w-5 border-l-2 border-t-2 border-[#b8892b]" />
          <div className="pointer-events-none absolute right-3 top-3 h-5 w-5 border-r-2 border-t-2 border-[#b8892b]" />
          <div className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-[#b8892b]" />
          <div className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-[#b8892b]" />

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Church Logo & Name */}
            <div className="mb-2 flex items-center justify-center">
              <ChurchEmblem
                color="#b8892b"
                logoUrl={church.logoUrl}
                alt={church.name}
                size={52}
              />
            </div>

            <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-[#8a6518]">
              {church.name}
            </p>
            {church.city && (
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#6b6150]">
                {church.city}
              </p>
            )}

            {/* Certificate Main Title */}
            <h1 className="mt-4 font-serif text-2xl font-bold tracking-wide text-[#1f1a12] sm:text-3xl">
              {meta.heading}
            </h1>

            <div className="my-3 flex items-center gap-3">
              <span className="h-px w-12 bg-[#c89d42]" />
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#8a6518]">
                {meta.subheading}
              </span>
              <span className="h-px w-12 bg-[#c89d42]" />
            </div>

            {/* Recipient Name */}
            <p className="mt-2 border-b-2 border-[#c89d42]/70 px-6 pb-1.5 font-serif text-2xl font-bold italic text-[#8a5d10] sm:text-4xl">
              {displayName}
            </p>

            {/* Parents subtitle for Child Dedication */}
            {certType === "CHILD_DEDICATION" && witnessOrParents.trim() && (
              <p className="mt-2 text-xs font-semibold text-[#5a5143]">
                Child of <span className="font-bold text-[#1f1a12]">{witnessOrParents}</span>
              </p>
            )}

            {/* Ceremony Declaration */}
            <p className="mt-4 max-w-lg text-xs leading-relaxed text-[#3b352b] sm:text-sm">
              {meta.defaultBody}
            </p>

            {/* Date & Venue */}
            <p className="mt-4 text-xs font-semibold text-[#4a4134]">
              Given this{" "}
              <span className="font-bold text-[#1f1a12]">
                {formatPrettyDate(ceremonyDate)}
              </span>
              {venue.trim() ? (
                <>
                  {" "}
                  at <span className="font-bold text-[#1f1a12]">{venue}</span>
                </>
              ) : null}
              .
            </p>

            {/* Scripture Box */}
            {scripture.trim() && (
              <p className="mt-5 max-w-md rounded-lg border border-[#e3cf9d] bg-[#f8f1dd] px-4 py-2.5 font-serif text-[11px] italic leading-relaxed text-[#5c481c]">
                {scripture}
              </p>
            )}

            {/* Signature Lines + Official Gold Seal */}
            <div className="mt-8 grid w-full max-w-lg grid-cols-3 items-end gap-4 pt-2">
              <div className="text-center">
                <p className="font-serif text-xs font-bold text-[#1f1a12]">
                  {officiatingPastor || "Senior Pastor"}
                </p>
                <div className="mt-1 border-t border-[#8a6518]/60 pt-1 text-[9px] font-bold uppercase tracking-wider text-[#6b6150]">
                  Officiating Minister
                </div>
              </div>

              {/* Official Gold Seal */}
              <div className="flex flex-col items-center justify-center">
                <div className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-[#b8892b] bg-gradient-to-br from-[#f6dc96] via-[#e2b453] to-[#b58124] text-center shadow-inner">
                  <span className="text-[7px] font-extrabold uppercase tracking-wider text-[#3d2905]">
                    Official
                  </span>
                  <span className="text-[9px] font-black text-[#261802]">
                    SEAL
                  </span>
                </div>
              </div>

              <div className="text-center">
                <p className="font-serif text-xs font-bold text-[#1f1a12]">
                  {witnessOrParents.trim() || church.name}
                </p>
                <div className="mt-1 border-t border-[#8a6518]/60 pt-1 text-[9px] font-bold uppercase tracking-wider text-[#6b6150]">
                  {certType === "CHILD_DEDICATION"
                    ? "Parents / Dedication"
                    : "Witness / Church Office"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
