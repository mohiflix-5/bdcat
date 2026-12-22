interface BdcatLogoProps {
  compact?: boolean;
}

export function BdcatLogo({ compact = false }: BdcatLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 text-[#F7F2EA]"
      >
        <path
          d="M6.5 11.5L7.8 5.2C8.0 4.3 9.1 4.0 9.7 4.7L13.6 8.8C14.4 8.6 15.2 8.5 16 8.5C16.8 8.5 17.6 8.6 18.4 8.8L22.3 4.7C22.9 4.0 24.0 4.3 24.2 5.2L25.5 11.5C26.4 13.0 27 14.8 27 16.8C27 22.4 22.1 26.5 16 26.5C9.9 26.5 5 22.4 5 16.8C5 14.8 5.6 13.0 6.5 11.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="12.2" cy="16.5" r="1.4" fill="currentColor" />
        <circle cx="19.8" cy="16.5" r="1.4" fill="currentColor" />
        <circle cx="16" cy="20.4" r="1.5" fill="#E3C48D" />
      </svg>
      {!compact && (
        <span className="text-[18px] font-semibold tracking-tight text-[#F7F2EA] whitespace-nowrap">
          Bdcat
        </span>
      )}
    </div>
  );
}
