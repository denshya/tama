export interface CallbackSlot {
  index: number
  active: boolean
}

/**
 * Insertion-ordered callback storage backed by one flat array.
 * Removal leaves a tombstone; `tail` bounds the used range, so emptying or compacting
 * never right-trims the backing store (optimization/docs/zero-gc.md §1).
 * @internal
 */
export class CallbackList<T> {
  private readonly callbacks: Array<((value: T) => void) | undefined> = []
  private readonly slots: Array<CallbackSlot | undefined> = []
  private tail = 0
  private live = 0
  private dispatching = 0

  get size(): number { return this.live }

  add(callback: (value: T) => void): CallbackSlot {
    if (this.dispatching === 0) this.compactIfNeeded()

    const index = this.tail++
    const slot: CallbackSlot = { index, active: true }
    this.callbacks[index] = callback
    this.slots[index] = slot
    this.live++

    return slot
  }

  remove(slot: CallbackSlot): boolean {
    if (slot.active === false) return false

    slot.active = false
    this.callbacks[slot.index] = undefined
    this.live--

    if (this.dispatching === 0) this.compactIfNeeded()

    return true
  }

  /** Removes every callback, keeping the backing arrays. */
  clear(): void {
    const callbacks = this.callbacks
    const slots = this.slots
    for (let index = 0; index < this.tail; index++) {
      const slot = slots[index]
      if (slot !== undefined) slot.active = false
      callbacks[index] = undefined
      slots[index] = undefined
    }
    this.live = 0
    this.tail = 0
  }

  dispatch(value: T): void {
    if (this.live === 0) return

    this.dispatching++

    try {
      const callbacks = this.callbacks
      // Callbacks added while dispatching wait for the next dispatch (like EventTarget) — a callback
      // that re-subscribes itself would otherwise run forever. `clear()` meanwhile shrinks `tail`.
      const end = this.tail
      for (let index = 0; index < end && index < this.tail; index++) {
        const callback = callbacks[index]
        if (callback !== undefined) callback(value)
      }
    } finally {
      this.dispatching--
      if (this.dispatching === 0) this.compactIfNeeded()
    }
  }

  dispatchEmpty(): void {
    if (this.live === 0) return

    this.dispatching++

    try {
      const callbacks = this.callbacks
      // Callbacks added while dispatching wait for the next dispatch (like EventTarget) — a callback
      // that re-subscribes itself would otherwise run forever. `clear()` meanwhile shrinks `tail`.
      const end = this.tail
      for (let index = 0; index < end && index < this.tail; index++) {
        const callback = callbacks[index]
        if (callback !== undefined) (callback as () => void)()
      }
    } finally {
      this.dispatching--
      if (this.dispatching === 0) this.compactIfNeeded()
    }
  }

  /** Calls each callback with `thisArg` as `this`, until `proceed()` turns false — a DOM-like dispatch. */
  dispatchWhile(thisArg: unknown, value: T, proceed: () => boolean): void {
    if (this.live === 0) return

    this.dispatching++

    try {
      const callbacks = this.callbacks
      const end = this.tail
      for (let index = 0; index < end && index < this.tail; index++) {
        const callback = callbacks[index]
        if (callback === undefined) continue
        callback.call(thisArg, value)
        if (proceed() === false) break
      }
    } finally {
      this.dispatching--
      if (this.dispatching === 0) this.compactIfNeeded()
    }
  }

  private compactIfNeeded(): void {
    const tail = this.tail
    if (tail === 0) return

    const callbacks = this.callbacks
    const slots = this.slots

    if (this.live === 0) {
      for (let index = 0; index < tail; index++) slots[index] = undefined
      this.tail = 0
      return
    }

    if (tail <= 32 || tail <= this.live * 2) return

    let write = 0

    for (let read = 0; read < tail; read++) {
      const callback = callbacks[read]
      if (callback === undefined) continue

      if (read !== write) callbacks[write] = callback

      const slot = slots[read]!
      slots[write] = slot
      slot.index = write
      write++
    }

    for (let index = write; index < tail; index++) {
      callbacks[index] = undefined
      slots[index] = undefined
    }
    this.tail = write
  }
}

/** @internal Connection callbacks of one node; `connected` is the last dispatched state: -1 unknown, 0 disconnected, 1 connected. */
export class ConnectionCallbacks extends CallbackList<boolean> {
  connected = -1
}
