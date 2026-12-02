# unclear panel

CEP panel สำหรับ Premiere Pro — กดปุ่มเดียว export sequence → unclear (motion blur) → import กลับเข้า project

## Install

```
powershell -ExecutionPolicy Bypass -File install.ps1
```

เปิด Premiere → Window → Extensions → unclear

**ติดตั้ง manual ก็ได้:** copy โฟลเดอร์นี้ทั้งโฟลเดอร์ไปที่
`%APPDATA%\Adobe\CEP\extensions\unclear-panel` แล้วรันคำสั่งเปิด PlayerDebugMode
ใน install.ps1 เอง (registry `HKCU\Software\Adobe\CSXS.{9,10,11,12}` →
`PlayerDebugMode = 1`)

## ค่า default ที่ควรรู้

- **unclear-cli path** default ชี้ไป `D:\projects\blur-composer\unclear-app\bin\Release\unclear-cli.exe`
  (เครื่อง dev เท่านั้น) — เครื่องอื่นกด ⚙ แล้วชี้ไปที่ unclear-cli.exe ที่ติดตั้งไว้
- **Output folder ว่าง** = ไฟล์ชั่วคราวอยู่ `%TEMP%\unclear-panel\` (จะเปิดโฟลเดอร์ให้ตอนจบ)
- ระหว่าง "exporting…" ยกเลิกไม่ได้ (Premiere export เป็น blocking call) —
  กด cancel ได้เฉพาะตอน rendering (%)
- ไฟล์ output เก่าที่ชื่อซ้ำจะถูกลบก่อน render ทุกครั้ง (กัน import ไฟล์ค้าง)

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
