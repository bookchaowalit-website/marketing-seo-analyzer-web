export const ORIGIN = "https://seo-analyzer.bookchaowalit.com";
export const SOURCE = "https://github.com/bookchaowalit-website/marketing-seo-analyzer-web";
export const CONTACT = "https://bookchaowalit.com/th/contact";

/** The service page, with the tool the visitor came from: enough to count what each tool brings, and nothing about the visitor. */
export function serviceLink(tool: "store-check" | "line-check", section: "seo" | "chatbot", place = "result"): string {
  return `https://bookchaowalit.com/th/services?utm_source=${tool}&utm_medium=${place}#${section}`;
}
