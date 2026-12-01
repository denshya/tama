import { EffectCleanable, EffectSignal, FSM } from "./Lifecycle.types"

export class Lifecycle {
  private readonly fsm: FSM = {}
  private abortController: AbortController | null = null

  constructor(fsm: FSM)
  constructor(effectCleanable: EffectCleanable)
  constructor(effectSignal: EffectSignal)
  constructor(arg: FSM | EffectCleanable | EffectSignal) {
    if (typeof arg === "function") {
      // EffectSignal
      if (arg.length === 1) {
        this.fsm.onEnter = () => {
          this.abortController?.abort()
          this.abortController = new AbortController

          arg(this.abortController.signal) as EffectSignal
        }
        this.fsm.onExit = () => {
          this.abortController?.abort()
          this.abortController = null
        }
        return
      }

      // EffectCleanable — the effect may return nothing; re-entering cleans up the previous run first.
      let cleanup: unknown = undefined
      const runCleanup = () => {
        const pending = cleanup
        cleanup = undefined
        if (typeof pending === "function") pending()
      }
      this.fsm.onEnter = () => {
        runCleanup()
        cleanup = (arg as EffectCleanable)()
      }
      this.fsm.onExit = runCleanup

      return
    }

    // FSM
    this.fsm = { ...arg }
  }

  enter(): void {
    this.fsm.onEnter?.()
  }
  exit(): void {
    this.fsm.onExit?.()
  }
}
