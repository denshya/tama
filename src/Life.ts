import { CallbackList } from "@/CallbackList"
import { Subscriptable, Subscription } from "@/Observable"

export class Life {
  public alive = false
  private controller!: AbortController

  private readonly scopedCleanups: ((() => void) | undefined)[] = []
  private scopedCleanupCount = 0

  private onEnterSubscribers = new CallbackList<void>()
  private onExitSubscribers = new CallbackList<void>()

  /** @internal */
  public enter(): void {
    if (this.alive) return
    this.alive = true
    this.controller = new AbortController()

    this.onEnterSubscribers.dispatchEmpty()
  }

  /** @internal */
  public exit(): void {
    if (!this.alive) return
    this.alive = false
    this.controller.abort()

    this.onExitSubscribers.dispatchEmpty()
    const cleanups = this.scopedCleanups
    const count = this.scopedCleanupCount
    this.scopedCleanupCount = 0
    for (let index = 0; index < count; index++) {
      const cleanup = cleanups[index]!
      cleanups[index] = undefined
      try {
        cleanup()
      } catch (error) {
        console.error("Error executing a scoped cleanup function:", error)
      }
    }
  }
  /**
   * Executes a setup function when the lifecycle enters.
   * If the setup function returns another function, it will be treated as a
   * cleanup callback and executed when the lifecycle exits.
   */
  public scoped(setup: (signal: AbortSignal) => void): void {
    if (!this.alive) return
    try {
      const cleanup = setup(this.controller.signal)
      if (typeof cleanup === "function") {
        this.scopedCleanups[this.scopedCleanupCount++] = cleanup
      }
    } catch (error) {
      console.error("Error executing a scoped lifecycle function:", error)
    }
  }

  /**
   * Subscribes to lifecycle events.
   * @param event The event to listen for ("enter" or "exit")
   */
  public when(event: "enter" | "exit"): Subscriptable<void> {
    const subscribers = event === "enter"
      ? this.onEnterSubscribers
      : this.onExitSubscribers

    return {
      subscribe: (callback: () => void): Subscription => {
        const slot = subscribers.add(callback)
        return { unsubscribe: () => void subscribers.remove(slot) }
      },
    }
  }

  /**
   * Adopts a piece of logic and automatically manages its lifecycle.
   * This can be an object with onEnter/onExit methods, or a startup function.
   * @param logic The logic to adopt.
   */
  public adopt(logic: {
    onEnter?: () => void;
    onExit?: () => void;
    startup?: (signal: AbortSignal) => void;
  }): void {
    if (logic.onEnter) {
      this.when("enter").subscribe(logic.onEnter)
    }
    if (logic.onExit) {
      this.when("exit").subscribe(logic.onExit)
    }
    if (logic.startup) {
      this.when("enter").subscribe(() => {
        this.scoped(logic.startup!)
      })
    }
  }
}
