import { OffsetSet } from "@/OffsetSet"
import { subscriptions } from "@/Subscriptions"
import { firstNodeOf } from "@/utils/groupNodes"

/**
 * Deferred release of node bindings, for `WebInflator.flags.deferRelease`.
 *
 * Teardown splits into DOM removal (stays synchronous — the page must be correct right away) and
 * unsubscribing the removed nodes' bindings, which this queue moves to idle time.
 *
 * Trade-offs while a release is pending:
 * - removed nodes still follow their state (wasted updates on detached nodes, nothing visible);
 * - a node that is back in the document by flush time (re-inflated cached JSX) is skipped —
 *   that is the reattach guard. A node moved into a *detached* tree in the meantime is not
 *   detected and gets released.
 * @internal
 */

type Release = { kind: "targets", targets: object[] } | { kind: "tree", root: Node } | { kind: "remove", node: Element }

const REMOVED = "$tamaRemoved"

/** Hides `node` now and queues its removal from the DOM (`flags.deferRemoval`). */
export function deferRemoval(node: Element): void {
  ; (node as Element & { [REMOVED]?: boolean })[REMOVED] = true
  ; (node as Element & ElementCSSInlineStyle).style?.setProperty("display", "none", "important")
  pending.push({ kind: "remove", node })
  schedule()
}

/** The first node at or after `node` that is not waiting for a deferred removal. */
export function skipRemoved(node: ChildNode | null): ChildNode | null {
  while (node !== null && (node as ChildNode & { [REMOVED]?: boolean })[REMOVED] === true) node = node.nextSibling
  return node
}

const pending: Release[] = []
/** Index of the next release to run — `shift()` would make draining a big teardown quadratic. */
let head = 0
let scheduled = false

/** Bounds a frame's worth of idle work; anything left goes to the next idle period. */
const IDLE_BUDGET_MS = 8

/** Queues exactly these targets (a record's bound set, copied — the set is recycled right away). */
export function deferTargets(bound: OffsetSet<object>): void {
  const size = bound.size
  if (size === 0) return
  const targets = new Array<object>(size)
  for (let index = 0; index < size; index++) targets[index] = bound.at(index)
  pending.push({ kind: "targets", targets })
  schedule()
}

/** Queues the subtree walk of `root`. */
export function deferTree(root: Node): void {
  pending.push({ kind: "tree", root })
  schedule()
}

/** Releases everything pending now. Call before asserting on released bindings, or at teardown. */
export function flushReleases(): void {
  while (head < pending.length) run(pending[head++])
  compact()
}

/** Number of pending releases. Handy for tests. */
export function pendingReleases(): number {
  return pending.length - head
}

function compact(): void {
  if (head < pending.length) return
  pending.length = 0
  head = 0
}

function run(release: Release): void {
  if (release.kind === "remove") {
    release.node.remove()
    return
  }
  if (release.kind === "tree") {
    if (firstNodeOf(release.root).isConnected) return // Reattached — still live.
    releaseTree(release.root)
    return
  }
  for (const target of release.targets) {
    if (target instanceof Node && target.isConnected) continue
    subscriptions.dispose(target)
  }
}

let releaseTree: (node: Node) => void = () => { }
/** The reconciler owns the group-aware walk; it registers it here to avoid an import cycle. */
export function setTreeRelease(walk: (node: Node) => void): void {
  releaseTree = walk
}

function schedule(): void {
  if (scheduled) return
  scheduled = true

  const idle = (globalThis as { requestIdleCallback?: (callback: (deadline: { timeRemaining(): number }) => void, options?: { timeout: number }) => number }).requestIdleCallback
  if (idle != null) {
    idle(function step(deadline) {
      if (head >= pending.length) { // Drained by `flushReleases` meanwhile.
        compact()
        scheduled = false
        return
      }
      // At least one release per step: a timed-out callback reports no time left, and under
      // constant load that would otherwise never make progress.
      const end = performance.now() + Math.min(IDLE_BUDGET_MS, deadline.timeRemaining())
      do run(pending[head++])
      while (head < pending.length && performance.now() < end)
      compact()
      if (head < pending.length) idle!(step, { timeout: 200 })
      else scheduled = false
    }, { timeout: 200 })
  } else {
    setTimeout(() => {
      scheduled = false
      flushReleases()
    }, 0)
  }
}
