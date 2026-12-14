import { Machine } from "@typeonce/effect-machine"
import { Effect, Exit } from "effect"
import { ScreenEvents, ScreenMachine } from "./screens"

/* โฮสต์แบบซิงโครนัสสำหรับเกม: machine ไม่มีงานเบื้องหลัง จึงใช้ Machine.toStep (ฟังก์ชันบริสุทธิ์) เก็บ state เองได้เลย */
const step = Machine.toStep(ScreenMachine, { self: { send: () => Effect.void } } as never)
const started = step.start()
if (!Exit.isSuccess(started)) throw new Error("screen machine failed to start")

let state: unknown = started.value.state
let screen = started.value.snapshot
const listeners: Array<(s: string) => void> = []

const name = (snap: unknown): string => {
  return (snap as { state: { path: string } }).state.path
}

/* ส่ง event: true ถ้า machine รับ (เปลี่ยนหรือคงสถานะ), false ถ้าปฏิเสธ — เกมใช้ค่านี้ตัดสินว่าจะเปลี่ยนหน้าจอหรือไม่ */
const send = (event: keyof typeof ScreenEvents): boolean => {
  const make = (ScreenEvents as unknown as Record<string, () => unknown>)[event]
  if (!make) return false
  const r = step.send(state as never, make() as never)
  if (!Exit.isSuccess(r)) return false
  const prev = name(screen), cur = name(r.value.snapshot)
  if (cur === prev) return false   // เหตุการณ์ที่ state ปัจจุบันไม่รับ: ไม่เปลี่ยนอะไร
  state = r.value.state
  screen = r.value.snapshot
  listeners.forEach((l) => l(cur))
  return true
}

;(globalThis as unknown as { CL_FSM: unknown }).CL_FSM = {
  send,
  get: () => name(screen),
  raw: () => screen,
  data: () => (screen as { state: { value?: Record<string, string> } }).state.value || {},
  on: (cb: (s: string) => void) => { listeners.push(cb) }
}
