# unclear panel

CEP panel สำหรับ Premiere Pro — กดปุ่มเดียว export sequence → unclear (motion blur) → import กลับเข้า project

## Install

```
powershell -ExecutionPolicy Bypass -File install.ps1
```

เปิด Premiere → Window → Extensions → unclear

## สถานะการทดสอบ

- UI + job queue: ทดสอบใน browser ผ่าน (Playwright)
- engine integration (เรียก unclear-cli จริง): ผ่าน
- **JSX ฝั่ง Premiere ยังไม่ผ่านการทดสอบจริง** — ต้องมี Premiere Pro ติดตั้ง
  ทดสอบ end-to-end ดังนี้: (1) install.ps1 (2) เปิด sequence ใดๆ (3) เลือก preset
  (4) กด BLUR SEQUENCE (5) ยืนยันไฟล์เข้า project bin และเปิดโฟลเดอร์ output
- ถ้า export fail ให้เลือกไฟล์ .epr เองใน settings (gear icon)

## หมายเหตุ

Engine คือ unclear (fork ของ blur by f0e, GPL-3.0) — panel นี้คุยกับ engine
ผ่าน CLI เท่านั้น ไม่มีโค้ด upstream
