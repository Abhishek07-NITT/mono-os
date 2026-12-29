interface GeminiStarIconProps {
  className?: string;
}

/** Minimalist 4-point Gemini-style sparkle star in strict monochrome (currentColor). */
export function GeminiStarIcon({ className = 'w-4 h-4' }: GeminiStarIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 1.5C12.9 7.6 16.4 11.1 22.5 12C16.4 12.9 12.9 16.4 12 22.5C11.1 16.4 7.6 12.9 1.5 12C7.6 11.1 11.1 7.6 12 1.5Z" />
    </svg>
  );
}
