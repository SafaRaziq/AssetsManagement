/**
 * Central app configuration.
 * Change APP_NAME here to rename the product everywhere.
 */
export const APP_NAME = "Nexus | Asset Management";
/** The short name ("Nexus"), taken from APP_NAME so the name still lives in one place. */
export const APP_SHORT_NAME = APP_NAME.split("|")[0].trim();
export const APP_DESCRIPTION =
  "The company's asset management system: track, assign, maintain and dispose of assets.";

/** Cookie that remembers whether the sidebar is minimized (see components/app/app-shell.tsx). */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

/** Number format (money, counts) and time zone for dates and times (see lib/format.ts). */
export const LOCALE = "en-MY";
export const TIME_ZONE = "Asia/Kuala_Lumpur";

/**
 * Staff numbers kept free on purpose (EMP-001 … EMP-010): the "next free number"
 * suggestion never uses them, but they can be picked from the "Reserved" list in
 * the employee form (see components/master-data/staff-no-field.tsx).
 */
export const RESERVED_STAFF_NOS = Array.from({ length: 10 }, (_, i) => `EMP-${String(i + 1).padStart(3, "0")}`);

/**
 * The company's social media pages, shown as icons in the footer of the public
 * pages (components/landing/landing-footer.tsx). They open in a new tab.
 * For now they go to each platform's main page; when the company has its own
 * accounts, put the page address here, e.g. "https://www.instagram.com/yourcompany".
 */
export const SOCIAL_LINKS = [
  { name: "Instagram", url: "https://www.instagram.com/" },
  { name: "Threads", url: "https://www.threads.com/" },
  { name: "Facebook", url: "https://www.facebook.com/" },
  { name: "X", url: "https://x.com/" },
] as const;
