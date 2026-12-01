import { describe, expect, it } from "bun:test"
import { State, StateArray } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import { flushReleases, pendingReleases } from "../src/ReleaseQueue"

function deferredInflator() {
  const inflator = new WebInflator
  inflator.flags.deferRelease = true
  return inflator
}

describe("Deferred release (flags.deferRelease)", () => {
  it("removes from the DOM right away and releases bindings on flush", () => {
    // One state per row — rows sharing a state instance hit a separate archetype-clone binding issue.
    const classNames = [new State("on"), new State("on")]
    const list = new StateArray(classNames.map(className => <li className={className}>x</li>))
    const ul = deferredInflator().inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    const removed = [...ul.children] as HTMLElement[]
    list.set([])
    expect(ul.children.length).toBe(0)
    expect(pendingReleases()).toBeGreaterThan(0)

    for (const className of classNames) className.set("pending")
    for (const row of removed) expect(row.className).toBe("pending") // Not released yet.

    flushReleases()
    expect(pendingReleases()).toBe(0)
    for (const className of classNames) className.set("off")
    for (const row of removed) expect(row.className).toBe("pending")
  })

  it("releases on its own once idle", async () => {
    const classNames = Array.from({ length: 40 }, () => new State("on"))
    const list = new StateArray(classNames.map(className => <li className={className}>x</li>))
    const ul = deferredInflator().inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    const removed = [...ul.children] as HTMLElement[]
    for (const className of classNames) className.set("live")
    for (const row of removed) expect(row.className).toBe("live")

    list.set([])
    await new Promise(resolve => setTimeout(resolve, 300))

    expect(pendingReleases()).toBe(0)
    for (const className of classNames) className.set("off")
    for (const row of removed) expect(row.className).toBe("live")
  })

  it("skips nodes that are back in the document by flush time", () => {
    const className = new State("on")
    const row = <li className={className}>cached</li>
    const inflator = deferredInflator()
    const list = new StateArray([row])
    const ul = inflator.inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    const node = ul.firstElementChild as HTMLElement
    list.set([])
    document.body.append(node) // Reattached before the release ran.

    flushReleases()
    className.set("still-live")
    expect(node.className).toBe("still-live")
  })

  it("releases component rows through the deferred subtree walk", async () => {
    const label = new State("a")
    function Row(this: any) { return <p>{label}</p> }
    const list = new StateArray<unknown>([<Row />])
    const div = deferredInflator().inflate(<div>{list}</div>) as HTMLElement
    document.body.replaceChildren(div)

    const p = div.querySelector("p")!
    list.set([])
    expect(div.children.length).toBe(0)

    flushReleases()
    label.set("b")
    expect(p.textContent).toBe("a")
  })

  it("stays synchronous by default", () => {
    const className = new State("on")
    const list = new StateArray([<li className={className}>a</li>])
    const ul = new WebInflator().inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    const removed = ul.firstElementChild as HTMLElement
    list.set([])
    expect(pendingReleases()).toBe(0)
    className.set("off")
    expect(removed.className).toBe("on")
  })
})

describe("Deferred removal (flags.deferRemoval)", () => {
  function inflatorWith(deferRelease: boolean) {
    const inflator = new WebInflator
    inflator.flags.deferRemoval = true
    inflator.flags.deferRelease = deferRelease
    return inflator
  }
  const visible = (parent: Element) => [...parent.children].filter(child => (child as HTMLElement).style.display !== "none").map(child => child.textContent).join(",")

  it("hides a removed row at once and removes it on flush", () => {
    const list = new StateArray([<li>a</li>, <li>b</li>, <li>c</li>])
    const ul = inflatorWith(false).inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    list.set(list.get().slice(0, 1))
    expect(ul.children.length).toBe(3)
    expect(visible(ul)).toBe("a")

    flushReleases()
    expect(ul.children.length).toBe(1)
    expect(ul.textContent).toBe("a")
  })

  it("keeps the order when rows are added before the removal runs", () => {
    const a = <li>a</li>
    const list = new StateArray<unknown>([a, <li>b</li>, <li>c</li>])
    const ul = inflatorWith(false).inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    list.set([a])
    list.set([a, <li>x</li>, <li>y</li>])
    expect(visible(ul)).toBe("a,x,y")

    list.set([])
    list.set([<li>z</li>])
    expect(visible(ul)).toBe("z")

    flushReleases()
    expect(ul.innerHTML).toBe("<li>z</li>")
  })

  it("rebuilds a row in place and releases the old one with both flags", () => {
    const className = new State("on")
    const list = new StateArray<unknown>([<li className={className}>old</li>])
    const ul = inflatorWith(true).inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)
    const old = ul.firstElementChild as HTMLElement

    list.set([<p>new</p>])
    expect(visible(ul)).toBe("new")

    flushReleases()
    expect(ul.innerHTML).toBe("<p>new</p>")
    className.set("off")
    expect(old.className).toBe("on")
  })
})
