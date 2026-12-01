import { OffsetSet } from "@/OffsetSet"

/**
 * Registry of subscriptions bound to runtime objects (usually DOM nodes), keyed by
 * binding name — property, attribute, event, style entry — so a single binding can
 * be released for rebinding, or a whole target disposed deterministically when it
 * leaves the document.
 *
 * Each binding is one record in a singly linked list. A Node target holds the list head in
 * a `$tamaBindings` expando — the same pattern as the `$EV` event expandos. Thus a bind
 * allocates only its own record, and the list dies with the node. Non-Node targets fall
 * back to a central WeakMap.
 */
interface Binding {
	key: PropertyKey
	subscription: { unsubscribe(): void }
	callback: ((value: unknown) => void) | null
	kind: number
	next: Binding | null
}

const BINDINGS = "$tamaBindings"

const fallbackTargets = new WeakMap<object, Binding>()

/** Active bound-node sink, set while a list record inflates or patches. @internal */
let trackingSink: OffsetSet<object> | null = null
/** Set when a live inner list inflates inside the tracking window. @internal */
let trackingNestedLiveList = false
/** `trackingNestedLiveList` of each enclosing window — windows nest when a row inflates an inner list. */
const outerNestedLiveList: boolean[] = []

function trackIntoSink(target: object): void {
	trackingSink?.add(target)
}

/**
 * Marks the current tracking window as containing a dynamic region — a live inner
 * list or a swappable component view — that can bind nodes at runtime, outside any
 * window, so a bound set would go stale. Records of such items fall back to the
 * subtree release walk.
 * @internal
 */
export function noteNestedLiveList(): void {
	if (trackingSink != null) trackingNestedLiveList = true
}

/**
 * Starts collecting every target that receives a tracked binding into `sink` —
 * the reconciler keeps the set so destruction releases exactly the bound
 * nodes instead of walking whole subtrees.
 * @returns the previous sink, to hand back to `endTracking`.
 * @internal
 */
export function beginTracking(sink: OffsetSet<object>): OffsetSet<object> | null {
	const previous = trackingSink
	trackingSink = sink
	outerNestedLiveList.push(trackingNestedLiveList)
	trackingNestedLiveList = false
	return previous
}

/**
 * Restores the `previous` sink.
 * @returns whether a live inner list inflated inside the tracking window.
 * @internal
 */
export function endTracking(previous: OffsetSet<object> | null): boolean {
	trackingSink = previous
	const nested = trackingNestedLiveList
	// The enclosing window keeps its own note; a dynamic region inside also makes it dynamic.
	trackingNestedLiveList = (outerNestedLiveList.pop() ?? false) || nested
	return nested
}

function headOf(target: object): Binding | null {
	if (target instanceof Node) return (target as any)[BINDINGS] ?? null
	return fallbackTargets.get(target) ?? null
}

function setHead(target: object, head: Binding | null): void {
	if (target instanceof Node) {
		(target as any)[BINDINGS] = head
		return
	}
	if (head === null) fallbackTargets.delete(target)
	else fallbackTargets.set(target, head)
}

export class Subscriptions {
	/** Tracks `subscription` under `key` on `target`. */
	track(target: object, key: PropertyKey, subscription: { unsubscribe(): void }, callback: ((value: unknown) => void) | null = null, kind: number = 0): void {
		trackIntoSink(target)
		setHead(target, { key, subscription, callback, kind, next: headOf(target) })
	}

	reusable(target: object, key: PropertyKey, kind: number): ((value: unknown) => void) | null {
		for (let binding = headOf(target); binding !== null; binding = binding.next) {
			if (binding.key === key) return binding.kind === kind ? binding.callback : null
		}
		return null
	}

	/** Releases the entry under `key` and tracks `subscription` in its place — the rebind path. */
	replace(target: object, key: PropertyKey, subscription: { unsubscribe(): void }, callback: ((value: unknown) => void) | null = null, kind: number = 0): void {
		trackIntoSink(target)
		for (let binding = headOf(target); binding !== null; binding = binding.next) {
			if (binding.key !== key) continue
			binding.subscription.unsubscribe()
			binding.subscription = subscription
			binding.callback = callback
			binding.kind = kind
			this.#releaseAfter(binding, key)
			return
		}
		setHead(target, { key, subscription, callback, kind, next: headOf(target) })
	}

	/** Releases every subscription tracked under `key` on `target`. */
	release(target: object, key: PropertyKey): void {
		let head = headOf(target)
		if (head === null) return

		const first = head
		while (head !== null && head.key === key) {
			head.subscription.unsubscribe()
			head = head.next
		}
		if (head !== null) this.#releaseAfter(head, key)
		if (head !== first) setHead(target, head)
	}

	/** Releases every subscription tracked on `target` and forgets the target. */
	dispose(target: object): void {
		const head = headOf(target)
		if (head === null) return

		for (let binding: Binding | null = head; binding !== null; binding = binding.next) binding.subscription.unsubscribe()
		setHead(target, null)
	}

	find(target: object, key: PropertyKey): { unsubscribe(): void } | null {
		for (let binding = headOf(target); binding !== null; binding = binding.next) {
			if (binding.key === key) return binding.subscription
		}
		return null
	}

	/** Whether anything is tracked on `target`. Handy for tests. */
	has(target: object): boolean {
		return headOf(target) !== null
	}

	#releaseAfter(binding: Binding, key: PropertyKey): void {
		let previous = binding
		let current = binding.next
		while (current !== null) {
			if (current.key === key) {
				current.subscription.unsubscribe()
				previous.next = current.next
			} else {
				previous = current
			}
			current = current.next
		}
	}
}

/** Process-wide registry of node-bound subscriptions. @internal */
export const subscriptions: Subscriptions = new Subscriptions
