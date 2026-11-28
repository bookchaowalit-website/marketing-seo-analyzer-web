# 01 — Business process (As-Is / To-Be)

seo-analyzer คือเครื่องมือตรวจ SEO พื้นฐานหกข้อ (title, ความยาว title, meta description, h1, alt ของรูป, ลิงก์) จาก HTML ที่ผู้ใช้วางเอง ไม่ crawl หรือดึง URL และไม่เก็บรายงาน ผู้ใช้คือผู้เยี่ยมชม portfolio ที่อยากตรวจ snapshot ของหน้าอย่างเร็ว

Last reviewed: 2026-11-28 · commit `63984c8`

## As-Is (จากโค้ดวันนี้)

```mermaid
flowchart LR
  V["Visitor opens the site"] --> PASTE["paste HTML snapshot, sample shown first"]
  PASTE -->|"box empty or spaces only"| BLANK["No HTML yet: nothing scored, no Copy button"]
  PASTE --> INS["lib/seo.ts inspect: 6 regex-level checks"]
  INS --> SCORE["score = passed share of the applicable checks (image alt skipped when no images), rows update as you type"]
  SCORE --> COPY["Copy report as text"]
  COPY -->|"clipboard refused"| MAN["manual-copy box"]
  SCORE --> RST["Reset sample"]
  BLANK --> RST
  AG["Caller POST /api/mcp"] --> MCP["JSON-RPC: analyze_html, get_sample"]
  MCP -->|"html not a string or over 200000 chars: -32602"| ERR["JSON-RPC error"]
  MCP --> INS
  MCP --> RES["JSON-RPC result: report, plus sample HTML for get_sample; not shown on the page"]
  ERRS["Browser or server error"] --> SEN["Sentry, errors only, only when NEXT_PUBLIC_SENTRY_DSN is set"]
  DEV["Push to main"] --> CI["CI: shared ci-node + security workflows"]
  DEV --> VG["Vercel Git deploy on push to main"] --> LIVE["Live site"]
```

Sources: `lib/seo.ts`, `app/api/mcp/route.ts`, `lib/sentry.ts`, `next.config.ts`, `.github/workflows/ci.yml`, `README.md`, `PRODUCT.md`

ข้อเท็จจริงจากโค้ด: ช่อง URL เป็นแค่ label ไม่ถูก fetch; ไม่มี tool crawl ใน MCP; `/more-projects` เป็น 308 ไป `https://bookchaowalit.com/`; กล่อง manual-copy เมื่อ clipboard ถูกปฏิเสธตรวจกับ `app/page.tsx` แล้ว

## To-Be

ไม่มี To-Be ที่เขียนไว้

## Gap

| ID | As-Is → To-Be | Status | Owner | Evidence |
|---|---|---|---|---|
| G1 | ไม่มี To-Be ของกระบวนการ (เช่น เช็ค Open Graph, structured data หรือ fetch URL) → owner กำหนดหรือยืนยันว่าคงขอบเขตหกข้อ | decide | owner | `PRODUCT.md` §What does not work |
| G2 | Vercel Git deploy ต่อกับ repo นี้แล้ว (push ไป main deploy) | done | owner | `PRODUCT.md` §Live URL and deploy state (owner action D9 done); Vercel API 2026-11-28: project `bookchaowalit-seo-analyzer-frontend` Git link → `bookchaowalit-website/marketing-seo-analyzer-web`, production branch `main` |

## Open questions

- Known limits ใน `PRODUCT.md` (สถานะ copy ซ้อนกัน, title ยาวไม่ตัดบรรทัด, input 15px ซูมบน Safari) เป็นข้อบกพร่องที่ยังไม่แก้
- ไม่มีคำถามค้างเรื่อง deploy: production = main HEAD 0c609ef ผ่าน Vercel Git (ตรวจกับ Vercel API 2026-11-28)
