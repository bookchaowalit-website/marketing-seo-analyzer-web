"use client";

import { useEffect, useRef, useState } from "react";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { SALES_EVENTS, trackSales } from "@/lib/analytics";
import { Pill, Segmented, Stat, type Tone } from "@/components/dashboard-shell";
import { ThaiFoot, ThaiTop } from "@/components/thai-frame";
import { CONTACT } from "@/lib/site";
import { ASSUMES, CHECKED_ON, DAYS, EMPTY, FIELDS, FREE_MESSAGES, MAX_COUNT, REGISTER_NEWS_URL, REGISTER_URL, SAMPLE, SOURCE_URL, TITLE, UNLIMITED_BAHT, USES, checkLine, fieldsOf, formatLineReport, steps, type Answers, type FieldId, type Mode, type UseId, type Verdict } from "@/lib/line-check";

const BADGE: Record<Verdict, { tone: Tone; label: string } | null> = {
  ask: null,
  none: { tone: "green", label: "ไม่กระทบ" },
  free: { tone: "green", label: "ฟรี" },
  near: { tone: "amber", label: "ใกล้เต็ม" },
  over: { tone: "red", label: "เกิน" },
};
const MODES: readonly { id: Mode; label: string }[] = [{ id: "estimate", label: "ช่วยประมาณ" }, { id: "known", label: "รู้ตัวเลขแล้ว" }];
/** Steps in view before the rest folds away. */
const FIRST = 3;
const n = (value: number) => value.toLocaleString("en-US");

export default function LineCheck() {
  const [answers, setAnswers] = useState<Answers>(SAMPLE);
  /** Fields the visitor has not changed since the sample was loaded. */
  const [untouched, setUntouched] = useState<FieldId[]>(fieldsOf(SAMPLE.mode));
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  // Still a sample while one of its figures is part of the result.
  const sample = fieldsOf(answers.mode).some((id) => untouched.includes(id) && answers.values[id] !== "");
  const result = checkLine(answers);
  const badge = BADGE[result.verdict];
  const counted = badge !== null && result.verdict !== "none";
  const text = formatLineReport(result, sample);
  // The result follows the typing, so a finished check counts once per visit: every figure filled in and valid, none from the sample.
  const finished = badge !== null && !sample && result.bad.length === 0;
  const checked = useRef(false);
  useEffect(() => {
    if (!finished || checked.current) return;
    checked.current = trackSales(SALES_EVENTS.check, "line-check");
  }, [finished, answers]);
  const todo = steps(result);

  const change = (next: Answers, stillSample = untouched) => {
    setAnswers(next);
    setUntouched(stillSample);
    setCopied("idle");
  };
  const toggle = (id: UseId) => change({ ...answers, uses: answers.uses.includes(id) ? answers.uses.filter((use) => use !== id) : [...answers.uses, id] });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };
  const field = (id: FieldId) => {
    const bad = result.bad.includes(id);
    return (
      <label key={id} className="ds-field">{FIELDS[id]}
        <input className="ds-input" name={id} inputMode="numeric" autoComplete="off" maxLength={12} value={answers.values[id]} onChange={(event) => change({ ...answers, values: { ...answers.values, [id]: event.target.value } }, untouched.filter((item) => item !== id))} placeholder="0" aria-invalid={bad || undefined} aria-describedby={bad ? "number-error" : undefined} />
      </label>
    );
  };

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
      <ThaiTop name="เช็กบอท LINE" />
      <AnalyticsConsent page="line-check" />
      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1><span>บอท LINE ของคุณ</span> <span>ต้องจ่ายเพิ่มไหม</span></h1>
            <p>ตั้งแต่ 1 ก.พ. 2027 (2570) ข้อความที่บอทตอบกลับ ฟรีเดือนละ {n(FREE_MESSAGES)} ข้อความ</p>
          </div>
        </div>

        <div className="ds-grid">
          <section className="ds-panel lc-form" aria-labelledby="form-heading">
            <div className="ds-panel-head">
              <h2 id="form-heading">ร้านคุณใช้อย่างไร {sample ? <Pill tone="grey">ตัวเลขตัวอย่าง</Pill> : null}</h2>
              <button type="button" className="ds-plain" onClick={() => (sample ? change(EMPTY, []) : change(SAMPLE, fieldsOf(SAMPLE.mode)))}>{sample ? "ล้างแล้วใส่ของร้านคุณ" : "ดูตัวอย่าง"}</button>
            </div>
            <fieldset className="lc-set">
              <legend>1. อะไรตอบลูกค้าใน LINE ของคุณ</legend>
              {USES.map((use) => (
                <label key={use.id} className="lc-use">
                  <input type="checkbox" name="uses" value={use.id} checked={answers.uses.includes(use.id)} onChange={() => toggle(use.id)} />{use.name}
                </label>
              ))}
            </fieldset>
            <fieldset className="lc-set">
              <legend>2. ตอบกลับมากแค่ไหน</legend>
              <Segmented label="วิธีใส่ตัวเลข" options={MODES} value={answers.mode} onChange={(mode) => change({ ...answers, mode })} />
              {answers.mode === "known" ? (
                <div className="lc-fields">{field("known")}</div>
              ) : (
                <div className="lc-fields">
                  <h3>แชทส่วนตัว</h3>{field("people")}{field("replies")}
                  <h3>แชทกลุ่ม (ไม่มีให้เว้นว่าง)</h3>{field("groups")}{field("members")}{field("groupReplies")}
                  <p className="ds-note lc-hint">ถ้าแต่ละกลุ่มไม่เท่ากัน ใส่ตัวเลขของกลุ่มที่คนเยอะและบอทตอบบ่อยที่สุด ผลจะได้ไม่ต่ำเกินจริง</p>
                </div>
              )}
              {result.bad.length ? <p id="number-error" className="sc-error" role="alert">ใส่เป็นจำนวนเต็ม ไม่เกิน {n(MAX_COUNT)} เช่น 1200</p> : null}
              <p className="lc-missing" role="status">{result.missing.length ? `ใส่ให้ครบก่อน: ${result.missing.map((id) => FIELDS[id]).join(", ")}` : ""}</p>
            </fieldset>
            {/* In one column the result sits below this form: show its figures here, and jump (and move focus) down to it. */}
            <a className="lc-bar" href="#result-heading"><span>{counted ? <><b>{n(result.total)}</b> ข้อความต่อเดือน <b>{n(result.baht)}</b> บาท</> : TITLE[result.verdict]}</span><strong>ดูผล</strong></a>
          </section>

          <section className="ds-panel" aria-labelledby="result-heading">
            <div className="ds-panel-head">
              <h2 id="result-heading" tabIndex={-1}>{TITLE[result.verdict]}</h2>
              {badge ? <span>{sample ? <Pill tone="grey">ตัวอย่าง</Pill> : null} <Pill tone={badge.tone}>{badge.label}</Pill></span> : null}
            </div>
            <p className="ds-sr" role="status">{TITLE[result.verdict]}{counted ? ` ${n(result.total)} ข้อความต่อเดือน ค่าใช้จ่าย ${n(result.baht)} บาท` : ""}</p>
            {counted ? (
              <ul className="ds-stats" aria-label="สรุปต่อเดือน">
                <Stat label="ข้อความต่อเดือน" value={n(result.total)} note={answers.mode === "known" ? "ตามที่ใส่" : `แชทส่วนตัว ${n(result.direct)} กลุ่ม ${n(result.group)}`} />
                <Stat label="ค่า Reply API" value={n(result.baht)} unit="บาท" note={result.excess ? `เกินส่วนฟรี ${n(result.excess)} ข้อความ` : `เหลือส่วนฟรี ${n(FREE_MESSAGES - result.total)} ข้อความ`} />
              </ul>
            ) : null}
            {badge ? (
              <>
                {counted ? <p className="ds-note lc-assumes">{ASSUMES}</p> : null}
                <ol className="sc-top" aria-label="สิ่งที่ควรทำ" style={{ marginTop: 20 }}>{todo.slice(0, FIRST).map((step) => <li key={step}><span>{step}</span></li>)}</ol>
                {todo.length > FIRST ? (
                  <details className="lc-more">
                    <summary>ดูวิธีที่เหลืออีก {todo.length - FIRST} ข้อ</summary>
                    <ol className="sc-top" start={FIRST + 1} style={{ counterReset: `fix ${FIRST}` }}>{todo.slice(FIRST).map((step) => <li key={step}><span>{step}</span></li>)}</ol>
                  </details>
                ) : null}
                <div className="ds-actions sc-noprint" style={{ marginTop: 20 }}>
                  <button type="button" className="ds-button" onClick={copy}>{copied === "done" ? "คัดลอกแล้ว" : "คัดลอกผล"}</button>
                  {counted ? <a className="sc-link" href={REGISTER_URL}>ลงทะเบียนเอง (ไม่มีเอเจนซี)</a> : null}
                  <span className="ds-sr" role="status">{copied === "done" ? "คัดลอกผลแล้ว" : ""}</span>
                </div>
                {copied === "failed" ? <label className="ds-field" style={{ marginTop: 12 }}>คัดลอกให้ไม่ได้ เลือกข้อความแล้วคัดลอกเอง<textarea className="ds-input" readOnly value={text} /></label> : null}
              </>
            ) : (
              <p className="ds-callout"><strong>ไม่แน่ใจว่าใช้อะไรอยู่</strong><span>ถ้ามีคนทำบอทหรือระบบแชทให้ ลองถามเขาว่า “ใช้ Reply API หรือเปล่า” ถ้าตั้งข้อความเองใน LINE OA Manager อย่างเดียว ให้เลือกข้อสุดท้าย</span></p>
            )}
          </section>
        </div>

        <section className="ds-panel" aria-labelledby="rules-heading">
          <div className="ds-panel-head"><h2 id="rules-heading">กติกาที่ใช้คิด</h2></div>
          <ul className="lc-facts">
            <li>ตอบในแชทส่วนตัว 1 ครั้ง นับ 1 ข้อความ</li>
            <li>ตอบในกลุ่ม 1 ครั้ง นับเท่าจำนวนสมาชิก กลุ่ม 10 คน ตอบ 3 ครั้ง นับ 30 ข้อความ</li>
            <li>เกิน {n(FREE_MESSAGES)} ข้อความ ใช้แพ็กเกจไม่จำกัด {n(UNLIMITED_BAHT)} บาทต่อเดือน</li>
            <li>ผู้ที่ใช้ Reply API ต้องลงทะเบียนทุกราย แม้อยู่ในส่วนฟรี LINE เปิดให้ลงทะเบียนแล้วเมื่อ 21 ธ.ค. 2026</li>
          </ul>
          <p className="ds-note"><a href={SOURCE_URL}>ประกาศราคาของ LINE</a><a href={REGISTER_NEWS_URL}>ขั้นตอนลงทะเบียน</a>ตรวจล่าสุด {CHECKED_ON}</p>
        </section>

        <section className="ds-panel sc-noprint" aria-labelledby="help-heading">
          <div className="ds-panel-head"><div><h2 id="help-heading">อยากให้ช่วยดูบอท</h2><p>คัดลอกผลแล้วส่งมาได้ ผมช่วยดูว่าข้อความไหนลดได้ และเล่าให้ฟังก่อนว่าต้องทำอะไรบ้าง</p></div></div>
          <div className="ds-actions">
            <a className="ds-button" href={CONTACT} onClick={() => trackSales(SALES_EVENTS.contact, "line-check")}>ส่งผลมาคุย</a>
          </div>
        </section>

        <p className="ds-note">ตัวเลขคิดในเครื่องของคุณ ไม่ถูกส่งออกไปและไม่ถูกเก็บ การประมาณคิดเดือนละ {DAYS} วัน ราคายังไม่รวมค่าบรอดแคสต์และค่าระบบบอทที่ใช้อยู่ หน้านี้ไม่ใช่ของ LINE และไม่ได้รับการรับรองจาก LINE</p>
      </main>
      <ThaiFoot />
    </div>
  );
}
