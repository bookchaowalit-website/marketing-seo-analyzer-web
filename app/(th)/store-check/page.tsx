"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { SALES_EVENTS, trackSales } from "@/lib/analytics";
import { Pill, type Tone } from "@/components/dashboard-shell";
import { ThaiFoot, ThaiTop } from "@/components/thai-frame";
import { CONTACT } from "@/lib/site";
import { GROUPS, STATE_LABEL, formatStoreReport, storeVerdict, type State, type StoreReport } from "@/lib/store-check";
import { SAME_PAGE, eachOnce, formatSite, pageName, repeatedProblems, wholePages, type PageResult } from "@/lib/site-pages";
import { compareScore, forgetScores, hasScores, remember } from "@/lib/store-history";
import { sampleReport } from "@/lib/store-sample";

const TONE: Record<State, Tone> = { pass: "green", warn: "amber", fail: "red", na: "grey" };
const meterTone = (score: number) => (score >= 80 ? "green" : score >= 55 ? "amber" : "red");
const SAMPLE = sampleReport();
const neverChanges = () => () => {};
const topOf = (report: StoreReport) => report.top.map((id) => report.items.find((item) => item.id === id)!);

const FAQ = [
  ["ตรวจทั้งเว็บเลยไหม", "เริ่มจากหน้าที่คุณใส่ แล้วกดตรวจต่อได้อีกไม่เกิน 4 หน้าที่ลิงก์อยู่ในหน้านั้น เลือกให้มีทั้งหน้าสินค้า หน้ารวม และหน้าติดต่อ ถ้าอยากดูหน้าไหนเป็นพิเศษ ใส่ลิงก์หน้านั้นตรวจได้เลย"],
  ["ร้านใน Shopee หรือ Lazada ตรวจได้ไหม", "ลองใส่ลิงก์ได้ แต่เว็บใหญ่บางแห่งไม่ให้ระบบภายนอกเปิดหน้า ถ้าเข้าไม่ได้ หน้านี้จะบอกตรง ๆ และไม่ให้คะแนน เครื่องมือนี้เหมาะกับร้านที่มีเว็บของตัวเอง"],
  ["ต้องให้รหัสผ่านหรือข้อมูลร้านไหม", "ไม่ต้อง ระบบเห็นเท่าที่ลูกค้าทั่วไปเห็น"],
  ["แก้แล้วคะแนนยังเท่าเดิม", "เว็บอาจยังส่งหน้าเก่าที่เก็บไว้ ลองล้างแคชของเว็บหรือรอสักครู่แล้วตรวจใหม่ คะแนนครั้งก่อนจะขึ้นเทียบให้ในเบราว์เซอร์เดิม"],
  ["คะแนนสูงแล้วอันดับ Google จะขึ้นไหม", "ไม่มีใครรับประกันอันดับได้ คะแนนบอกว่าพื้นฐานของหน้าพร้อมแค่ไหน อันดับยังขึ้นกับเนื้อหา คู่แข่ง และเรื่องอื่นด้วย"],
] as const;

const NO_ANSWER = "ตรวจไม่สำเร็จ ลองใหม่อีกครั้ง";
const OFFLINE = "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่";

async function checkPage(url: string, ourPick?: true): Promise<{ report?: StoreReport; error?: string }> {
  try {
    const response = await fetch("/api/store-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ourPick }) });
    const data = (await response.json()) as { report?: StoreReport; error?: string };
    return data.report ? { report: data.report } : { error: data.error ?? NO_ANSWER };
  } catch {
    return { error: OFFLINE };
  }
}

export default function StoreCheck() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ report: StoreReport; sample: boolean; past: string } | null>(null);
  // A finished check counts once per result (sales_demo_start), only when the visitor allowed analytics.
  useEffect(() => { if (result && !result.sample) trackSales(SALES_EVENTS.check, "store-check"); }, [result]);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [forgotten, setForgotten] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const cleared = useRef<HTMLSpanElement>(null);
  // Read again on every render: a check or a delete always renders.
  const kept = useSyncExternalStore(neverChanges, hasScores, () => false);

  // The result appears below the form: move there, so phone and screen-reader users notice it.
  useEffect(() => {
    if (result) heading.current?.focus();
  }, [result]);
  useEffect(() => {
    if (forgotten) cleared.current?.focus();
  }, [forgotten]);

  const show = (report: StoreReport, sample: boolean) => {
    setCopied("idle");
    setError("");
    setForgotten(false);
    setResult({ report, sample, past: sample ? "" : compareScore(remember(report), report.score) });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!url.trim()) return setError("ใส่ลิงก์ร้านก่อน เช่น myshop.com");
    setBusy(true);
    setError("");
    setResult(null);
    const { report, error: problem } = await checkPage(url);
    if (report) show(report, false);
    else setError(problem ?? NO_ANSWER);
    setBusy(false);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
      <ThaiTop name="ตรวจร้านออนไลน์" />
      <AnalyticsConsent page="store-check" />
      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1><span>ร้านออนไลน์ของคุณ</span> <span>ควรแก้อะไรก่อน</span></h1>
            <p>ใส่ลิงก์หน้าแรกหรือหน้าสินค้า แล้วดูคะแนนพร้อมวิธีแก้เป็นภาษาคน</p>
          </div>
        </div>

        <section className="ds-panel" aria-label="ใส่ลิงก์ร้าน">
          <form className="sc-form" onSubmit={submit} noValidate>
            <label className="ds-field">ลิงก์ร้าน
              <input className="ds-input" type="url" inputMode="url" name="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="myshop.com" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={2000} aria-invalid={error ? true : undefined} aria-describedby={error ? "check-error" : undefined} />
            </label>
            <button type="submit" className={`ds-button${busy ? " sc-button-busy" : ""}`} aria-disabled={busy}>{busy ? "กำลังตรวจ…" : "ตรวจร้าน"}</button>
          </form>
          <p className="ds-sr" role="status">{busy ? "กำลังตรวจร้าน อาจใช้เวลาถึง 15 วินาที" : ""}</p>
          {error ? <p id="check-error" className="sc-error" role="alert">{error}</p> : null}
        </section>

        {result ? <Result {...result} past={forgotten ? "" : result.past} heading={heading} copied={copied} onCopy={copy} /> : (
          <div className="ds-grid">
            <section className="ds-panel" aria-labelledby="sample-heading">
              <div className="ds-panel-head"><div><h2 id="sample-heading">คุณจะได้ผลแบบนี้</h2><p>ร้านตัวอย่าง ไม่ใช่ร้านจริง</p></div></div>
              <p className="sc-score-number">{SAMPLE.score}<small> / 100</small></p>
              <ol className="sc-top" style={{ marginTop: 16 }}>
                {topOf(SAMPLE).map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.fix}</span></li>)}
              </ol>
              {busy ? null : <button type="button" className="ds-plain sc-flush" onClick={() => show(SAMPLE, true)}>ดูตัวอย่างผลตรวจเต็ม</button>}
            </section>
            <section className="ds-panel" aria-labelledby="about-heading">
              <div className="ds-panel-head"><h2 id="about-heading">ตรวจ 4 เรื่องที่ทำให้ขายได้</h2></div>
              <ul className="sc-groups">
                {GROUPS.map((group) => <li key={group.id}>{group.name}<small>{group.about}</small></li>)}
              </ul>
            </section>
          </div>
        )}

        <section className="ds-panel sc-noprint" aria-labelledby="faq-heading">
          <div className="ds-panel-head"><h2 id="faq-heading">คำถามที่พบบ่อย</h2></div>
          <div className="sc-faq">
            {FAQ.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          </div>
        </section>

        <p className="ds-note">ระบบเปิดดูเฉพาะหน้าที่คุณใส่ หน้าที่คุณกดตรวจต่อ กับไฟล์ robots.txt และหา sitemap ของเว็บนั้น เราไม่เก็บผลตรวจ คะแนนครั้งก่อนจำไว้ในเบราว์เซอร์นี้เท่านั้น คะแนนมาจากโค้ดที่เว็บส่งมาเท่านั้น ส่วนที่โหลดทีหลังอาจมองไม่เห็น และไม่ใช่การรับประกันอันดับหรือยอดขาย</p>
        {forgotten ? <p className="ds-note sc-noprint"><span ref={cleared} tabIndex={-1}>ลบคะแนนที่จำไว้แล้ว</span></p>
          : kept ? <p className="sc-noprint"><button type="button" className="ds-plain sc-flush" onClick={() => { forgetScores(); setForgotten(true); }}>ลบคะแนนที่จำไว้</button></p> : null}
      </main>
      <ThaiFoot />
    </div>
  );
}

function Result({ report, sample, past, heading, copied, onCopy }: { report: StoreReport; sample: boolean; past: string; heading: React.RefObject<HTMLHeadingElement | null>; copied: "idle" | "done" | "failed"; onCopy: (text: string) => void }) {
  const [site, setSite] = useState<PageResult[] | null>(null);
  const text = formatStoreReport(report, sample) + (site ? formatSite(report, site) : "");
  const top = topOf(report);
  return (
    <div className="sc-result">
      <div className="ds-grid">
        <section className="ds-panel" aria-labelledby="score-heading">
          <div className="sc-score">
            <div className="sc-score-number">{report.score}<small> / 100</small></div>
            <div>
              <h2 id="score-heading" ref={heading} tabIndex={-1}>{storeVerdict(report.score)}</h2>
              <p>{report.url} {sample ? <Pill tone="grey">ร้านตัวอย่าง</Pill> : null}</p>
              {past ? <p className="sc-past">{past}</p> : null}
              {report.truncated ? <p>หน้านี้ใหญ่มาก จึงตรวจเฉพาะ 2 MB แรก</p> : null}
            </div>
          </div>
          {top.length ? (
            <>
              <div className="ds-panel-head" style={{ marginTop: 24 }}><h2>แก้ {top.length} เรื่องนี้ก่อน</h2></div>
              <ol className="sc-top">
                {top.map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.fix}</span><span className="sc-why">{item.why}</span></li>)}
              </ol>
            </>
          ) : <p className="ds-callout"><strong>ไม่พบเรื่องที่ต้องแก้ในหน้านี้</strong><span>ลองตรวจหน้าสินค้าที่ขายดีที่สุดต่อ</span></p>}
        </section>
        <section className="ds-panel" aria-labelledby="groups-heading">
          <div className="ds-panel-head"><h2 id="groups-heading">คะแนนแต่ละเรื่อง</h2></div>
          <ul className="sc-groups">
            {report.groups.map((group) => (
              <li key={group.id}>{group.name}<span>{group.score ?? "–"}</span>
                <span className="ds-meter" data-tone={meterTone(group.score ?? 0)} aria-hidden="true"><span style={{ width: `${group.score ?? 0}%` }} /></span>
              </li>
            ))}
          </ul>
          <div className="ds-actions sc-noprint" style={{ marginTop: 20 }}>
            <button type="button" className="ds-button" onClick={() => onCopy(text)}>{copied === "done" ? "คัดลอกแล้ว" : "คัดลอกผลตรวจ"}</button>
            <button type="button" className="ds-plain" onClick={() => window.print()}>พิมพ์หรือบันทึก PDF</button>
            <span className="ds-sr" role="status">{copied === "done" ? "คัดลอกผลตรวจแล้ว" : ""}</span>
          </div>
          {copied === "failed" ? <label className="ds-field" style={{ marginTop: 12 }}>คัดลอกให้ไม่ได้ เลือกข้อความแล้วคัดลอกเอง<textarea className="ds-input" readOnly value={text} /></label> : null}
        </section>
      </div>

      {sample || !report.more?.length ? null : <MorePages report={report} site={site} onDone={setSite} />}

      {GROUPS.map((group) => (
        <section key={group.id} className="ds-panel" aria-labelledby={`group-${group.id}`}>
          <div className="ds-panel-head"><div><h2 id={`group-${group.id}`}>{group.name}</h2><p>{group.about}</p></div></div>
          <ul className="ds-rows">
            {report.items.filter((item) => item.group === group.id).map((item) => (
              <li key={item.id} className="ds-row">
                <span className="ds-row-name">{item.name}</span>
                <span className="ds-row-detail">{item.detail}</span>
                {item.state === "fail" || item.state === "warn" ? <span className="ds-row-detail">วิธีแก้: {item.fix}</span> : null}
                <span className="ds-row-value"><Pill tone={TONE[item.state]}>{STATE_LABEL[item.state]}</Pill></span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="ds-panel sc-noprint" aria-labelledby="help-heading">
        <div className="ds-panel-head"><div><h2 id="help-heading">อยากให้ช่วยหาสาเหตุและจัดลำดับ</h2><p>ผลนี้ดูจากหน้าเดียว คัดลอกผลแล้วส่งมาได้ ผมช่วยดูว่าควรแก้อะไรก่อน</p></div></div>
        <div className="ds-actions">
          <a className="ds-button" href={CONTACT} onClick={() => trackSales(SALES_EVENTS.contact, "store-check")}>ส่งผลมาคุย</a>
        </div>
      </section>
    </div>
  );
}

/** Checks the shop's other pages on request, each one as its own check, so the limit per visitor stays what it was. */
function MorePages({ report, site, onDone }: { report: StoreReport; site: PageResult[] | null; onDone: (site: PageResult[]) => void }) {
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const follow = useRef(false);
  const urls = report.more;
  const failed = (site ?? []).filter((page) => page.error).length;
  const reports = [report, ...(site ?? []).flatMap((page) => page.report ?? [])];
  const repeated = repeatedProblems(reports);
  const counted = wholePages(reports).length;

  useEffect(() => {
    // The pressed button is gone: go on at the result, but never pull away someone who moved on meanwhile.
    if (site && follow.current) heading.current?.focus();
  }, [site]);

  const run = async () => {
    if (busy) return;
    const at = document.activeElement; // the button, or in Safari what was focused before the click
    setBusy(true);
    // A second press asks again only for the pages that gave no result.
    const results = await Promise.all((site ?? urls.map((url): PageResult => ({ url }))).map(async (page) => (page.report || page.same ? page : { url: page.url, ...(await checkPage(page.url, true)) })));
    follow.current = document.activeElement === at || document.activeElement === document.body;
    setBusy(false);
    onDone(eachOnce(report, results));
  };

  return (
    <section className={`ds-panel${site ? "" : " sc-noprint"}`} aria-labelledby="more-heading">
      <div className="ds-panel-head"><div>
        <h2 id="more-heading" ref={heading} tabIndex={-1}>{site ? "หน้าอื่นในเว็บนี้" : `ตรวจต่ออีก ${urls.length} หน้าในเว็บนี้`}</h2>
        <p>{site ? "คะแนนของแต่ละหน้า" : "เรื่องที่เจอซ้ำหลายหน้า มักแก้ที่แม่แบบของร้านครั้งเดียวจบ"}</p>
      </div></div>
      <ul className="ds-rows">
        {(site ?? urls.map((url): PageResult => ({ url }))).map((page) => (
          <li key={page.url} className="ds-row">
            <span className="ds-row-name">{pageName(page.report?.url ?? page.url)}</span>
            {page.report ? <span className="ds-row-detail">{page.report.top.length ? `ยังไม่ผ่าน: ${topOf(page.report)[0].name}` : "ไม่พบเรื่องที่ต้องแก้"}{page.report.truncated ? " · ตรวจเฉพาะ 2 MB แรก" : ""}</span> : page.error || page.same ? <span className="ds-row-detail">{page.error ?? SAME_PAGE}</span> : null}
            {page.report ? <span className="ds-row-value"><Pill tone={meterTone(page.report.score)}>{page.report.score} / 100</Pill></span> : page.error ? <span className="ds-row-value"><Pill tone="grey">ไม่มีคะแนน</Pill></span> : null}
          </li>
        ))}
      </ul>
      {site && !failed ? null : (
        <div className="ds-actions sc-noprint" style={{ marginTop: 16 }}>
          <button type="button" className={`ds-button${busy ? " sc-button-busy" : ""}`} aria-disabled={busy} onClick={run}>{busy ? "กำลังตรวจ…" : site ? `ลองหน้าที่ไม่มีคะแนนอีกครั้ง (${failed})` : `ตรวจอีก ${urls.length} หน้า`}</button>
        </div>
      )}
      <p className="ds-sr" role="status">{busy ? `กำลังตรวจอีก ${failed || urls.length} หน้า อาจใช้เวลาถึง 15 วินาที` : site ? `ตรวจเสร็จแล้ว ได้คะแนน ${reports.length - 1} หน้า` : ""}</p>
      {repeated.length && site ? (
        <>
          <div className="ds-panel-head" style={{ marginTop: 24 }}><div><h3 className="sc-sub">เจอซ้ำหลายหน้า แก้ครั้งเดียวได้หลายหน้า</h3><p>นับจาก {counted} หน้าที่ตรวจได้{counted < reports.length ? "ครบทั้งหน้า" : ""}</p></div></div>
          <ol className="sc-top">
            {repeated.slice(0, 5).map(({ item, pages }) => <li key={item.id}><strong>{item.name}</strong><span>{item.fix}</span><span className="sc-why">เจอ {pages} จาก {counted} หน้า</span></li>)}
          </ol>
        </>
      ) : null}
    </section>
  );
}
