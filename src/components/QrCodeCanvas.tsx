"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
  downloadFileName?: string;
  darkColor?: string;
}

export function QrCodeCanvas({
  value,
  size = 192,
  label,
  downloadFileName,
  darkColor = "#0f172a",
}: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: darkColor,
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(console.error);

    return () => {
      active = false;
    };
  }, [value, size, darkColor]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
        style={{ width: size + 24, height: size + 24 }}
      >
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt={label || "QR Code"}
            width={size}
            height={size}
            className="h-full w-full rounded-lg"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
            Generating QR...
          </div>
        )}
      </div>
      {label && <p className="text-xs font-medium text-slate-500">{label}</p>}
      {downloadFileName && dataUrl && (
        <a
          href={dataUrl}
          download={`${downloadFileName}.png`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Download QR PNG
        </a>
      )}
    </div>
  );
}
