"use client";

import { useState } from "react";
import { Pill, Stat, type Tone } from "@/components/dashboard-shell";
import { ThaiFoot, ThaiTop } from "@/components/thai-frame";
import { CONTACT } from "@/lib/site";
import { ASSUMPTIONS, EMPTY, FIELDS, FIELD_IDS, baht, orderProfit, type FieldId } from "@/lib/order-profit";

const STATE: Record<"profit" | "even" | "loss", { title: string; tone: Tone; label: string }> = {
  profit: { title: "ออเดอร์นี้ยังเหลือเงิน", tone: "green", label: "เหลือ" },
  even: { title: "เท่าทุน ไม่เหลือเงิน", tone: "amber", label: "เท่าทุน" },
  loss: { title: "ออเดอร์นี้ขาดทุน", tone: "red", label: "ขาดทุน" },
};
const ASK = "ใส่ตัวเลขให้ครบ แล้วผลจะขึ้นตรงนี้";

export default function OrderProfit() {
  // Kept in this component only: no storage, no address, no request.
  const [values, setValues] = useState(EMPTY);
  const { errors, missing, order } = orderProfit(values);
  const state = order ? STATE[order.state] : null;
  const started = missing.length < FIELD_IDS.length;
  const short = order ? `${order.state === "loss" ? "ขาดทุน" : "เหลือ"} ${baht(Math.abs(order.left))} บาทต่อออเดอร์` : "";
  const most = order?.biggest.map((item) => item.name).join(" และ ");

  const field = (id: FieldId) => (
    <label key={id} className="ds-field">{FIELDS[id]}
      <input className="ds-input" name={id} inputMode="decimal" autoComplete="off" maxLength={14} value={values[id]} onChange={(event) => setValues({ ...values, [id]: event.target.value })} aria-required="true" aria-invalid={errors[id] ? true : undefined} aria-describedby={errors[id] ? `${id}-error` : undefined} />
      {errors[id] ? <span id={`${id}-error`} className="op-field-error" role="alert">{errors[id]}</span> : null}
    </label>
  );

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
      <ThaiTop name="เงินเหลือต่อออเดอร์" />
      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1><span>ขาย 1 ออเดอร์</span> <span>เหลือเงินเท่าไร</span></h1>
            <p>สำหรับร้านบนมาร์เก็ตเพลส ใส่ตัวเลขของร้านคุณ 6 ช่อง แล้วดูว่าเหลือเท่าไร และอะไรกินเงินมากที่สุด</p>
          </div>
        </div>

        <div className="ds-grid">
          {/* Not a <form>: pressing Enter must never put the figures in the address. */}
          <section className="ds-panel lc-form" aria-labelledby="form-heading">
            <div className="ds-panel-head">
              <h2 id="form-heading">ตัวเลขของ 1 ออเดอร์</h2>
              <button type="button" className="ds-plain" onClick={() => setValues(EMPTY)}>ล้างตัวเลข</button>
            </div>
            <div className="op-fields">{FIELD_IDS.map(field)}</div>
            <p className="ds-note">ช่องไหนไม่มีค่าใช้จ่าย ให้ใส่ 0 ส่วนค่าที่แพลตฟอร์มหัก ให้รวมทุกค่าที่ถูกหักตามใบสรุปยอดของร้านคุณ</p>
            <p className="lc-missing" role="status">{started && missing.length ? `ใส่ให้ครบก่อน: ${missing.map((id) => FIELDS[id]).join(", ")}` : ""}</p>
            {/* In one column the result sits below this form: show the figure here, and jump (and move focus) down to it. */}
            <a className="lc-bar" href="#result-heading"><span>{short || "ยังไม่มีผล"}</span><strong>ดูผล</strong></a>
          </section>

          <section className="ds-panel" aria-labelledby="result-heading">
            <div className="ds-panel-head">
              <h2 id="result-heading" tabIndex={-1}>{state ? state.title : ASK}</h2>
              {state ? <Pill tone={state.tone}>{state.label}</Pill> : null}
            </div>
            <p className="ds-sr" role="status">{order ? `${short}${most ? ` ค่าใช้จ่ายที่มากที่สุดคือ ${most}` : ""}` : ""}</p>
            {order ? (
              <>
                <ul className="ds-stats" aria-label="สรุปต่อออเดอร์">
                  <Stat label="เงินเหลือต่อออเดอร์" value={baht(order.left)} unit="บาท" note="เฉลี่ยรวมออเดอร์ที่ตีกลับแล้ว" />
                  {order.biggest.length ? <Stat label="กินเงินมากที่สุด" value={baht(order.biggest[0].baht)} unit="บาท" note={most} /> : null}
                </ul>
                <table className="op-costs">
                  <caption>หักอะไรไปบ้าง (บาทต่อออเดอร์)</caption>
                  <tbody>
                    {[...order.costs].sort((a, b) => b.baht - a.baht).map((item) => {
                      const top = order.biggest.some(({ id }) => id === item.id);
                      return (
                        <tr key={item.id} data-most={top || undefined}>
                          <th scope="row">{item.name}{top ? <span>มากที่สุด</span> : null}</th>
                          <td>{baht(item.baht)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            ) : (
              <p className="ds-callout"><strong>ต้องใส่ครบทุกช่อง</strong><span>ถ้านับช่องว่างเป็น 0 ผลจะดูดีเกินจริง</span></p>
            )}
          </section>
        </div>

        <section className="ds-panel" aria-labelledby="rules-heading">
          <div className="ds-panel-head"><h2 id="rules-heading">คิดเรื่องตีกลับอย่างไร</h2></div>
          <ul className="lc-facts">{ASSUMPTIONS.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>

        <section className="ds-panel sc-noprint" aria-labelledby="help-heading">
          <div className="ds-panel-head"><div><h2 id="help-heading">อยากให้ช่วยดูร้าน</h2><p>เล่าให้ฟังได้ว่าขายอะไร และติดตรงไหน</p></div></div>
          <div className="ds-actions">
            <a className="ds-button" href={CONTACT}>ติดต่อคุยกัน</a>
          </div>
        </section>

        <p className="ds-note">ตัวเลขคิดในเครื่องของคุณ ไม่ถูกส่งออกไปและไม่ถูกเก็บ เป็นการคำนวณคร่าว ๆ จากตัวเลขที่คุณใส่ ไม่ใช่คำแนะนำด้านภาษีหรือบัญชี ยังไม่รวมภาษีและค่าใช้จ่ายอื่นของร้าน</p>
      </main>
      <ThaiFoot />
    </div>
  );
}
