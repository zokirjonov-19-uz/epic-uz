export function TonIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id="tonGrad" x1="0" y1="0" x2="24" y2="24">
          <stop offset="0%" stopColor="#60d5ff" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill="url(#tonGrad)" />
      <path
        d="M16.9 7.5H7.1c-.95 0-1.52 1.03-1.03 1.85l5.13 8.58c.36.6 1.24.6 1.6 0l5.13-8.58c.49-.82-.08-1.85-1.03-1.85Zm-5.58 7.58-2.95-5.05c-.12-.21.03-.47.27-.47h2.68v5.52Zm1.36 0V9.56h2.68c.24 0 .39.26.27.47l-2.95 5.05Z"
        fill="#fff"
      />
    </svg>
  );
}
