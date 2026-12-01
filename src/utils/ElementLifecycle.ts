import { State } from "@denshya/reactive"

import { ConnectionCallbacks } from "@/CallbackList"


const CONNECTION = "$tamaElementConnection"

type ConnectionTarget = Element & { [CONNECTION]?: ConnectionCallbacks }

export namespace ElementLifecycle {
  export function connection(element: Element): ElementConnection {
    return new ElementConnection(element)
  }
}

class ElementConnection {
  private static watch(entries: ResizeObserverEntry[] | IntersectionObserverEntry[]) {
    window.requestAnimationFrame(() => {
      for (const entry of entries) {
        const subs = (entry.target as ConnectionTarget)[CONNECTION]
        if (!subs) continue

        const connected = entry.target.isConnected

        const state = connected ? 1 : 0
        if (subs.connected === state) continue
        subs.connected = state

        subs.dispatch(connected)
      }
    })
  }

  private static resizeObserver = new ResizeObserver(ElementConnection.watch)
  private static intersectionObserver = new IntersectionObserver(ElementConnection.watch)

  readonly state: State<boolean> = new State(false)

  constructor(private readonly element: Element) {
    let subs = (this.element as ConnectionTarget)[CONNECTION]
    if (subs == null) {
      subs = new ConnectionCallbacks
      ;(this.element as ConnectionTarget)[CONNECTION] = subs

      ElementConnection.resizeObserver.observe(this.element)
      ElementConnection.intersectionObserver.observe(this.element)
    }

    subs.add(x => this.state.set(x))
  }

  // when(event: "connected" | "disconnected"): Subscriptable<void> {
  //   return { subscribe: next => this.state.subscribe(connected => connected === (event === "connected") && next()) }
  // }

  // scope(connectedCallback: (disconnectedSignal: AbortSignal) => void) {
  //   let abortController = new AbortController
  //   return this.state.subscribe(connected => {
  //     if (connected) {
  //       abortController = new AbortController
  //       connectedCallback(abortController.signal)
  //     } else {
  //       abortController.abort()
  //     }
  //   })
  // }
}
