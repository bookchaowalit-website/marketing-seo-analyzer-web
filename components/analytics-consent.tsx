"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { analyticsOn, readConsent, SALES_EVENTS, trackSales, writeConsent, type Consent, type SalesPage } from "@/lib/analytics";

// The banner for the check pages. Both answers look the same (same size, same style), a visitor who chose can open
// the choice again, and nothing is sent before "Allow". Renders nothing when the key is not set.
const BUTTON = "ds-button";
const SIZE = { minWidth: "9rem" } as const;

function subscribe(onChange: () => void) {
  window.addEventListener("sales-consent-change", onChange);
  return () => window.removeEventListener("sales-consent-change", onChange);
}
const serverConsent = (): Consent => "unknown";

export function AnalyticsConsent({ page }: { page: SalesPage }) {
  const consent = useSyncExternalStore(subscribe, readConsent, serverConsent);
  const [reopened, setReopened] = useState(false);
  const counted = useRef(false);

  // The page view is counted once per visit, after the visitor allowed it.
  useEffect(() => {
    if (consent === "granted" && !counted.current) {
      counted.current = true;
      trackSales(SALES_EVENTS.page, page);
    }
  }, [consent, page]);

  if (!analyticsOn()) return null;

  const choose = (value: "granted" | "denied") => {
    writeConsent(value);
    setReopened(false);
  };

  if (consent !== "unknown" && !reopened) {
    return (
      <p className="ds-note" style={{ textAlign: "right", width: "min(1120px, 100%)", margin: "0 auto", padding: "8px clamp(16px, 4vw, 32px) 0" }}>
        <button type="button" className="ds-skip" onClick={() => setReopened(true)} style={{ position: "static" }}>
          ตั้งค่าการวัดผล
        </button>
      </p>
    );
  }

  return (
    <section aria-label="การวัดผล" className="ds-note" style={{ width: "min(1120px, 100%)", margin: "0 auto", padding: "16px clamp(16px, 4vw, 32px) 0" }}>
      <p>ขอนับการเข้าชมและการใช้หน้าตรวจร้านกับหน้าเช็กบอท LINE ผ่านบริการ PostHog ในยุโรป เพื่อปรับปรุงเครื่องมือ เราไม่ส่งสิ่งที่คุณพิมพ์ คุณปฏิเสธได้และยังใช้เครื่องมือได้ตามปกติ</p>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
        <button type="button" className={BUTTON} style={SIZE} aria-pressed={consent === "denied"} onClick={() => choose("denied")}>
          ไม่อนุญาต
        </button>
        <button type="button" className={BUTTON} style={SIZE} aria-pressed={consent === "granted"} onClick={() => choose("granted")}>
          อนุญาต
        </button>
      </div>
    </section>
  );
}
