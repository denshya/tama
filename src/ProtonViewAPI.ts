import { EventSignal } from "@denshya/reactive"

import { AsyncGeneratorPrototype } from "./BuiltinObjects"



class ViewAPI extends EventSignal<unknown> {
  declare default: unknown

  constructor(initial: unknown = null) {
    super(initial)
    if (initial != null) this.default = initial
  }

  /** Stores `view` as is — unlike `EventSignal.set`, a function is a view (e.g. a component), not an updater. */
  override set(view: unknown): void {
    this.value = view
    this.messager.dispatch(view)
  }

  async setIterable(iterable: Iterator<unknown> | AsyncIterator<unknown>): Promise<void> {
    let yieldResult: IteratorResult<unknown> = { done: false, value: undefined }
    while (yieldResult.done === false) {
      yieldResult = await iterable.next()
      this.set(yieldResult.value)
    }
  }

  /** @internal */
  initWith(returnResult: unknown): Promise<void> | void {
    if (returnResult == null) return
    if (returnResult.constructor === AsyncGeneratorPrototype || returnResult instanceof Promise) return this.initAsync(returnResult)

    this.default = returnResult
    this.set(this.default)
  }

  private async initAsync(returnResult: unknown): Promise<void> {
    if (returnResult!.constructor === AsyncGeneratorPrototype) {
      await this.setIterable(returnResult as any)

      if (this.current != null) {
        // Only assign default if generator was explicitly returned.
        this.default ??= this.current
      }

      return
    }

    this.default = await returnResult
    this.set(this.default)
  }
}

export default ViewAPI
