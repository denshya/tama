import { ConnectionCallbacks } from "@/CallbackList"

// interface DOMConnectionObserverMethods {
//   MutationObserver?: typeof MutationObserver
//   IntersectionObserver?: typeof IntersectionObserver
// }



const CONNECTION = "$tamaConnection"

type ConnectionTarget = Node & { [CONNECTION]?: ConnectionCallbacks }


interface DOMConnectionObserverEntry {
  readonly isConnected: boolean
  readonly target: Node
}

// /**
//  * @example
//  * const domConnectionObserver = new DOMConnectionObserver(entries => { entries[0].connected, entries.disconnected }, { IntersectionObserver })
//  * domConnectionObserver.observe()
//  */
export class DOMConnectionObserver {
  private static watch(entries: ResizeObserverEntry[] | IntersectionObserverEntry[] | MutationRecord[]) {
    // if ("addedNodes" in entries[0]) {
    //   for (const entry of entries as MutationRecord[]) {
    //     entry.addedNodes.forEach(node => this.subscriptions.get(node)?.forEach(callback => callback(true)))
    //     entry.removedNodes.forEach(node => this.subscriptions.get(node)?.forEach(callback => callback(false)))
    //   }

    //   return
    // }

    for (const entry of entries) {
      const subs = (entry.target as ConnectionTarget)[CONNECTION]
      if (!subs) continue

      const connected = entry.target.isConnected

      const state = connected ? 1 : 0
      if (subs.connected === state) continue
      subs.connected = state

      subs.dispatch(connected)
    }
  }

  // private static mutationObserver = new MutationObserver(x => this.watch(x))
  // static {
  //   this.mutationObserver.observe(document.documentElement, { childList: true, subtree: true })
  // }

  private static observe(node: Node): ConnectionCallbacks {
    const subs = new ConnectionCallbacks
    ;(node as ConnectionTarget)[CONNECTION] = subs

    if (node instanceof Element) {
      DOMConnectionObserver.resizeObserver.observe(node)
      DOMConnectionObserver.intersectionObserver.observe(node)
    }

    return subs
  }

  private static unobserve(node: Node) {
    if (node instanceof Element) {
      this.resizeObserver.unobserve(node)
      this.intersectionObserver.unobserve(node)
    }
  }



  // Created on first use, not at import.
  private static resizeObserverInstance: ResizeObserver | null = null
  private static intersectionObserverInstance: IntersectionObserver | null = null
  private static get resizeObserver(): ResizeObserver {
    return this.resizeObserverInstance ??= new ResizeObserver(entries => DOMConnectionObserver.watch(entries))
  }
  private static get intersectionObserver(): IntersectionObserver {
    return this.intersectionObserverInstance ??= new IntersectionObserver(entries => DOMConnectionObserver.watch(entries), { threshold: 0, root: document.body })
  }

  // constructor(private readonly methods: DOMConnectionObserverMethods) { }
  constructor(private readonly callback: (entries: DOMConnectionObserverEntry[]) => void) { }

  observe(target: Node): void {
    const subs = (target as ConnectionTarget)[CONNECTION] ?? DOMConnectionObserver.observe(target)
    subs.add(isConnected => this.callback([{ isConnected, target }]))
  }
  unobserve(node: Node): void {
    ;(node as ConnectionTarget)[CONNECTION] = undefined
    DOMConnectionObserver.unobserve(node)
  }

  // static for(node: Node): Subscriptable<boolean> { }
}
