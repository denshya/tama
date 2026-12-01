import { describe, expect, it, spyOn } from "bun:test"
import { Group } from "node-group"

import { CallbackList } from "../src/CallbackList"
import { Disposal } from "../src/Disposal"
import { Life } from "../src/Life"
import { Lifecycle } from "../src/Lifecycle"
import { OffsetSet } from "../src/OffsetSet"
import { Subscriptions, beginTracking, endTracking, noteNestedLiveList } from "../src/Subscriptions"
import { appendFlat, firstNodeOf, flattenGroups, groupNodes, lastNodeOf } from "../src/utils/groupNodes"

const sub = (log: string[], name: string) => ({ unsubscribe: () => void log.push(name) })

describe("CallbackList", () => {
  it("dispatches in insertion order and tracks size", () => {
    const list = new CallbackList<number>()
    const calls: string[] = []
    list.add(value => calls.push("a" + value))
    list.add(value => calls.push("b" + value))
    expect(list.size).toBe(2)

    list.dispatch(1)
    expect(calls).toEqual(["a1", "b1"])
  })

  it("removes a slot exactly once", () => {
    const list = new CallbackList<void>()
    const slot = list.add(() => { })
    expect(list.remove(slot)).toBe(true)
    expect(list.remove(slot)).toBe(false)
    expect(list.size).toBe(0)
  })

  it("does not call a callback removed earlier in the same dispatch", () => {
    const list = new CallbackList<void>()
    const calls: string[] = []
    let second: ReturnType<typeof list.add>
    list.add(() => { calls.push("first"); list.remove(second) })
    second = list.add(() => calls.push("second"))

    list.dispatchEmpty()
    expect(calls).toEqual(["first"])
    expect(list.size).toBe(1)
  })

  it("does not call callbacks added during the dispatch that is running", () => {
    const list = new CallbackList<void>()
    let calls = 0
    list.add(() => {
      calls++
      if (calls < 100) list.add(() => calls++)
    })

    list.dispatchEmpty()
    expect(calls).toBe(1)
  })

  it("does not loop forever when a callback re-subscribes itself during dispatch", () => {
    const list = new CallbackList<void>()
    let calls = 0
    const once = () => {
      calls++
      list.remove(slot)
      if (calls < 100) slot = list.add(once) // Guard: the bug would otherwise hang the suite.
    }
    let slot = list.add(once)

    list.dispatchEmpty()
    expect(calls).toBe(1)
  })

  it("keeps order and valid slots after compaction", () => {
    const list = new CallbackList<void>()
    const calls: number[] = []
    const slots = Array.from({ length: 100 }, (_, index) => list.add(() => calls.push(index)))

    for (let index = 0; index < 90; index++) list.remove(slots[index])
    list.add(() => calls.push(100)) // Triggers compaction.
    expect(list.size).toBe(11)

    // Slots of survivors were re-indexed — removing through them must hit the right callback.
    list.remove(slots[95])
    list.dispatchEmpty()
    expect(calls).toEqual([90, 91, 92, 93, 94, 96, 97, 98, 99, 100])
  })

  it("clear() deactivates every slot and the list stays usable", () => {
    const list = new CallbackList<void>()
    const calls: string[] = []
    const slot = list.add(() => calls.push("old"))
    list.clear()
    expect(list.size).toBe(0)
    expect(list.remove(slot)).toBe(false)

    list.add(() => calls.push("new"))
    list.dispatchEmpty()
    expect(calls).toEqual(["new"])
  })

  it("clear() during dispatch stops the remaining callbacks", () => {
    const list = new CallbackList<void>()
    const calls: string[] = []
    list.add(() => { calls.push("a"); list.clear() })
    list.add(() => calls.push("b"))

    list.dispatchEmpty()
    expect(calls).toEqual(["a"])
  })

  it("stays consistent when a callback throws", () => {
    const list = new CallbackList<void>()
    const slot = list.add(() => { throw new Error("boom") })
    expect(() => list.dispatchEmpty()).toThrow("boom")

    list.remove(slot)
    const calls: string[] = []
    list.add(() => calls.push("after"))
    list.dispatchEmpty()
    expect(calls).toEqual(["after"])
  })
})

describe("OffsetSet", () => {
  it("stores unique items and reads them in insertion order", () => {
    const set = new OffsetSet<object>()
    const [a, b, c] = [{}, {}, {}]
    set.add(a); set.add(b); set.add(a); set.add(c); set.add(b)

    expect(set.size).toBe(3)
    expect([set.at(0), set.at(1), set.at(2)]).toEqual([a, b, c])
    expect(set.at(0)).toBe(a)
    expect(set.at(2)).toBe(c)
  })

  it("is reusable after clear() — stale slot markers do not hide items", () => {
    const set = new OffsetSet<object>()
    const [a, b, c, d] = [{}, {}, {}, {}]
    set.add(a); set.add(b); set.add(c)
    set.clear()
    expect(set.size).toBe(0)

    set.add(d); set.add(c); set.add(b)
    expect(set.size).toBe(3)
    expect(set.at(0)).toBe(d)
    expect(set.at(1)).toBe(c)
    expect(set.at(2)).toBe(b)
  })

  it("keeps every item of each set when items live in two sets (duplicates allowed, by design)", () => {
    const first = new OffsetSet<object>()
    const second = new OffsetSet<object>()
    const [a, b, c] = [{}, {}, {}]
    first.add(a); first.add(b)
    second.add(c); second.add(a); second.add(b)
    first.add(b); first.add(a)

    const items = (set: OffsetSet<object>) => new Set(Array.from({ length: set.size }, (_, index) => set.at(index)))
    expect(items(first)).toEqual(new Set([a, b]))
    expect(items(second)).toEqual(new Set([c, a, b]))
  })
})

describe("Disposal", () => {
  it("runs effects once on abort", () => {
    const disposal = new Disposal
    let runs = 0
    disposal.add(() => runs++)
    disposal.abort()
    disposal.abort()
    expect(runs).toBe(1)
  })

  it("runs effects immediately when added after abort", () => {
    const disposal = new Disposal
    disposal.abort()
    let runs = 0
    disposal.add(() => runs++)
    expect(runs).toBe(1)
  })

  it("unsubscribes subscriptions", () => {
    const disposal = new Disposal
    const log: string[] = []
    disposal.add(sub(log, "a"))
    disposal[Symbol.dispose]()
    disposal.add(sub(log, "b"))
    expect(log).toEqual(["a", "b"])
  })

  it("exposes an aborted signal when first accessed after abort", () => {
    const disposal = new Disposal
    disposal.abort()
    expect(disposal.signal.aborted).toBe(true)
  })

  it("adopts other disposals and disposables", () => {
    const parent = new Disposal
    const child = new Disposal
    let disposed = false
    parent.adopt(child)
    parent.adopt({ [Symbol.dispose]: () => { disposed = true } })

    parent.abort()
    expect(child.signal.aborted).toBe(true)
    expect(disposed).toBe(true)
  })

  it("works with `using`", () => {
    let runs = 0
    {
      using disposal = new Disposal
      disposal.add(() => runs++)
    }
    expect(runs).toBe(1)
  })
})

describe("Subscriptions", () => {
  it("tracks, finds and disposes bindings of a node", () => {
    const registry = new Subscriptions
    const node = document.createElement("div")
    const log: string[] = []
    const a = sub(log, "a")
    registry.track(node, "a", a)
    registry.track(node, "b", sub(log, "b"))

    expect(registry.has(node)).toBe(true)
    expect(registry.find(node, "a")).toBe(a)
    expect(registry.find(node, "missing")).toBeNull()

    registry.dispose(node)
    expect(log.sort()).toEqual(["a", "b"])
    expect(registry.has(node)).toBe(false)
    registry.dispose(node) // No-op the second time.
    expect(log.length).toBe(2)
  })

  it("tracks non-Node targets", () => {
    const registry = new Subscriptions
    const target = {}
    const log: string[] = []
    registry.track(target, "k", sub(log, "k"))
    expect(registry.has(target)).toBe(true)
    registry.release(target, "k")
    expect(log).toEqual(["k"])
    expect(registry.has(target)).toBe(false)
  })

  it("releases every entry under a key — at the head and further down", () => {
    const registry = new Subscriptions
    const node = document.createElement("div")
    const log: string[] = []
    registry.track(node, "x", sub(log, "x1"))
    registry.track(node, "y", sub(log, "y"))
    registry.track(node, "x", sub(log, "x2"))
    registry.track(node, "x", sub(log, "x3"))

    registry.release(node, "x")
    expect(log.sort()).toEqual(["x1", "x2", "x3"])
    expect(registry.find(node, "x")).toBeNull()
    expect(registry.find(node, "y")).not.toBeNull()
  })

  it("replace() swaps the entry and drops duplicates under the same key", () => {
    const registry = new Subscriptions
    const node = document.createElement("div")
    const log: string[] = []
    registry.track(node, "x", sub(log, "x1"))
    registry.track(node, "y", sub(log, "y"))
    registry.track(node, "x", sub(log, "x2"))

    const next = sub(log, "next")
    registry.replace(node, "x", next)
    expect(log.sort()).toEqual(["x1", "x2"])
    expect(registry.find(node, "x")).toBe(next)

    registry.replace(node, "z", sub(log, "z"))
    expect(registry.find(node, "z")).not.toBeNull()
  })

  it("reusable() returns the callback only for the same kind", () => {
    const registry = new Subscriptions
    const node = document.createElement("div")
    const callback = () => { }
    registry.track(node, "k", sub([], "k"), callback, 1)

    expect(registry.reusable(node, "k", 1)).toBe(callback)
    expect(registry.reusable(node, "k", 2)).toBeNull()
    expect(registry.reusable(node, "other", 1)).toBeNull()
  })

  it("collects bound targets into the tracking sink, nested windows restore the outer one", () => {
    const registry = new Subscriptions
    const outer = new OffsetSet<object>()
    const inner = new OffsetSet<object>()
    const [a, b, c] = [{}, {}, {}]

    const top = beginTracking(outer)
    registry.track(a, "k", sub([], "a"))
    const previous = beginTracking(inner)
    registry.replace(b, "k", sub([], "b"))
    noteNestedLiveList()
    expect(endTracking(previous)).toBe(true)
    registry.track(c, "k", sub([], "c"))
    endTracking(top)

    expect(inner.size).toBe(1)
    expect(inner.at(0)).toBe(b)
    expect(outer.size).toBe(2)
  })

  it("a nested window does not erase the outer window's dynamic-region note", () => {
    const outer = new OffsetSet<object>()
    const top = beginTracking(outer)
    noteNestedLiveList() // e.g. a class component mounted inside the outer row.
    const previous = beginTracking(new OffsetSet<object>()) // e.g. an inner list creating its rows.
    expect(endTracking(previous)).toBe(false)
    expect(endTracking(top)).toBe(true)
  })
})

describe("group node helpers", () => {
  const text = (value: string) => document.createTextNode(value)

  it("resolves first/last real node through nested groups", () => {
    const inner = new Group
    const a = text("a"), b = text("b"), c = text("c")
    inner.append(b, c)
    const outer = new Group
    outer.append(a, inner)

    expect(firstNodeOf(outer)).toBe(a)
    expect(lastNodeOf(outer)).toBe(c)
    expect(groupNodes(outer).length).toBe(2)
  })

  it("falls back to the group itself when it is empty", () => {
    const empty = new Group
    expect(firstNodeOf(empty)).toBe(empty)
    expect(lastNodeOf(empty)).toBe(empty)
  })

  it("flattens groups recursively and keeps empty groups as handles", () => {
    const a = text("a"), b = text("b"), c = text("c")
    const inner = new Group
    inner.append(b)
    const outer = new Group
    outer.append(inner, c)
    const empty = new Group
    const plain = [a]

    expect(flattenGroups(plain)).toBe(plain) // No copy when nothing to flatten.
    expect(flattenGroups([a, outer, empty])).toEqual([a, b, c, empty])
  })

  it("appendFlat appends the nodes a group shows, in order", () => {
    const parent = document.createElement("div")
    const group = new Group
    group.append(text("1"), text("2"))
    const single = new Group
    single.append(text("3"))

    appendFlat(parent, group)
    appendFlat(parent, single)
    appendFlat(parent, new Group)
    appendFlat(parent, text("4"))

    expect(parent.textContent).toBe("1234")
    expect(parent.childNodes.length).toBe(5) // The empty group stays as its own handle.
  })
})

describe("Life", () => {
  it("enters and exits once, aborting the scope signal on exit", () => {
    const life = new Life
    const events: string[] = []
    life.when("enter").subscribe(() => events.push("enter"))
    life.when("exit").subscribe(() => events.push("exit"))

    let signal: AbortSignal | null = null
    life.scoped(() => events.push("scoped-before-enter")) // Ignored while not alive.

    life.enter(); life.enter()
    life.scoped(s => { signal = s })
    expect(signal!.aborted).toBe(false)
    life.exit(); life.exit()

    expect(events).toEqual(["enter", "exit"])
    expect(signal!.aborted).toBe(true)
  })

  it("runs scoped cleanups on exit and survives throwing ones", () => {
    const error = spyOn(console, "error").mockImplementation(() => { })
    const life = new Life
    const cleaned: string[] = []
    life.enter()
    life.scoped(() => () => { throw new Error("cleanup") })
    life.scoped(() => () => cleaned.push("b"))
    life.scoped(() => { throw new Error("setup") })
    life.exit()

    expect(cleaned).toEqual(["b"])
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()

    // A second cycle starts fresh.
    life.enter(); life.exit()
    expect(cleaned).toEqual(["b"])
  })

  it("adopts onEnter/onExit/startup logic", () => {
    const life = new Life
    const events: string[] = []
    life.adopt({
      onEnter: () => events.push("enter"),
      onExit: () => events.push("exit"),
      startup: signal => { events.push("startup"); signal.addEventListener("abort", () => events.push("abort")) },
    })
    life.enter()
    life.exit()
    expect(events).toEqual(["enter", "startup", "abort", "exit"])
  })

  it("unsubscribes listeners", () => {
    const life = new Life
    let calls = 0
    life.when("enter").subscribe(() => calls++).unsubscribe()
    life.enter()
    expect(calls).toBe(0)
  })
})

describe("Lifecycle", () => {
  it("FSM form forwards enter/exit", () => {
    const events: string[] = []
    const lifecycle = new Lifecycle({ onEnter: () => events.push("in"), onExit: () => events.push("out") })
    lifecycle.enter(); lifecycle.exit()
    expect(events).toEqual(["in", "out"])
  })

  it("signal form aborts the previous signal on re-enter and on exit", () => {
    const signals: AbortSignal[] = []
    const lifecycle = new Lifecycle((signal: AbortSignal) => { signals.push(signal) })
    lifecycle.enter()
    lifecycle.enter()
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
    lifecycle.exit()
    expect(signals[1].aborted).toBe(true)
  })

  it("cleanable form runs the cleanup on exit", () => {
    let cleaned = 0
    const lifecycle = new Lifecycle(() => () => { cleaned++ })
    lifecycle.enter(); lifecycle.exit(); lifecycle.exit()
    expect(cleaned).toBe(1)
  })

  it("cleanable form tolerates an effect without a cleanup", () => {
    const lifecycle = new Lifecycle((() => { }) as never)
    lifecycle.enter()
    expect(() => lifecycle.exit()).not.toThrow()
  })

  it("cleanable form does not lose a cleanup when entered twice", () => {
    let cleaned = 0
    const lifecycle = new Lifecycle(() => () => { cleaned++ })
    lifecycle.enter(); lifecycle.enter(); lifecycle.exit()
    expect(cleaned).toBe(2)
  })
})
