import { MachineTest } from "@typeonce/effect-machine/testing"
import { Effect } from "effect"
import { ScreenMachine } from "./screens"

const program = Effect.gen(function* () {
  const report = yield* MachineTest.check(ScreenMachine)
  if (!report.ok) return yield* Effect.die(MachineTest.formatCheckReport(report))
  console.log("MachineTest.check ok")
})
Effect.runPromise(program).catch((e) => { throw e })
