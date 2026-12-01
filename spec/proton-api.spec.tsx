import { describe, expect, it, spyOn } from "bun:test"
import { State } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import Tama from "../src/Proton/Proton"
import { ProtonRef } from "../src/Proton/ProtonRef"
import { ProtonSwitch, ProtonSwitchWebInflator } from "../src/Proton/ProtonSwitch"

/** View swaps after the first one are scheduled on the next animation frame. */
const frame = () => new Promise(resolve => setTimeout(resolve, 40))
const html = (node: Node) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")
const T = Tama as any

function mount(jsx: unknown, inflator = new WebInflator) {
  const root = document.createElement("div")
  const node = inflator.inflate(jsx as never) as Node
  root.append(node)
  document.body.replaceChildren(root)
  return root
}

describe("Tama.Ref", () => {
  it("resolves ProtonRef, plain object, callback and arrays of refs", () => {
    const ref = new ProtonRef<number | null>(null)
    const plain = { current: 0 }
    let called = 0
    ProtonRef.resolve([ref, plain, (value: number) => { called = value }] as never, 5)
    expect(ref.current).toBe(5)
    expect(plain.current).toBe(5)
    expect(called).toBe(5)
  })

  it("ignores nullish refs", () => {
    expect(() => ProtonRef.resolve(null as never, 1)).not.toThrow()
  })

  it("assert() throws for an empty ref", () => {
    const error = spyOn(console, "error").mockImplementation(() => { })
    expect(() => ProtonRef.assert(new ProtonRef(null))).toThrow(TypeError)
    expect(() => ProtonRef.assert(new ProtonRef(1))).not.toThrow()
    error.mockRestore()
  })

  it("from() copies a ref or wraps a value", () => {
    const source = new ProtonRef(3)
    const copy = ProtonRef.from(source)
    expect(copy).not.toBe(source)
    expect(copy.current).toBe(3)
    expect(ProtonRef.from(4).current).toBe(4)
  })

  it("rebase() returns one ref for many", () => {
    const refs = [new ProtonRef(1), new ProtonRef(2)]
    const merged = ProtonRef.rebase(refs)
    expect(merged).toBeInstanceOf(ProtonRef)
    expect(merged.current).toBe(1)
    merged.current = 5
    expect(refs.map(ref => ref.current)).toEqual([5, 5])
  })

  it("JSX `ref` receives the element", () => {
    const ref = new ProtonRef<HTMLElement | null>(null)
    const node = new WebInflator().inflate(<span ref={ref} />)
    expect(ref.current).toBe(node as never)
  })
})

describe("Tama.Lazy", () => {
  function Loaded(this: any, props: { label: string }) { return <b>{props.label ?? "loaded"}</b> }

  it("renders the default export once the import resolves", async () => {
    const Lazy = T.Lazy(() => Promise.resolve({ default: Loaded }))
    const root = mount(<Lazy />)
    await frame()
    expect(html(root)).toBe("<b>loaded</b>")
  })

  it("renders a module that is the component itself", async () => {
    const Lazy = T.Lazy(() => Promise.resolve(Loaded))
    const root = mount(<Lazy />)
    await frame()
    expect(html(root)).toBe("<b>loaded</b>")
  })
})

describe("Tama.Dynamic", () => {
  let renders = 0
  function Card(props: { a: number, b: number }) {
    renders++
    return <p>{`a=${props.a} b=${props.b}`}</p>
  }

  it("renders the factory with the current prop values", () => {
    const root = mount(T.Dynamic(Card, { a: new State(1), b: 2 }))
    expect(root.textContent).toBe("a=1 b=2")
  })

  it("re-renders when a prop state changes", async () => {
    const a = new State(1)
    const root = mount(T.Dynamic(Card, { a, b: 2 }))
    a.set(5)
    await frame()
    expect(root.textContent).toBe("a=5 b=2")
  })

  it("distinguishes props whose values are swapped between keys", async () => {
    const a = new State(1)
    const b = new State(2)
    const root = mount(T.Dynamic(Card, { a, b }))
    a.set(2)
    b.set(1)
    await frame()
    expect(root.textContent).toBe("a=2 b=1")
  })

  it("reuses the rendered result when earlier props come back", async () => {
    const a = new State(1)
    const root = mount(T.Dynamic(Card, { a, b: 0 }))
    a.set(2)
    await frame()
    const before = renders
    a.set(1)
    await frame()
    expect(root.textContent).toBe("a=1 b=0")
    expect(renders).toBe(before)
  })
})

describe("Tama.Switch", () => {
  it("tracks the current case and notifies subscribers", () => {
    const switcher = new ProtonSwitch({ banned: "B", default: "D" })
    expect(switcher.current).toEqual({ key: "default", value: "D" })

    const seen: unknown[] = []
    const target = new State<unknown>(null)
    switcher.sets(value => seen.push(value))
    switcher.sets(target)

    switcher.set("banned")
    expect(seen).toEqual(["B"])
    expect(target.get()).toBe("B")
  })

  function switchInflator() {
    const inflator = new WebInflator
    inflator.adapters.add(ProtonSwitchWebInflator)
    return inflator
  }

  it("swaps element cases in place among siblings", () => {
    const switcher = new ProtonSwitch({ a: <b>A</b>, default: <i>D</i> })
    const root = mount(<div>Status: {switcher}</div>, switchInflator())
    expect(html(root)).toBe("<div>Status: <i>D</i></div>")

    switcher.set("a")
    expect(html(root)).toBe("<div>Status: <b>A</b></div>")
    switcher.set("default")
    expect(html(root)).toBe("<div>Status: <i>D</i></div>")
  })

  it("swaps text cases", () => {
    const switcher = new ProtonSwitch({ done: "Done", default: "Loading" })
    const root = mount(<div>Status: {switcher}</div>, switchInflator())
    expect(root.textContent).toBe("Status: Loading")
    switcher.set("done")
    expect(root.textContent).toBe("Status: Done")
  })

  it("renders as the only child of an element", () => {
    const switcher = new ProtonSwitch({ a: <b>A</b>, default: <i>D</i> })
    const root = mount(<div>{switcher}</div>, switchInflator())
    expect(html(root)).toBe("<div><i>D</i></div>")
  })

  it("passes other values through the adapter", () => {
    const root = mount(<div>{"plain"}</div>, switchInflator())
    expect(html(root)).toBe("<div>plain</div>")
  })
})
