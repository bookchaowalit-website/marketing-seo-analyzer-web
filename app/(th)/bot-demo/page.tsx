"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pill, TOP_HEIGHT_SCRIPT } from "@/components/dashboard-shell";
import { HANDOVER, MAX_ANSWER, MAX_ASK, MAX_QA, PERSON, REASON, SAMPLE, TESTS, answer, runTests, type PersonReason, type Qa, type TestResult } from "@/lib/bot-demo";

type Message = { id: number; from: "customer" | "bot"; text: string };
type Waiting = { id: number; ask: string; reason: PersonReason };

const reply = (id: number, ask: string, list: readonly Qa[]) => {
  const result = answer(ask, list);
  const text = result.kind === "answer" ? result.qa.answer : HANDOVER[result.reason];
  return { result, messages: [{ id, from: "customer", text: ask }, { id: id + 1, from: "bot", text }] satisfies Message[] };
};
const HELLO: Message = { id: 0, from: "bot", text: "สวัสดีครับ ร้านขนมตัวอย่าง ถามเรื่องเมนู ราคา การสั่ง หรือการส่งได้เลยครับ" };
/** The page opens on one answer and one hand-over, so both can be seen before typing. */
const FIRST = ["ค่าส่งกี่บาทคะ", "ลูกแพ้ถั่ว กินคุกกี้ได้ไหม"];
const START: readonly Message[] = [HELLO, ...FIRST.flatMap((ask, i) => reply(1 + i * 2, ask, SAMPLE).messages)];
const START_WAITING: readonly Waiting[] = [{ id: 3, ask: FIRST[1], reason: "sensitive" }];
const START_OPEN = "fee";
const TRY = ["สั่งเค้กล่วงหน้ากี่วัน", "จ่ายพร้อมเพย์ได้ไหม", "ขอคุยกับแอดมิน", "มีสาขาที่เชียงใหม่ไหม"];

export default function BotDemo() {
  const [list, setList] = useState<readonly Qa[]>(SAMPLE);
  const [log, setLog] = useState<readonly Message[]>(START);
  const [waiting, setWaiting] = useState<readonly Waiting[]>(START_WAITING);
  const [open, setOpen] = useState(START_OPEN);
  const [used, setUsed] = useState<string | null>(null);
  const [ask, setAsk] = useState("");
  const [fresh, setFresh] = useState({ question: "", answer: "" });
  const [note, setNote] = useState("");
  const [results, setResults] = useState<readonly TestResult[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const next = useRef(5);

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [log]);

  const current = list.find((qa) => qa.id === open) ?? list[0];
  const passed = results?.filter((row) => row.pass).length ?? 0;
  const nameOf = (id: string) => (id === PERSON ? "ส่งให้คน" : list.find((qa) => qa.id === id)?.question ?? id);

  const send = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const id = next.current;
    const { result, messages } = reply(id, clean, list);
    next.current += 2;
    setLog((old) => [...old, ...messages]);
    setAsk("");
    if (result.kind === "answer") {
      setOpen(result.qa.id);
      setUsed(result.qa.id);
    } else {
      setUsed(null);
      setWaiting((old) => [{ id, ask: clean, reason: result.reason }, ...old]);
    }
  };
  const edit = (text: string) => {
    setList((old) => old.map((qa) => (qa.id === current.id ? { ...qa, answer: text } : qa)));
    setUsed(null);
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    const question = fresh.question.trim();
    const text = fresh.answer.trim();
    if (!question || !text) {
      setNote("ใส่ทั้งคำถามและคำตอบก่อน");
      return;
    }
    const id = `own-${next.current++}`;
    setList((old) => [...old, { id, question, asks: [], answer: text }]);
    setOpen(id);
    setUsed(null);
    setResults(null);
    setFresh({ question: "", answer: "" });
    setNote(`เพิ่มแล้ว ลองพิมพ์ถามว่า “${question}”`);
  };
  const reset = () => {
    setList(SAMPLE);
    setLog(START);
    setWaiting(START_WAITING);
    setOpen(START_OPEN);
    setUsed(null);
    setResults(null);
    setNote("");
  };

  return (
    <div className="ds">
      <a className="ds-skip" href="#main">ข้ามไปเนื้อหา</a>
      {/* Not DashTop and DashFoot: their links reach our contact page, and this page is sent inside marketplace chats. */}
      <header className="ds-top">
        <script dangerouslySetInnerHTML={{ __html: TOP_HEIGHT_SCRIPT }} />
        <div className="ds-brand">ลองบอทตอบแชต<small>ร้านสมมติ</small></div>
      </header>
      <main id="main" tabIndex={-1} className="ds-main">
        <div className="ds-head">
          <div>
            <h1><span>ถามบอทได้เลย</span> <span>เหมือนลูกค้าถามร้าน</span></h1>
            <p>บอทส่งเฉพาะคำตอบที่ร้านอนุมัติ ถ้าไม่แน่ใจจะส่งต่อให้คน</p>
          </div>
        </div>

        <div className="ds-grid">
          <section className="ds-panel" aria-labelledby="chat-heading">
            <div className="ds-panel-head">
              <h2 id="chat-heading">แชตกับร้าน</h2>
              <button type="button" className="ds-plain" onClick={reset}>เริ่มใหม่</button>
            </div>
            <div ref={box} className="bd-log" role="log" aria-label="ข้อความในแชต" tabIndex={0}>
              {log.map((message) => (
                <p key={message.id} className={`bd-msg bd-${message.from}`}><span className="ds-sr">{message.from === "bot" ? "บอท: " : "ลูกค้า: "}</span>{message.text}</p>
              ))}
            </div>
            {/* The fields have ids, not names: if the script has not loaded, the browser sends no typed text anywhere. */}
            <form className="bd-send" onSubmit={(event) => { event.preventDefault(); send(ask); }}>
              <label className="ds-field">พิมพ์คำถาม
                <input className="ds-input" id="bot-ask" autoComplete="off" maxLength={MAX_ASK} value={ask} onChange={(event) => setAsk(event.target.value)} placeholder="เช่น เค้กเก็บได้กี่วัน" />
              </label>
              <button type="submit" className="ds-button">ส่ง</button>
            </form>
            <ul className="bd-try" aria-label="คำถามให้ลอง">
              {TRY.map((text) => <li key={text}><button type="button" className="ds-plain" onClick={() => send(text)}>{text}</button></li>)}
            </ul>
          </section>

          <section className="ds-panel" aria-labelledby="owner-heading">
            <div className="ds-panel-head">
              <h2 id="owner-heading">ฝั่งร้าน</h2>
              <Pill tone="grey">{`${list.length} คำถาม`}</Pill>
            </div>
            <label className="ds-field">คำถามที่บอทตอบได้
              <select className="ds-input" name="question" value={current.id} onChange={(event) => { setOpen(event.target.value); setUsed(null); }}>
                {list.map((qa) => <option key={qa.id} value={qa.id}>{qa.question}</option>)}
              </select>
            </label>
            <label className="ds-field bd-gap">คำตอบ แก้แล้วลองถามใหม่ได้
              <textarea className="ds-input" name="answer" rows={4} maxLength={MAX_ANSWER} value={current.answer} onChange={(event) => edit(event.target.value)} />
            </label>
            <p className="bd-used" role="status">{used ? "บอทเพิ่งใช้คำตอบนี้" : ""}</p>

            <h3>รอให้คนตอบ</h3>
            {waiting.length ? (
              <ul className="bd-wait">{waiting.map((item) => <li key={item.id}><span>{item.ask}</span><Pill tone="amber">{REASON[item.reason]}</Pill></li>)}</ul>
            ) : <p className="ds-note">ยังไม่มี ลองถามเรื่องที่ร้านไม่ได้เตรียมคำตอบไว้</p>}
          </section>
        </div>

        <section className="ds-panel" aria-labelledby="own-heading">
          <div className="ds-panel-head"><div><h2 id="own-heading">ใส่คำถามของร้านคุณ</h2><p>เพิ่มสัก 2–3 ข้อ แล้วกลับไปถามในแชต</p></div></div>
          <form className="bd-own" onSubmit={add}>
            <label className="ds-field">คำถามที่ลูกค้าถามบ่อย<input className="ds-input" id="bot-own-question" autoComplete="off" maxLength={MAX_ASK} value={fresh.question} onChange={(event) => setFresh({ ...fresh, question: event.target.value })} placeholder="เช่น มีหน้าร้านไหม" /></label>
            <label className="ds-field">คำตอบของร้าน<input className="ds-input" id="bot-own-answer" autoComplete="off" maxLength={MAX_ANSWER} value={fresh.answer} onChange={(event) => setFresh({ ...fresh, answer: event.target.value })} placeholder="เช่น มีครับ อยู่ชั้น 2" /></label>
            <button type="submit" className="ds-button" disabled={list.length >= MAX_QA}>เพิ่ม</button>
          </form>
          <p className="bd-used" role="status">{list.length >= MAX_QA ? `ครบ ${MAX_QA} คำถามแล้ว` : note}</p>
        </section>

        <section className="ds-panel" aria-labelledby="test-heading">
          <div className="ds-panel-head">
            <div><h2 id="test-heading">ทดสอบ {TESTS.length} คำถามก่อนส่งงาน</h2><p>รวมคำถามที่บอทต้องไม่ตอบเอง</p></div>
            <button type="button" className="ds-button" onClick={() => setResults(runTests(list))}>{results ? "ทดสอบอีกครั้ง" : "เริ่มทดสอบ"}</button>
          </div>
          <p className="bd-used" role="status">{results ? `ถูก ${passed} จาก ${results.length} คำถาม` : ""}</p>
          {results ? (
            <ul className="bd-tests">
              {results.map((row) => (
                <li key={row.ask}><span><strong>{row.ask}</strong><span className="bd-got">{row.pass ? nameOf(row.got) : `ได้ “${nameOf(row.got)}” ควรเป็น “${nameOf(row.want)}”`}</span></span><Pill tone={row.pass ? "green" : "red"}>{row.pass ? "ถูก" : "ผิด"}</Pill></li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="ds-panel" aria-labelledby="real-heading">
          <div className="ds-panel-head"><h2 id="real-heading">งานจริงต่างจากตัวอย่างตรงไหน</h2></div>
          <ul className="bd-facts">
            <li>ใช้คำถามและคำตอบของร้านคุณ ไม่เกิน {MAX_QA} ข้อ และคุณตรวจทุกคำตอบก่อนเปิดใช้</li>
            <li>ต่อกับ 1 ช่องทาง เช่น LINE OA, Facebook หรือหน้าเว็บ</li>
            <li>เลือกได้ว่าเรื่องไหนต้องให้คนตอบเสมอ เช่น แพ้อาหาร หรือขอเงินคืน</li>
            <li>บอทอาจจับคำถามผิดได้ จึงต้องทดสอบก่อนส่ง และดูคำถามที่ค้างเป็นประจำ</li>
          </ul>
          <p className="ds-callout bd-gap"><strong>อยากได้แบบนี้ให้ร้านคุณ</strong><span>กลับไปที่แชตที่คุณได้ลิงก์นี้ แล้วส่งคำถามที่ลูกค้าถามบ่อย 5 ข้อมาได้เลย</span></p>
        </section>

        <p className="ds-note">ร้านและคำตอบในหน้านี้เป็นตัวอย่าง ไม่ใช่ร้านจริง ข้อความที่พิมพ์ประมวลผลในเครื่องของคุณ ไม่ถูกส่งออกไปและไม่ถูกเก็บ ตัวอย่างนี้จับคู่คำถาม ไม่ได้ใช้ AI แต่งคำตอบ</p>
      </main>
    </div>
  );
}
