import { describe, expect, it } from "bun:test"
import { State, StateArray } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import { flushReleases } from "../src/ReleaseQueue"

/**
 * Differential test of list reconciliation: random item sequences are applied one after another
 * and after every step the DOM must equal what the current array describes, and every observable
 * item must hold exactly as many subscriptions as it has rendered occurrences — removed rows release.
 */

const html = (node: Node) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

/** Deterministic PRNG (mulberry32) so failures are reproducible from the seed. */
function random(seed: number) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

/** Observable that counts its live subscriptions. */
class Probe {
  active = 0
  constructor(readonly value: string) { }
  get() { return this.value }
  subscribe(_next: (value: string) => void) {
    this.active++
    let live = true
    return { unsubscribe: () => { if (live) { live = false; this.active-- } } }
  }
}

function Cls(this: unknown, props: { v: string }) { void this; return <em>{props.v}</em> }

type Kind = "text" | "null" | "b" | "classed" | "fragment" | "arrow" | "class" | "probe" | "probeChild" | "nested" | "liveChild"
const KINDS: Kind[] = ["text", "null", "b", "classed", "fragment", "arrow", "class", "probe", "probeChild", "nested", "liveChild"]
const LETTERS = ["a", "b", "c"]

interface Item { value: unknown, html: string, probe: Probe | null }

function makeItem(kind: Kind, letter: string, probes: Probe[]): Item {
  switch (kind) {
    case "text": return { value: letter, html: letter, probe: null }
    case "null": return { value: null, html: "", probe: null }
    case "b": return { value: <b>{letter}</b>, html: `<b>${letter}</b>`, probe: null }
    case "classed": return { value: <i className={letter} title={letter === "a" ? "t" : undefined}>{letter}</i>, html: letter === "a" ? `<i class="a" title="t">a</i>` : `<i class="${letter}">${letter}</i>`, probe: null }
    case "fragment": return { value: <><s>{letter}</s><s>2</s></>, html: `<s>${letter}</s><s>2</s>`, probe: null }
    case "arrow": { const Arrow = () => <u>{letter}</u>; return { value: <Arrow />, html: `<u>${letter}</u>`, probe: null } }
    case "class": return { value: <Cls v={letter} />, html: `<em>${letter}</em>`, probe: null }
    case "probe": { const probe = new Probe(letter); probes.push(probe); return { value: probe, html: letter, probe } }
    case "probeChild": { const probe = new Probe(letter); probes.push(probe); return { value: <i>{probe}</i>, html: `<i>${letter}</i>`, probe } }
    case "nested": return { value: <p><b>{letter}</b><s>x</s></p>, html: `<p><b>${letter}</b><s>x</s></p>`, probe: null }
    case "liveChild": return { value: <p>[{new StateArray([letter, <b>{letter}</b>])}]</p>, html: `<p>[${letter}<b>${letter}</b>]</p>`, probe: null }
  }
}

type Placement = "sole child" | "between siblings" | "root group"

function setup(placement: Placement, inflator: WebInflator, list: StateArray<unknown>) {
  const root = document.createElement("div")
  document.body.replaceChildren(root)
  switch (placement) {
    case "sole child":
      root.append(inflator.inflate(<section>{list}</section>) as Node)
      return { root, wrap: (inner: string) => `<section>${inner}</section>` }
    case "between siblings":
      root.append(inflator.inflate(<section><hr />{list}<br /></section>) as Node)
      return { root, wrap: (inner: string) => `<section><hr>${inner}<br></section>` }
    case "root group":
      root.append(document.createElement("hr"), inflator.inflate(list) as Node, document.createElement("br"))
      return { root, wrap: (inner: string) => `<hr>${inner}<br>` }
  }
}

function run(seed: number, placement: Placement, flags: Partial<WebInflator["flags"]>, steps: number) {
  const next = random(seed)
  const pick = <T,>(values: readonly T[]) => values[Math.floor(next() * values.length)]

  const inflator = new WebInflator
  Object.assign(inflator.flags, flags)
  const probes: Probe[] = []
  const list = new StateArray<unknown>([])
  const { root, wrap } = setup(placement, inflator, list)

  let current: Item[] = []
  const history: string[] = []

  for (let step = 0; step < steps; step++) {
    // Mostly small edits of the previous array (keeps identity fast paths hot), sometimes a fresh one.
    let items: Item[]
    const mode = next()
    if (mode < 0.15) {
      items = []
    } else if (mode < 0.25) {
      const length = 33 + Math.floor(next() * 20) // Long enough for bulk removal.
      items = Array.from({ length }, () => makeItem(pick(KINDS), pick(LETTERS), probes))
    } else {
      items = current.slice()
      const edits = 1 + Math.floor(next() * 3)
      for (let edit = 0; edit < edits; edit++) {
        const at = Math.floor(next() * (items.length + 1))
        const op = next()
        if (op < 0.4) items.splice(at, 0, makeItem(pick(KINDS), pick(LETTERS), probes))
        else if (op < 0.7 && items.length > 0) items.splice(Math.min(at, items.length - 1), 1)
        else if (items.length > 0) items[Math.min(at, items.length - 1)] = makeItem(pick(KINDS), pick(LETTERS), probes)
      }
    }

    history.push(items.map(item => item.html || "∅").join(" "))
    list.set(items.map(item => item.value))
    flushReleases()
    current = items

    const context = `seed=${seed} placement=${placement} flags=${JSON.stringify(flags)} step=${step}\n` + history.slice(-4).join("\n")
    expect(html(root), context).toBe(wrap(items.map(item => item.html).join("")))

    const expectedActive = new Map<Probe, number>()
    for (const item of items) if (item.probe) expectedActive.set(item.probe, (expectedActive.get(item.probe) ?? 0) + 1)
    for (const probe of probes) expect(probe.active, context + `\nprobe "${probe.value}"`).toBe(expectedActive.get(probe) ?? 0)
  }

  list.set([])
  flushReleases()
  for (const probe of probes) expect(probe.active, `seed=${seed} after clearing`).toBe(0)
}

const PLACEMENTS: Placement[] = ["sole child", "between siblings", "root group"]
const FLAG_SETS: Partial<WebInflator["flags"]>[] = [{}, { deferRelease: true, deferRemoval: true }]
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8]

describe("List reconciliation (randomized differential)", () => {
  for (const placement of PLACEMENTS) {
    for (const flags of FLAG_SETS) {
      it(`${placement}, flags ${JSON.stringify(flags)}`, () => {
        for (const seed of SEEDS) run(seed, placement, flags, 60)
      })
    }
  }
})

describe("List reconciliation (focused cases)", () => {
  it("handles null items between rendered ones", () => {
    const list = new StateArray<unknown>(["a", null, "b"])
    const div = new WebInflator().inflate(<div>{list}</div>) as HTMLElement
    expect(html(div)).toBe("ab")
    list.set(["a", "x", "b"]); expect(html(div)).toBe("axb")
    list.set([null, null]); expect(html(div)).toBe("")
    list.set(["c"]); expect(html(div)).toBe("c")
  })

  it("refills an emptied list in the same position between siblings", () => {
    const list = new StateArray<unknown>([<b>1</b>])
    const div = new WebInflator().inflate(<div><hr />{list}<br /></div>) as HTMLElement
    document.body.replaceChildren(div)
    list.set([])
    list.set([<b>2</b>, <b>3</b>])
    expect(html(div)).toBe("<hr><b>2</b><b>3</b><br>")
  })

  it("renders items between siblings when the list starts empty", () => {
    const list = new StateArray<unknown>([])
    const div = new WebInflator().inflate(<div><hr />{list}<br /></div>) as HTMLElement
    document.body.replaceChildren(div)
    list.set(["a"])
    expect(html(div)).toBe("<hr>a<br>")
  })

  it("keeps the list between siblings when an update briefly removes its only row", () => {
    const list = new StateArray<unknown>(["seed"])
    const div = new WebInflator().inflate(<div><hr />{list}<br /></div>) as HTMLElement
    document.body.replaceChildren(div)
    list.set([null, "x"])
    expect(html(div)).toBe("<hr>x<br>")
  })

  it("adjacent live lists keep their positions when either empties", () => {
    const first = new StateArray<unknown>(["a"])
    const second = new StateArray<unknown>(["b"])
    const div = new WebInflator().inflate(<div>{first}{second}<hr /></div>) as HTMLElement
    document.body.replaceChildren(div)

    first.set([]); second.set(["b", "c"]); first.set(["a"])
    expect(html(div)).toBe("abc<hr>")
    second.set([]); first.set(["x", "y"]); second.set(["z"])
    expect(html(div)).toBe("xyz<hr>")
  })

  it("a live list keeps its position next to a swapping observable view", () => {
    const view = new State<unknown>(<b>1</b>)
    const list = new StateArray<unknown>([])
    const div = new WebInflator().inflate(<div>{view}{list}<hr /></div>) as HTMLElement
    document.body.replaceChildren(div)

    view.set(<i>2</i>)
    list.set(["a", "b"])
    view.set(<u>3</u>)
    expect(html(div)).toBe("<u>3</u>ab<hr>")
  })

  it("renders a class component and a live list among static siblings", () => {
    function Comp(this: unknown) { void this; return <b>c</b> }
    const div = new WebInflator().inflate(<div><Comp />{new StateArray<unknown>(["x"])}<hr /></div>) as HTMLElement
    expect(html(div)).toBe("<b>c</b>x<hr>")
  })

  it("patches a row around its inner live list, keeping the row and the list's nodes", () => {
    const tags = new StateArray<unknown>(["x", "y"])
    const rows = new StateArray<unknown>([<li><b>{"one"}</b>{tags}<i>end</i></li>])
    const ul = new WebInflator().inflate(<ul>{rows}</ul>) as HTMLElement
    document.body.replaceChildren(ul)
    const li = ul.querySelector("li")!
    const tagNode = li.childNodes[2]

    rows.set([<li><b>{"two"}</b>{tags}<i>END</i></li>])
    expect(html(ul)).toBe("<li><b>two</b>xy<i>END</i></li>")
    expect(ul.querySelector("li")).toBe(li)
    expect(li.childNodes[2]).toBe(tagNode)

    tags.set(["z"])
    expect(html(ul)).toBe("<li><b>two</b>z<i>END</i></li>")
  })

  it("a patched row follows a new inner list source and lets go of the old one", () => {
    const first = new StateArray<unknown>(["a"])
    const second = new StateArray<unknown>(["b", "c"])
    const rows = new StateArray<unknown>([<li>[{first}]</li>])
    const ul = new WebInflator().inflate(<ul>{rows}</ul>) as HTMLElement
    document.body.replaceChildren(ul)
    const li = ul.querySelector("li")!

    rows.set([<li>[{second}]</li>])
    expect(ul.querySelector("li")).toBe(li)
    expect(html(ul)).toBe("<li>[bc]</li>")
    first.set(["stale"])
    second.set(["d"])
    expect(html(ul)).toBe("<li>[d]</li>")
  })

  it("rebuilds a row whose live list moved or that has several live lists", () => {
    const a = new StateArray<unknown>(["a"])
    const b = new StateArray<unknown>(["b"])
    const rows = new StateArray<unknown>([<li>{a}<i>1</i></li>])
    const ul = new WebInflator().inflate(<ul>{rows}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    rows.set([<li><i>1</i>{a}</li>])
    expect(html(ul)).toBe("<li><i>1</i>a</li>")
    rows.set([<li>{a}{b}</li>])
    expect(html(ul)).toBe("<li>ab</li>")
    rows.set([<li>{b}{a}</li>])
    expect(html(ul)).toBe("<li>ba</li>")
  })

  describe("rows with several live lists", () => {
    function setup(row: (a: unknown, b: unknown, c: unknown, label: string) => unknown) {
      const lists = [new StateArray<unknown>(["a1"]), new StateArray<unknown>(["b1", "b2"]), new StateArray<unknown>([])]
      const rows = new StateArray<unknown>([row(lists[0], lists[1], lists[2], "x")])
      const ul = new WebInflator().inflate(<ul>{rows}</ul>) as HTMLElement
      document.body.replaceChildren(ul)
      return { lists, rows, ul }
    }

    it("adjacent lists keep their order through updates, emptying and refilling", () => {
      const { lists: [a, b, c], ul } = setup((a, b, c) => <li>{a}{b}{c}</li>)
      expect(html(ul)).toBe("<li>a1b1b2</li>")

      c.set(["c1"]); expect(html(ul)).toBe("<li>a1b1b2c1</li>")
      b.set([]); expect(html(ul)).toBe("<li>a1c1</li>")
      a.set([]); expect(html(ul)).toBe("<li>c1</li>")
      b.set(["B"]); expect(html(ul)).toBe("<li>Bc1</li>")
      a.set(["A1", "A2"]); expect(html(ul)).toBe("<li>A1A2Bc1</li>")
      c.set([]); b.set([]); a.set([]); expect(html(ul)).toBe("<li></li>")
      c.set(["C"]); a.set(["A"]); b.set(["B"]); expect(html(ul)).toBe("<li>ABC</li>")
    })

    it("lists with elements in between keep the elements in place", () => {
      const { lists: [a, b, c], ul } = setup((a, b, c, label) => <li><i>{label}</i>{a}<hr />{b}<b>mid</b>{c}<s>end</s></li>)
      expect(html(ul)).toBe("<li><i>x</i>a1<hr>b1b2<b>mid</b><s>end</s></li>")

      c.set(["c1", "c2"]); expect(html(ul)).toBe("<li><i>x</i>a1<hr>b1b2<b>mid</b>c1c2<s>end</s></li>")
      b.set([]); expect(html(ul)).toBe("<li><i>x</i>a1<hr><b>mid</b>c1c2<s>end</s></li>")
      a.set([<u>A</u>]); expect(html(ul)).toBe("<li><i>x</i><u>A</u><hr><b>mid</b>c1c2<s>end</s></li>")
      b.set(["B1"]); expect(html(ul)).toBe("<li><i>x</i><u>A</u><hr>B1<b>mid</b>c1c2<s>end</s></li>")
    })

    it("a patched row with the same lists keeps rendering and following them", () => {
      const { lists: [a, b, c], rows, ul } = setup((a, b, c, label) => <li><i>{label}</i>{a}<hr />{b}{c}</li>)
      rows.set([<li><i>y</i>{a}<hr />{b}{c}</li>])
      expect(html(ul)).toBe("<li><i>y</i>a1<hr>b1b2</li>")

      a.set(["A"]); b.set([]); c.set(["C"])
      expect(html(ul)).toBe("<li><i>y</i>A<hr>C</li>")
    })

    it("a patched row with new lists follows them and lets go of the old ones", () => {
      const { lists: [a, b, c], rows, ul } = setup((a, b, c) => <li>{a}<hr />{b}{c}</li>)
      const [d, e, f] = [new StateArray<unknown>(["d"]), new StateArray<unknown>([]), new StateArray<unknown>(["f1", "f2"])]
      rows.set([<li>{d}<hr />{e}{f}</li>])
      expect(html(ul)).toBe("<li>d<hr>f1f2</li>")

      a.set(["stale"]); b.set(["stale"]); c.set(["stale"])
      e.set(["E"])
      expect(html(ul)).toBe("<li>d<hr>Ef1f2</li>")
    })

    it("sibling rows stay in order while their lists change", () => {
      const lists = [new StateArray<unknown>(["1"]), new StateArray<unknown>(["2"])]
      const rows = new StateArray<unknown>(lists.map((list, index) => <li>{list}<b>{index}</b>{new StateArray<unknown>(["z"])}</li>))
      const ul = new WebInflator().inflate(<ul>{rows}</ul>) as HTMLElement
      document.body.replaceChildren(ul)

      lists[0].set([])
      lists[1].set(["2a", "2b"])
      expect(html(ul)).toBe("<li><b>0</b>z</li><li>2a2b<b>1</b>z</li>")
    })
  })

  it("removes a long tail in one go and keeps the rest bound", () => {
    const labels = Array.from({ length: 50 }, (_, index) => new State(String(index)))
    const list = new StateArray<unknown>(labels.map(label => <li>{label}</li>))
    const ul = new WebInflator().inflate(<ul>{list}</ul>) as HTMLElement
    document.body.replaceChildren(ul)

    list.set(list.get().slice(0, 5))
    expect(ul.children.length).toBe(5)
    labels[0].set("zero")
    expect(ul.children[0].textContent).toBe("zero")
  })

  it("a patched row removes an attribute whose new value is nullish", () => {
    const list = new StateArray<unknown>([<i title="t">a</i>])
    const section = new WebInflator().inflate(<section>{list}</section>) as HTMLElement
    list.set([<i title={undefined}>a</i>])
    expect(html(section)).toBe("<i>a</i>")
    list.set([<i title="t">a</i>, <i title={null as never}>b</i>]) // Second row is cloned from the archetype.
    expect(html(section)).toBe(`<i title="t">a</i><i>b</i>`)
  })

  it("a row patched from another tag drops attributes the new descriptor lacks", () => {
    const list = new StateArray<unknown>([document.createElement("div")])
    ;(list.get()[0] as HTMLElement).className = "raw"
    const section = new WebInflator().inflate(<section>{list}</section>) as HTMLElement
    list.set([<div />])
    expect(html(section)).toBe("<div></div>")
  })

  it("does not mutate a raw DOM node the user passed as an item", () => {
    const raw = document.createElement("div")
    raw.className = "raw"
    const list = new StateArray<unknown>([raw])
    new WebInflator().inflate(<section>{list}</section>)
    list.set([<div title="new" />])
    expect(raw.className).toBe("raw")
    expect(raw.title).toBe("")
  })

  it("releases bindings created by a component view swap inside a row that also holds an inner list", async () => {
    const probe = new Probe("p")
    const swap = new State(false)
    function Swapper(this: any) {
      swap.subscribe(on => this.view.set(on ? <i>{probe}</i> : <b>off</b>))
      return <b>off</b>
    }
    const inner = new StateArray<unknown>(["x"])
    const rows = new StateArray<unknown>([<div><Swapper /><span>{inner}</span></div>])
    const ul = new WebInflator().inflate(<section>{rows}</section>) as HTMLElement
    document.body.replaceChildren(ul)

    swap.set(true)
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(probe.active).toBe(1)

    rows.set([])
    expect(probe.active).toBe(0)
  })
})
