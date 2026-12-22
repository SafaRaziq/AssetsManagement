import { Anton, Space_Grotesk, Space_Mono } from "next/font/google";

/*
 * The three fonts of the public pages (landing + About). They are loaded ONLY
 * there: the app itself keeps its normal font (Geist, app/layout.tsx).
 *   Anton         = tall, narrow display letters for the huge headlines (class font-display)
 *   Space Grotesk = clean text for paragraphs                          (class font-body)
 *   Space Mono    = typewriter-style small labels and buttons          (class font-label)
 * Each font gives a CSS variable; app/globals.css (@theme) turns them into the classes.
 */
const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const mono = Space_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-space-mono" });

/** Put this on the page wrapper so the three font variables exist inside it. */
export const publicFonts = `${anton.variable} ${grotesk.variable} ${mono.variable}`;
