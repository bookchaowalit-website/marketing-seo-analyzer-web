"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { DashFoot, DashTop, Pill, Stat } from "@/components/dashboard-shell";
import { SAMPLE, formatReport, inspect, isBlank, verdict } from "@/lib/seo";
import { SOURCE } from "@/lib/site";

const SAMPLE_LABEL = "https://bookchaowalit.com";

export default function Home() {
  const [url, setUrl] = useState(SAMPLE_LABEL);
  const urlBox = useRef<HTMLInputElement>(null);
  const [html, setHtml] = useState(SAMPLE);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const report = useMemo(() => inspect(html), [html]);
  const blank = isBlank(html);
  // The page opens on (and resets to) demo HTML; say so wherever the score shows, not only "No crawl".
  const isSample = html === SAMPLE;
  const applicable = report.checks.filter((check) => check.applicable);
  const passed = applicable.filter((check) => check.ok).length;
  const skipped = report.checks.length - applicable.length;
  const reportText = formatReport(url, report, isSample);

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied("done");
      window.setTimeout(() => setCopied("idle"), 1500);
    } catch {
      setCopied("failed");
    }
  };
  const reset = () => {
    setUrl(SAMPLE_LABEL);
    setHtml(SAMPLE);
    setCopied("idle");
    urlBox.current?.focus(); // the button that was pressed goes away
  };

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">Skip to content</a>
      <DashTop name="SEO check" tagline="Basic on-page checks" />

      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1>On-page SEO</h1>
            <p>Eight checks on the HTML you paste <Pill tone="grey">No crawl</Pill>{isSample ? <> <Pill tone="grey">Sample data</Pill></> : null}</p>
          </div>
        </div>

        <ul className="ds-stats" aria-label="Result at a glance">
          <Stat label="Score" value={blank ? "—" : report.score} unit={blank ? undefined : "/ 100"} note={blank ? "paste HTML to score" : isSample ? `${verdict(report.score)}, sample HTML` : verdict(report.score)} />
          <Stat label="Checks passed" value={blank ? "—" : `${passed} / ${applicable.length}`} note={blank ? "nothing checked yet" : `${passed === applicable.length ? "nothing to fix" : `${applicable.length - passed} to fix`}${skipped ? `, ${skipped} not applicable` : ""}`} />
          <Stat label="Snapshot" value={html.length.toLocaleString("en-US")} unit="chars" note="updates as you type" />
        </ul>

        <div className="ds-grid ds-grid-narrow-first">
          <section className="ds-panel" aria-labelledby="source-heading">
            <div className="ds-panel-head">
              <div>
                <h2 id="source-heading">Snapshot</h2>
                <p>Paste the page&apos;s HTML; the URL only goes in the report</p>
              </div>
              {isSample && url === SAMPLE_LABEL ? null : <button type="button" className="ds-plain" onClick={reset}>Reset sample</button>}
            </div>
            <div className="ds-form">
              <label className="ds-field">Page URL (for the report only)
                <input ref={urlBox} className="ds-input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com" autoComplete="off" />
              </label>
              <label className="ds-field">HTML
                <textarea className="ds-input" value={html} onChange={(event) => setHtml(event.target.value)} spellCheck={false} />
              </label>
              {/* On a phone the results sit below this box: jump (and move focus) down to them. */}
              <a className="ds-plain" href="#checks-heading" style={{ justifySelf: "start" }}>View results</a>
            </div>
          </section>
          <section className="ds-panel" aria-labelledby="checks-heading">
            {blank ? (
              <>
                <div className="ds-panel-head">
                  <div>
                    <h2 id="checks-heading" tabIndex={-1}>No HTML yet</h2>
                    <p>Nothing to score</p>
                  </div>
                </div>
                <p className="ds-callout" role="status">
                  <strong>Paste a page&apos;s HTML to check it</strong>
                  <span>The eight checks and the score appear here once the HTML box has something in it.</span>
                </p>
              </>
            ) : (
              <>
                <div className="ds-panel-head">
                  <div>
                    <h2 id="checks-heading" tabIndex={-1}>{verdict(report.score)}</h2>
                    <p>{report.score} out of 100{isSample ? " · from the sample HTML" : ""}</p>
                  </div>
                </div>
                <div className="ds-meter" role="img" aria-label={`${report.score} out of 100`}><span style={{ width: `${report.score}%` }} /></div>
                <ul className="ds-rows" style={{ marginTop: 8 }}>
                  {report.checks.map((check) => (
                    <li key={check.name} className="ds-row">
                      <span className="ds-row-name">{check.name}</span>
                      <span className="ds-row-detail">{check.detail}</span>
                      {check.applicable && !check.ok && check.tip ? <span className="ds-row-detail">Fix: {check.tip}</span> : null}
                      <span className="ds-row-value">{check.applicable ? <Pill tone={check.ok ? "green" : "red"}>{check.ok ? "Pass" : "Fail"}</Pill> : <Pill tone="grey">N/A</Pill>}</span>
                    </li>
                  ))}
                </ul>
                <div className="ds-actions" style={{ marginTop: 12 }}>
                  <button type="button" className="ds-button" onClick={copyReport}>{copied === "done" ? "Copied" : "Copy report"}</button>
                  <span className="ds-sr" role="status">{copied === "done" ? "Report copied." : copied === "failed" ? "Copy failed. The report is in the text box below to copy by hand." : ""}</span>
                </div>
                {copied === "failed" ? (
                  <label className="ds-field" style={{ marginTop: 12 }}>This browser blocked copying. Select the report and copy it by hand
                    <textarea className="ds-input" readOnly value={reportText} onFocus={(event) => event.currentTarget.select()} spellCheck={false} />
                  </label>
                ) : null}
              </>
            )}
          </section>

        </div>

        <p className="ds-note">The score comes only from the HTML in the box: title, description, heading, image alt text and links. Nothing is sent to the URL, and it is not a ranking prediction.</p>
        <p className="ds-note">Have a live shop? <Link href="/store-check" hrefLang="th" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>Check it by link (in Thai)</Link></p>
        <p className="ds-note">Run a LINE bot? <Link href="/line-check" hrefLang="th" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>Check its reply cost (in Thai)</Link></p>
      </main>

      <DashFoot source={SOURCE} />
    </div>
  );
}
