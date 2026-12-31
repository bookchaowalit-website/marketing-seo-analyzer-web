// Product analytics for the two free check pages (/store-check and /line-check). Task #1254, sales side.
// Off unless NEXT_PUBLIC_POSTHOG_KEY is set. Nothing is sent and nothing is loaded before the visitor allows it,
// and Decline stops it at once. Each event carries only a fixed product name, the page name and the language:
// never the shop's address, the numbers typed, or any text the visitor wrote. No cookie other than the consent answer.

export const CONSENT_COOKIE = "sales-analytics-consent";
export const SALES_EVENTS = {
  page: "sales_page_view",
  check: "sales_demo_start",
  contact: "sales_contact_click",
} as const;
export type SalesEvent = (typeof SALES_EVENTS)[keyof typeof SALES_EVENTS];
export type SalesPage = "store-check" | "line-check";
export type Consent = "granted" | "denied" | "unknown";

const PRODUCT = "seo-analyzer";
const ONE_YEAR_S = 60 * 60 * 24 * 365;
const DEFAULT_HOST = "https://eu.i.posthog.com";

export function analyticsOn(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim());
}

export function readConsent(): Consent {
  if (typeof document === "undefined") return "unknown";
  for (const part of document.cookie.split("; ")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === CONSENT_COOKIE) {
      const value = part.slice(eq + 1);
      if (value === "granted" || value === "denied") return value;
    }
  }
  return "unknown";
}

// Requests that have not gone out yet: Decline stops them too.
let pending = new AbortController();

export function writeConsent(value: "granted" | "denied"): void {
  if (typeof document === "undefined") return;
  if (value === "denied") {
    pending.abort();
    pending = new AbortController();
  }
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR_S}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event("sales-consent-change"));
}

// Sends one event when analytics is on and the visitor said yes, and says whether it did. A failure is swallowed: it
// never reaches the page. As with any request, PostHog's server sees the visitor's IP address; the event asks it not to keep it.
export function trackSales(event: SalesEvent, page: SalesPage): boolean {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key || readConsent() !== "granted") return false;
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_HOST).replace(/\/+$/, "");
  const body = JSON.stringify({
    api_key: key,
    event,
    distinct_id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    properties: {
      product: PRODUCT,
      page,
      lang: "th",
      $ip: null,
      $geoip_disable: true,
      $process_person_profile: false,
    },
  });
  fetch(`${host}/i/v0/e/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
    signal: pending.signal,
  }).catch(() => {});
  return true;
}
