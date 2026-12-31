"use client";

import { useState } from "react";
import { Pill, Stat } from "@/components/dashboard-shell";
import { ThaiFoot, ThaiTop } from "@/components/thai-frame";
import { EMPTY, FIELDS, FIELD_IDS, MAX_BAHT, checkProfit, money, titleOf, topLine, type FieldId, type Values } from "@/lib/profit-check";
import { CONTACT } from "@/lib/site";

export default function ProfitCheck() {
  const [values, setValues] = useState<Values>(EMPTY);
  const { bad, missing, profit } = checkProfit(values);
  const title = titleOf(profit);
  const started = missing.length < FIELD_IDS.length;

  // The fields have ids, not names, and there is no form: the browser has nothing to send, even before the script loads.
  const field = (id: FieldId) => {
    const wrong = bad.includes(id);
    return (
      <label key={id} className="ds-field">{FIELDS[id].label}
        <input className="ds-input" id={`profit-${id}`} inputMode="decimal" autoComplete="off" maxLength={13} value={values[id]} onChange={(event) => setValues({ ...values, [id]: event.target.value })} aria-invalid={wrong || undefined} aria-describedby={wrong ? "number-error" : undefined} />
      </label>
    );
  };

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
      <ThaiTop name="กำไรต่อออเดอร์" />
      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1><span>ขายได้ 1 ออเดอร์</span> <span>เหลือเงินกี่บาท</span></h1>
            <p>ใส่ตัวเลขของร้านคุณ แล้วดูว่าเหลือเท่าไร และอะไรกินเงินมากที่สุด</p>
          </div>
        </div>

        <div className="ds-grid">
          <section className="ds-panel lc-form" aria-labelledby="form-heading">
            <div className="ds-panel-head">
              <div><h2 id="form-heading">ตัวเลขต่อ 1 ออเดอร์</h2><p>ช่องที่ไม่มีค่าใช้จ่าย ให้ใส่ 0</p></div>
              {started ? <button type="button" className="ds-plain" onClick={() => setValues(EMPTY)}>ล้างตัวเลข</button> : null}
            </div>
            <div className="lc-fields">
              {FIELD_IDS.map(field)}
              <p className="ds-note lc-hint">ค่าธรรมเนียมแพลตฟอร์ม ให้รวมทุกรายการที่ถูกหัก แล้วคิดเป็น % ของราคาขาย ดูได้จากรายการหักเงินของออเดอร์จริงในระบบผู้ขาย</p>
            </div>
            {bad.length ? <p id="number-error" className="sc-error" role="alert">แก้ช่องนี้ก่อน: {bad.map((id) => FIELDS[id].label).join(", ")} ใส่เป็นตัวเลข เช่น 1200 หรือ 7.5 จำนวนเงินไม่เกิน {money(MAX_BAHT)} และ % ไม่เกิน 100</p> : null}
            <p className="lc-missing" role="status">{started && missing.length ? `ยังไม่ได้ใส่: ${missing.map((id) => FIELDS[id].label).join(", ")}` : ""}</p>
            {/* In one column the result sits below this form. */}
            <a className="lc-bar" href="#result-heading" style={{ marginTop: 20 }}><span>{title}</span><strong>ดูผล</strong></a>
          </section>

          <section className="ds-panel" aria-labelledby="result-heading">
            <div className="ds-panel-head">
              <h2 id="result-heading" tabIndex={-1}>{title}</h2>
              {profit ? <Pill tone={profit.left > 0 ? "green" : profit.left < 0 ? "red" : "amber"}>{profit.left > 0 ? "มีกำไร" : profit.left < 0 ? "ขาดทุน" : "เท่าทุน"}</Pill> : null}
            </div>
            <p className="ds-sr" role="status">{profit ? `${title} ${topLine(profit)}` : ""}</p>
            {profit ? (
              <>
                <ul className="ds-stats" aria-label="สรุปต่อออเดอร์">
                  <Stat label="เงินที่เหลือ" value={money(profit.left)} unit="บาท" note={profit.margin === null ? "ราคาขายเป็น 0 จึงคิดเป็น % ไม่ได้" : `${profit.margin}% ของราคาขาย`} />
                  <Stat label="ยอดขายหลังหักคืน" value={money(profit.income)} unit="บาท" note="เฉลี่ยต่อออเดอร์" />
                </ul>
                <p className="sc-sub" style={{ margin: "20px 0 12px" }}>{topLine(profit)}</p>
                <ul className="sc-groups" aria-label="ต้นทุนเฉลี่ยต่อออเดอร์ จากมากไปน้อย">
                  {profit.costs.map((cost) => (
                    <li key={cost.id}><span>{cost.name}</span><span>{money(cost.baht)} บาท</span><span className="ds-meter" data-tone="grey" aria-hidden="true"><span style={{ width: `${cost.share}%` }} /></span><small>{cost.share}% ของต้นทุนทั้งหมด</small></li>
                  ))}
                </ul>
                {profit.returnLoss > 0 ? <p className="ds-callout"><strong>การคืนสินค้าทำให้เหลือน้อยลง {money(profit.returnLoss)} บาทต่อออเดอร์</strong><span>เทียบกับตอนที่ไม่มีใครคืนเลย</span></p> : null}
              </>
            ) : <p className="ds-note">ใส่ครบ {FIELD_IDS.length} ช่องแล้ว จะเห็นเงินที่เหลือต่อออเดอร์ และต้นทุนเรียงจากมากไปน้อย</p>}
          </section>
        </div>

        <section className="ds-panel" aria-labelledby="rules-heading">
          <div className="ds-panel-head"><h2 id="rules-heading">วิธีคิด</h2></div>
          <ul className="lc-facts">
            <li>เงินที่เหลือ = ยอดขายหลังหักคืน ลบต้นทุนสินค้า ค่าธรรมเนียม ค่าโฆษณา ค่าแพ็กและค่าส่ง</li>
            <li>ผลเป็นค่าเฉลี่ย ถ้าคืน 10% แปลว่า 10 ใน 100 ออเดอร์ไม่ได้เงินค่าสินค้า</li>
            <li>ออเดอร์ที่ถูกคืน คิดว่าคืนเงินลูกค้าเต็มจำนวน ได้ค่าธรรมเนียมคืน และนำสินค้ากลับมาขายใหม่ได้ แต่เสียค่าโฆษณา ค่าแพ็กและค่าส่งไปแล้ว</li>
            <li>ถ้าของคืนเสียหาย ร้านต้องจ่ายค่าส่งกลับ หรือแพลตฟอร์มไม่คืนค่าธรรมเนียม เงินที่เหลือจริงจะน้อยกว่านี้</li>
            <li>ยังไม่รวมภาษี ค่าแรง ค่าเช่า และค่าใช้จ่ายประจำอื่น</li>
          </ul>
        </section>

        <section className="ds-panel sc-noprint" aria-labelledby="help-heading">
          <div className="ds-panel-head"><div><h2 id="help-heading">มีคำถามเรื่องหน้านี้</h2><p>ตัวเลขที่ใส่ไว้จะไม่ถูกส่งไปด้วย</p></div></div>
          <div className="ds-actions"><a className="ds-button" href={CONTACT}>ติดต่อ</a></div>
        </section>

        <p className="ds-note">ตัวเลขคิดในเครื่องของคุณ ไม่ถูกส่งออกไปและไม่ถูกเก็บ ผลเป็นการประมาณจากตัวเลขที่คุณใส่ ไม่ใช่คำแนะนำด้านภาษีหรือบัญชี</p>
      </main>
      <ThaiFoot />
    </div>
  );
}
