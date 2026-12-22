/**
 * Small social media icons for the footer, drawn as SVG (24 x 24, in the
 * current text colour). Simplified shapes of the Instagram, Threads, Facebook
 * and X logos. Which ones are shown, and their links: SOCIAL_LINKS in lib/config.ts.
 */
export type SocialName = "Instagram" | "Threads" | "Facebook" | "X";

export function SocialIcon({ name, className }: { name: SocialName; className?: string }) {
  const common = { viewBox: "0 0 24 24", className, "aria-hidden": true } as const;
  switch (name) {
    case "Instagram":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "Threads":
      // an "@"-like loop
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M18.6 7.6C17.4 4.9 15 3.3 12 3.3 7 3.3 4.1 6.8 4.1 12S7 20.7 12 20.7c3.9 0 6.8-2.1 6.8-5.4 0-2.9-2.3-4.5-5.6-4.5-2.5 0-4.1 1.2-4.1 2.9 0 1.6 1.3 2.6 3.1 2.6 2.5 0 3.8-1.8 3.8-5 0-3.1-1.6-4.8-4.2-4.8-1.7 0-2.9.7-3.6 1.9" />
        </svg>
      );
    case "Facebook":
      return (
        <svg {...common} fill="currentColor">
          <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z" />
        </svg>
      );
    case "X":
      return (
        <svg {...common} fill="currentColor">
          <path d="M17.8 3h3.2l-7 8 8.2 10h-6.4l-5-6.3L5 21H1.8l7.5-8.6L1.5 3H8l4.5 5.8zm-1.1 16.2h1.8L7.4 4.7H5.5z" />
        </svg>
      );
  }
}
