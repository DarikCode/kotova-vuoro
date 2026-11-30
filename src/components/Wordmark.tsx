/** App's own wordmark. Deliberately not Kotova's logo. */
export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 shrink-0">
        <rect width="32" height="32" rx="8" fill="currentColor" />
        <path d="M9 10h4l3 9 3-9h4l-5 13h-4z" className="fill-chrome" />
        <circle cx="24" cy="9" r="3" className="fill-accent" />
      </svg>
      Vuorokone
    </span>
  );
}
