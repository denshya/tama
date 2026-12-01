import { describe, expect, it, spyOn } from "bun:test"
import { State, StateArray } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import Mount from "../src/Mount"

const html = (node: Node) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

function mount(jsx: unknown, inflator = new WebInflator) {
  const root = document.createElement("div")
  const node = inflator.inflate(jsx as never) as Node | null
  if (node != null) root.append(node)
  document.body.replaceChildren(root)
  return root
}

describe("JSX detection", () => {
  it("does not treat plain objects with a `type` field as JSX", () => {
    expect(() => mount(<div>{[{ type: "user", name: "x" } as any]}</div>)).toThrow(TypeError)
  })

  it("still renders JSX created by the runtime", () => {
    expect(html(mount(<div>{[<b>x</b>]}</div>))).toBe("<div><b>x</b></div>")
  })
})

describe("Mount guards", () => {
  it("toggle an element whose parent is a fragment", () => {
    const shown = new State(true)
    const fragment = document.createDocumentFragment()
    fragment.append(new WebInflator().inflate(<b mounted={shown}>x</b>) as Node)
    shown.set(false)
    expect(fragment.firstChild?.nodeType).toBe(Node.COMMENT_NODE)
    shown.set(true)
    expect(fragment.firstChild?.nodeName).toBe("B")
  })

  it("do not write `valid` onto the user's state", () => {
    const shown = new State(true)
    mount(<b mounted={shown}>x</b>)
    Mount.If(new State(1))
    expect("valid" in shown).toBe(false)

    const value = new State<number | null>(1)
    Mount.If(value)
    expect("valid" in value).toBe(false)
  })

  it("two guards on one state with different conditions do not interfere", () => {
    const value = new State<number | null>(null)
    const root = mount(<div><i mounted={Mount.If(value)}>if</i><u mounted={Mount.Unless(value)}>unless</u></div>)
    expect(html(root)).toBe("<div><u>unless</u></div>")
    value.set(1)
    expect(html(root)).toBe("<div><i>if</i></div>")
  })

  it("a plain state as `mounted` on a component works", () => {
    const shown = new State(false)
    function Comp(this: any) { void this; return <b>c</b> }
    const root = mount(<div><Comp mounted={shown} /></div>)
    expect(html(root)).toBe("<div></div>")
    shown.set(true)
    expect(html(root)).toBe("<div><b>c</b></div>")
  })
})

describe("Delegated events", () => {
  it("call function handlers with the element as `this`", () => {
    let self: unknown = null
    const button = mount(<button on={{ click: function (this: unknown) { self = this } }} />).firstChild as HTMLButtonElement
    button.click()
    expect(self).toBe(button)
  })

  it("stopImmediatePropagation stops the element's remaining handlers and its ancestors", () => {
    const calls: string[] = []
    const root = mount(
      <section on={{ click: () => calls.push("section") }}>
        <button on={{ click: [(event: Event) => { calls.push("first"); event.stopImmediatePropagation() }, () => calls.push("second")] }} />
      </section>
    )
    ;(root.querySelector("button") as HTMLButtonElement).click()
    expect(calls).toEqual(["first"])
  })
})

describe("Component views", () => {
  it("view.set() applies synchronously", () => {
    let component: any
    function Comp(this: any) { component = this; return <i>one</i> }
    const root = mount(<Comp />)
    component.view.set(<i>two</i>)
    expect(html(root)).toBe("<i>two</i>")
  })

  it("a viewScheduler flag defers and coalesces view swaps", () => {
    const pending: (() => void)[] = []
    const inflator = new WebInflator
    inflator.flags.viewScheduler = apply => void pending.push(apply)
    let component: any
    function Comp(this: any) { component = this; return <i>one</i> }
    const root = mount(<Comp />, inflator)

    component.view.set(<i>two</i>)
    component.view.set(<i>three</i>)
    expect(html(root)).toBe("<i>one</i>")
    expect(pending.length).toBe(1)
    pending[0]()
    expect(html(root)).toBe("<i>three</i>")
  })

  it("view.set() stores a function instead of calling it as an updater", () => {
    let component: any
    function Comp(this: any) { component = this; return <i>one</i> }
    mount(<Comp />)
    let called = false
    const view = () => { called = true; return <b /> }
    component.view.set(view)
    expect(called).toBe(false)
    expect(component.view.get()).toBe(view)
  })
})

describe("Async component errors", () => {
  it("a rejecting async component reaches the parent's tree.catch", async () => {
    const error = spyOn(console, "error").mockImplementation(() => { })
    let caught: unknown = null
    async function Broken(): Promise<never> { throw new Error("async boom") }
    function Parent(this: any) {
      this.tree.catch((thrown: unknown) => { caught = thrown })
      return <section><Broken /></section>
    }
    mount(<Parent />)
    await new Promise(resolve => setTimeout(resolve, 10))
    expect((caught as Error)?.message).toBe("async boom")
    error.mockRestore()
  })
})

describe("Form binding release", () => {
  it("a released input stops writing to its state and drops its property override", () => {
    const value = new State("a")
    const input = new WebInflator().inflate(<input value={value} />) as HTMLInputElement
    WebInflator.dispose(input)

    input.value = "typed"
    input.dispatchEvent(new Event("input"))
    expect(value.get()).toBe("a")
    expect(Object.getOwnPropertyDescriptor(input, "value")).toBeUndefined()
  })
})

describe("Component disposal", () => {
  function Owner(this: any, props: { log: string[], name: string }) {
    this.disposal.add(() => props.log.push(props.name))
    return <b>{props.name}</b>
  }

  it("runs when the list row holding the component is removed", () => {
    const log: string[] = []
    const rows = new StateArray<unknown>([<Owner log={log} name="a" />, <Owner log={log} name="b" />])
    mount(<ul>{rows}</ul>)
    rows.set(rows.get().slice(1))
    expect(log).toEqual(["a"])
  })

  it("runs for a component nested inside a removed row", () => {
    const log: string[] = []
    const rows = new StateArray<unknown>([<li><Owner log={log} name="nested" /></li>])
    mount(<ul>{rows}</ul>)
    rows.set([])
    expect(log).toEqual(["nested"])
  })

  it("runs for a component that is the only child of a removed row", () => {
    const log: string[] = []
    const rows = new StateArray<unknown>([<li><span><Owner log={log} name="deep" /></span></li>])
    mount(<ul>{rows}</ul>)
    rows.set([])
    expect(log).toEqual(["deep"])
  })

  it("does not run while the component stays", () => {
    const log: string[] = []
    const rows = new StateArray<unknown>([<Owner log={log} name="a" />])
    mount(<ul>{rows}</ul>)
    rows.set([...rows.get(), <b>x</b>])
    expect(log).toEqual([])
  })
})

describe("Async components in lists", () => {
  it("an async function component renders as a list row", async () => {
    async function Loads(this: any) { this.disposal; return <b>loaded</b> }
    const rows = new StateArray<unknown>([<Loads />])
    const root = mount(<ul>{rows}</ul>)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(root.textContent).toBe("loaded")
  })
})
