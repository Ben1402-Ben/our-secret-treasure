interface OrnamentalDividerProps {
  tone?: 'gold' | 'ink';
  className?: string;
}

export function OrnamentalDivider({
  tone = 'gold',
  className = '',
}: OrnamentalDividerProps) {
  const lineColor =
    tone === 'gold'
      ? 'from-transparent via-[#c7a052]/55 to-transparent'
      : 'from-transparent via-[#6f5741]/45 to-transparent';
  const diamondColor = tone === 'gold' ? 'text-[#d4ae60]' : 'text-[#7f5f24]';

  return (
    <div
      className={`flex items-center justify-center gap-3 my-4 ${className}`}
      aria-hidden="true"
    >
      <div className={`h-px flex-1 bg-gradient-to-r ${lineColor}`} />
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        className={`${diamondColor} shrink-0`}
      >
        <path
          d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4L8 1Z"
          fill="currentColor"
        />
      </svg>
      <div className={`h-px flex-1 bg-gradient-to-r ${lineColor}`} />
    </div>
  );
}
