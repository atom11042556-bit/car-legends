fsm.js = ลำดับหน้าจอของเกม (effect-machine) บันเดิลจาก src-fsm/
สร้างใหม่: npm i @typeonce/effect-machine effect esbuild typescript
  npx esbuild host.ts --bundle --minify --format=iife --target=es2019 --outfile=../fsm.js
ทดสอบ machine: npx esbuild check.ts --bundle --platform=node --format=esm --outfile=check.mjs && node check.mjs
