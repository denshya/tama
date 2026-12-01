import { Group } from "node-group"

import { OffsetSet } from "@/OffsetSet"
import { deferRemoval, deferTargets, deferTree, setTreeRelease, skipRemoved } from "@/ReleaseQueue"
import { firstNodeOf, groupNodes, lastNodeOf } from "@/utils/groupNodes"
import { beginTracking, endTracking, subscriptions } from "@/Subscriptions"

const NO_RECORDS: ListRecord[] = []

/** Destroyed runs of at least this many records go through one native range removal. */
const BULK_REMOVE_MIN = 32

/**
 * Rendered state of one list position.
 * `item` is the last source value rendered at this position — its identity is
 * the reconciliation fast path — while `descriptor` is the unwrapped value
 * actually inflated (arrow components pre-evaluated), used for in-place patching.
 * `bound` collects exactly the nodes that received bindings while this record
 * inflated or patched, so destruction releases them without walking the subtree;
 * `null` (records with live inner lists) falls back to the subtree walk.
 */
export interface ListRecord {
	item: unknown
	descriptor: unknown
	node: Node | null
	bound: OffsetSet<object> | null
}

/** Inert template of one item shape — a detached snapshot plus the descriptor that produced it. */
export interface ListArchetype {
	descriptor: unknown
	node: Node
}

/** Per-reconciler store of archetypes keyed by structural shape. */
export type ListArchetypes = Map<number, ListArchetype>

/** Inflation facade the reconciler drives. Implemented by `WebInflator`. */
export interface ListInflation {
	/**
	 * Inflates `item` into a node, unwrapping arrow components to the descriptor
	 * they render. Returns `null` for items that produce nothing (nullish items).
	 * Same-shape items after the first are produced by cloning the archetype
	 * registered in `archetypes` and rebinding the differences, falling back to
	 * full inflation when the shape is not cloneable.
	 * Writes `node` and `descriptor` into `record`.
	 * @returns false when the item produces nothing.
	 */
	inflateListItem(item: unknown, archetypes: ListArchetypes, record: ListRecord): boolean

	/**
	 * Patches `record`'s node in place for a new `item`. Updates
	 * `record.descriptor` on success.
	 * @returns false when the record must be rebuilt instead.
	 */
	patchListItem(record: ListRecord, item: unknown): boolean

	/** `deferRelease`: unsubscribe removed records at idle time instead of synchronously (see `ReleaseQueue`). */
	readonly flags?: { readonly deferRelease?: boolean, readonly deferRemoval?: boolean }
}

/**
 * No-key, position-based list reconciler — the simple Vue-style algorithm
 * without keys, plus an identity fast path:
 *
 * 1. Leading and trailing positions whose items are `===` unchanged are skipped
 *    entirely — no DOM access, no rebinding.
 * 2. The middle is reconciled pairwise: same-shape items are patched in place
 *    (nodes reused, only changed bindings rebound), extra old records are
 *    destroyed, extra new items are inserted.
 *
 * DOM order always follows array order; items are never moved, only patched,
 * inserted, or removed. Destruction is deterministic: a record's subscriptions
 * are released and derivations created while inflating it (`State.to` forks)
 * detach when the record leaves the list.
 */
export class ListReconciler {
	readonly #parent: ParentNode
	readonly #inflation: ListInflation
	/** Whether an empty region keeps a placeholder comment (positioned lists only). */
	readonly #keepPlaceholder: boolean

	#records: ListRecord[] = NO_RECORDS
	#count = 0
	/** Cloning templates for item shapes seen in this list. */
	readonly #archetypes: ListArchetypes = new Map
	/** Recycled records and bound sets — destroy refills them, create drains them. */
	readonly #recordPool: ListRecord[] = []
	readonly #boundPool: OffsetSet<object>[] = []
	#patchSink: OffsetSet<object> | null = null
	/**
	 * Node right before the list region, anchoring insertions at the region start.
	 * For a group parent it is a comment the list owns, present only while reconciling or empty:
	 * a connected group has no DOM position of its own — only its nodes do — so an empty group
	 * (initially, emptied, or mid-reconcile) would lose its place, as `InsertionGroup` does too.
	 */
	#anchor: ChildNode | null
	/** Placeholder comment kept while the region is empty and unanchored. */
	#placeholder: Comment | null = null
	/** Node that followed the region when it was last emptied — anchors refills of an emptied region. */
	#regionEnd: ChildNode | null = null

	constructor(parent: ParentNode, inflation: ListInflation, placeholder: boolean = false) {
		this.#parent = parent
		this.#inflation = inflation
		this.#keepPlaceholder = placeholder
		this.#anchor = parent instanceof Group ? null : parent.lastChild
	}

	reconcile(items: readonly unknown[]): void {
		const parent = this.#parent
		if (parent instanceof Group && this.#anchor === null) {
			this.#anchor = document.createComment("") // Empty: `Group.textContent` counts comments.
			parent.insertBefore(this.#anchor, parent.firstChild)
		}

		const records = this.#records
		const oldCount = this.#count
		const newCount = items.length

		// Fast path: common prefix and suffix of identical items stay untouched.
		let start = 0
		while (start < oldCount && start < newCount && records[start].item === items[start]) start++

		let oldEnd = oldCount - 1
		let newEnd = newCount - 1
		while (oldEnd >= start && newEnd >= start && records[oldEnd].item === items[newEnd]) {
			oldEnd--
			newEnd--
		}

		// Middle: patch the common part positionally, then shed or append the rest.
		const patchEnd = Math.min(oldEnd, newEnd)
		for (let index = start; index <= patchEnd; index++) {
			this.#patchRecord(records[index], items[index], index)
		}

		if (newEnd < oldEnd) {
			// Remember what followed the region when its tail is destroyed, so a
			// refill of the emptied region lands between the same neighbors.
			if (oldEnd === oldCount - 1) {
				const lastNode = records[oldEnd].node
				this.#regionEnd = lastNode != null ? skipRemoved(lastNodeOf(lastNode).nextSibling) : null
			}

			// Bulk path: subscriptions are still released per record, but the DOM
			// region goes in one native removal instead of one `.remove()` per row.
			if (oldEnd - newEnd < BULK_REMOVE_MIN || this.#inflation.flags?.deferRemoval === true || this.#destroyRecordsBulk(records, newEnd + 1, oldEnd) === false) {
				for (let index = newEnd + 1; index <= oldEnd; index++) this.#destroyRecord(records[index])
			}
			this.#closeGap(newEnd + 1, oldEnd - newEnd)
		} else if (oldEnd < newEnd) {
			this.#createRecords(items, oldEnd + 1, newEnd)
		}

		this.#reconcilePlaceholder()

		if (parent instanceof Group && this.#count > 0 && this.#anchor !== null) {
			parent.removeChild(this.#anchor)
			this.#anchor = null
		}
	}

	get parent(): ParentNode { return this.#parent }

	release(): void {
		const records = this.#records
		const count = this.#count
		this.#count = 0
		this.#records = NO_RECORDS
		for (let index = 0; index < count; index++) this.#releaseRecord(records[index])
	}

	#closeGap(at: number, size: number): void {
		const records = this.#records
		const count = this.#count
		for (let index = at + size; index < count; index++) records[index - size] = records[index]
		for (let index = count - size; index < count; index++) records[index] = undefined as never
		this.#count = count - size
	}

	#openGap(at: number, size: number): ListRecord[] {
		let records = this.#records
		const count = this.#count
		const needed = count + size

		if (records.length < needed) {
			const grown = new Array<ListRecord>(count === 0 ? needed : Math.max(needed, count * 2))
			for (let index = 0; index < at; index++) grown[index] = records[index]
			for (let index = at; index < count; index++) grown[index + size] = records[index]
			for (let index = needed; index < grown.length; index++) grown[index] = undefined as never
			for (let index = at; index < at + size; index++) grown[index] = undefined as never
			records = this.#records = grown
		} else {
			for (let index = count - 1; index >= at; index--) records[index + size] = records[index]
		}

		this.#count = needed
		return records
	}

	#createRecords(items: readonly unknown[], from: number, to: number): void {
		const size = to - from + 1
		const records = this.#openGap(from, size)

		let write = from
		for (let index = from; index <= to; index++) {
			const record = this.#createRecord(items[index])
			if (record != null) records[write++] = record
		}

		const end = from + size
		if (write < end) {
			for (let index = write; index < end; index++) records[index] = undefined as never
			this.#closeGap(write, end - write)
		}

		this.#insertRecords(from, write)
	}

	#reconcilePlaceholder(): void {
		if (this.#count > 0) {
			if (this.#placeholder != null) {
				if (this.#placeholder.parentNode != null && this.#placeholder.parentNode !== this.#parent) this.#placeholder.remove()
				else this.#parent.removeChild(this.#placeholder)
				this.#placeholder = null
			}
			return
		}

		if (this.#keepPlaceholder && this.#anchor == null && this.#placeholder == null) {
			this.#placeholder = document.createComment("reactive-iterable")
			if (this.#regionEnd != null && this.#regionEnd.parentNode === this.#parent) {
				this.#parent.insertBefore(this.#placeholder, this.#regionEnd)
			} else {
				this.#parent.appendChild(this.#placeholder)
			}
		}
	}

	#createRecord(item: unknown): ListRecord | null {
		if (item == null) return null

		const record = this.#recordPool.pop() ?? { item: undefined, descriptor: undefined, node: null, bound: null }
		const tracked = this.#adoptBoundSet()
		const previous = beginTracking(tracked)
		let inflated = false
		let nestedLiveList = false
		try {
			inflated = this.#inflation.inflateListItem(item, this.#archetypes, record)
		} finally {
			nestedLiveList = endTracking(previous)
		}
		if (inflated === false || record.node == null) {
			this.#recycleBoundSet(tracked)
			record.descriptor = undefined
			record.node = null
			this.#recordPool.push(record)
			return null
		}
		if (nestedLiveList) this.#recycleBoundSet(tracked)

		record.item = item
		record.bound = nestedLiveList ? null : tracked
		return record
	}

	#patchRecord(record: ListRecord, item: unknown, index: number): void {
		// Bindings acquired during patch land in the record's own bound set, so destroy releases them too.
		const sink = record.bound ?? (this.#patchSink ??= new OffsetSet)
		const previous = beginTracking(sink)
		let patched = false
		let nestedLiveList = false
		try {
			patched = this.#inflation.patchListItem(record, item)
		} finally {
			nestedLiveList = endTracking(previous)
		}
		if (sink === this.#patchSink) sink.clear()
		if (nestedLiveList && record.bound != null) {
			this.#recycleBoundSet(record.bound)
			record.bound = null
		}
		if (patched) {
			record.item = item
			return
		}

		// Shape mismatch — rebuild the position, reusing its place in the DOM.
		// The record object stays live (reassigned below) — release its old state
		// without recycling it into the pool.
		const reference = record.node as ChildNode | null
		const created = this.#createRecord(item)

		const parent = this.#parent
		if (this.#inflation.flags?.deferRemoval !== true && created?.node != null && reference != null && reference.parentNode === parent
			&& created.node instanceof Group === false && reference instanceof Group === false && parent instanceof Group === false) {
			parent.replaceChild(created.node, reference)
		} else {
			if (created?.node != null) {
				if (reference != null) this.#insertNodeBefore(created.node, reference)
				else this.#insertNode(created.node, index)
			}
			if (record.node != null) this.#detach(record.node)
		}
		this.#releaseRecord(record)

		record.item = item
		record.descriptor = created?.descriptor
		record.node = created?.node ?? null
		if (record.bound != null) this.#recycleBoundSet(record.bound)
		record.bound = created?.bound ?? null
		if (created != null) {
			created.item = undefined
			created.descriptor = undefined
			created.node = null
			created.bound = null
			this.#recordPool.push(created)
		}
	}

	#destroyRecord(record: ListRecord): void {
		// Released exactly once: the bound set is complete unless the record holds a dynamic
		// region (live list, swappable component view), in which case it is null and `#releaseRecord` walks.
		if (record.node != null) this.#detach(record.node)
		this.#releaseRecord(record)
		this.#recycleRecord(record)
	}

	#detach(node: Node): void {
		const parent = this.#parent
		if (this.#inflation.flags?.deferRemoval === true && node.nodeType === 1 && node.parentNode === parent
			&& node instanceof Group === false && parent instanceof Group === false) {
			deferRemoval(node as Element)
			return
		}
		ListReconciler.#remove(node, parent)
	}

	/** Releases a record's bindings — its bound set when present, the subtree walk otherwise. */
	#releaseRecord(record: ListRecord): void {
		const bound = record.bound
		const deferred = this.#inflation.flags?.deferRelease === true
		if (bound == null) {
			if (record.node == null) return
			if (deferred) deferTree(record.node)
			else ListReconciler.#releaseTree(record.node)
			return
		}
		if (deferred) {
			deferTargets(bound)
			return
		}
		for (let index = 0; index < bound.size; index++) subscriptions.dispose(bound.at(index))
	}

	#recycleRecord(record: ListRecord): void {
		if (record.bound != null) this.#recycleBoundSet(record.bound)
		record.item = undefined
		record.descriptor = undefined
		record.node = null
		record.bound = null
		this.#recordPool.push(record)
	}

	#adoptBoundSet(): OffsetSet<object> {
		return this.#boundPool.pop() ?? new OffsetSet
	}

	#recycleBoundSet(bound: OffsetSet<object>): void {
		bound.clear()
		this.#boundPool.push(bound)
	}

	/**
	 * Destroys the record run `from..to` with a single native range removal.
	 * Subscriptions are still released per record — only the DOM removal is batched.
	 * @returns false when the run cannot be removed as one range (Group parents,
	 * nullish records, environments without Range support) — the caller then
	 * falls back to per-record destruction, which stays correct.
	 */
	#destroyRecordsBulk(records: readonly ListRecord[], from: number, to: number): boolean {
		if (this.#parent instanceof Group) return false

		if (records[from].node == null || records[to].node == null) return false
		// Component handles are groups that are not in the DOM themselves — span the nodes they show.
		const first = firstNodeOf(records[from].node!)
		const last = lastNodeOf(records[to].node!)
		if (first.parentNode !== this.#parent || last.parentNode !== this.#parent) return false

		for (let index = from; index <= to; index++) {
			const record = records[index]
			if (record.node == null) return false
			this.#releaseRecord(record)
		}

		try {
			const range = document.createRange()
			range.setStartBefore(first)
			range.setEndAfter(last)
			range.deleteContents()
		} catch {
			// Re-release is harmless (unsubscribe is idempotent); remove per node.
			return false
		}

		for (let index = from; index <= to; index++) this.#recycleRecord(records[index])
		return true
	}

	/**
	 * Releases every subscription and derivation of a subtree, then removes it.
	 * Descendants are only released — removing the root detaches the whole subtree.
	 */
	static destroyNode(node: Node, owner?: ParentNode): void {
		ListReconciler.#releaseTree(node)
		ListReconciler.#remove(node, owner)
	}

	static {
		setTreeRelease(node => ListReconciler.#releaseTree(node))
	}

	static #releaseTree(node: Node): void {
		subscriptions.dispose(node)

		// A connected group's nodes live in the outer parent: walking its `firstChild.nextSibling`
		// chain would run into the following siblings (every later row — quadratic list teardown).
		if (node instanceof Group) {
			const nodes = groupNodes(node)
			for (let index = 0; index < nodes.length; index++) ListReconciler.#releaseTree(nodes[index])
			return
		}

		let child = node.firstChild
		while (child != null) {
			const next = child.nextSibling
			ListReconciler.#releaseTree(child)
			child = next
		}
	}

	static #remove(node: Node, owner?: ParentNode): void {
		// Group children are virtual (free-standing) until the group connects; afterwards
		// they live in the DOM while the group still tracks them — clean up both.
		if (owner instanceof Group && owner.contains(node)) owner.removeChild(node)
		// A connected group has left the DOM itself; only it knows the nodes it currently shows.
		if (node instanceof Group) {
			node.remove()
			// Not yet connected: the group element itself still sits in its parent.
			if (node.parentNode != null) Element.prototype.remove.call(node)
			return
		}
		if (node.parentNode != null) (node as ChildNode).remove()
	}

	#insertRecords(from: number, to: number): void {
		if (from === to) return

		const records = this.#records
		const parent = this.#parent
		const reference = this.#referenceAt(from, to)

		if (reference == null) {
			if (parent instanceof Group) {
				for (let index = from; index < to; index++) parent.append(records[index].node!)
				return
			}
		} else if (firstNodeOf(reference).parentNode !== parent) {
			for (let index = from; index < to; index++) parent.insertBefore(records[index].node!, reference)
			return
		}

		const at = reference == null ? null : firstNodeOf(reference)
		if (to - from === 1 && records[from].node instanceof Group === false) {
			parent.insertBefore(records[from].node!, at)
			return
		}

		const fragment = ListReconciler.#fragment ??= document.createDocumentFragment()
		for (let index = from; index < to; index++) appendFlattened(fragment, records[index].node!)
		parent.insertBefore(fragment, at)
	}

	#insertNode(node: Node, index: number): void {
		const parent = this.#parent
		const reference = this.#referenceAt(index, index + 1)

		if (reference == null) {
			if (parent instanceof Group) parent.append(node)
			else this.#insertFlattened(node, null)
			return
		}
		this.#insertNodeBefore(node, reference)
	}

	#insertNodeBefore(node: Node, reference: ChildNode): void {
		const at = firstNodeOf(reference)
		if (at.parentNode !== this.#parent) {
			this.#parent.insertBefore(node, reference)
			return
		}
		this.#insertFlattened(node, at)
	}

	#insertFlattened(node: Node, before: ChildNode | null): void {
		if (node instanceof Group === false) {
			this.#parent.insertBefore(node, before)
			return
		}
		const fragment = ListReconciler.#fragment ??= document.createDocumentFragment()
		appendFlattened(fragment, node)
		this.#parent.insertBefore(fragment, before)
	}

	#referenceAt(from: number, to: number): ChildNode | null {
		const before = this.#firstNodeAt(to)
		if (before != null) return before

		const after = this.#lastNodeBefore(from)
		if (after == null) {
			if (this.#regionEnd != null && this.#regionEnd.parentNode === this.#parent) return this.#regionEnd
			return skipRemoved(this.#parent.firstChild)
		}
		return skipRemoved(lastNodeOf(after).nextSibling)
	}

	#firstNodeAt(from: number): ChildNode | null {
		const records = this.#records
		for (let index = from; index < this.#count; index++) {
			const node = records[index].node
			if (node != null) return node as ChildNode
		}
		return null
	}

	#lastNodeBefore(index: number): ChildNode | null {
		const records = this.#records
		for (let cursor = index - 1; cursor >= 0; cursor--) {
			const node = records[cursor].node
			if (node != null) return node as ChildNode
		}
		return this.#anchor
	}

	static #fragment: DocumentFragment | null = null
}

function appendFlattened(fragment: DocumentFragment, node: Node): void {
	if (node instanceof Group) {
		const nodes = groupNodes(node)
		const count = nodes.length
		if (count > 0) {
			if (count === 1) {
				appendFlattened(fragment, nodes[0])
				return
			}
			const snapshot = Array.prototype.slice.call(nodes) as Node[]
			for (let index = 0; index < count; index++) appendFlattened(fragment, snapshot[index])
			return
		}
	}
	fragment.appendChild(node)
}
