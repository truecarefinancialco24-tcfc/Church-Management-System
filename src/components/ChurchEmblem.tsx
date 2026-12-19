interface ChurchEmblemProps {
  color?: string;
  size?: number;
  logoUrl?: string | null;
  alt?: string;
  className?: string;
}

export function ChurchEmblem({
  color = "#e5b454",
  size = 40,
  logoUrl,
  alt = "Church Logo",
  className = "",
}: ChurchEmblemProps) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded-xl object-cover ring-1 ring-white/20 ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path
        d="M32 6C32 6 46 20.5 46 35.5C46 46 39.5 55 32 58C24.5 55 18 46 18 35.5C18 20.5 32 6 32 6Z"
        fill={color}
        fillOpacity="0.18"
        stroke={color}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M32 18C32 18 40 27.5 40 36.5C40 43.2 36.5 48.2 32 50.5C27.5 48.2 24 43.2 24 36.5C24 27.5 32 18 32 18Z"
        fill={color}
      />
      <path
        d="M32 27V44M26.5 33.5H37.5"
        stroke="#090b10"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
