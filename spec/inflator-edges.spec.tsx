import { describe, expect, it, spyOn } from "bun:test"
import { State } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"

const html = (node: Node) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

function mount(jsx: unknown, inflator = new WebInflator) {
  const root = document.createElement("div")
  const node = inflator.inflate(jsx as never) as Node | null
  if (node != null) root.append(node)
  document.body.replaceChildren(root)
  return root
}

describe("Observable children with non-text values", () => {
  it("a state that starts as null renders nothing, then its value", () => {
    const value = new State<string | null>(null)
    const root = mount(<div>a{value}b</div>)
    expect(root.textContent).toBe("ab")
    value.set("x")
    expect(root.textContent).toBe("axb")
  })

  it("a root-level state that starts as null does not throw", () => {
    expect(() => new WebInflator().inflate(new State<unknown>(null))).not.toThrow()
  })

  it("a state holding JSX renders as elements when it is the only child", () => {
    const view = new State<unknown>(<b>x</b>)
    const root = mount(<div>{view}</div>)
    expect(html(root)).toBe("<div><b>x</b></div>")
    view.set(<i>y</i>)
    expect(html(root)).toBe("<div><i>y</i></div>")
  })

  it("a state holding JSX among siblings swaps through null and back", () => {
    const view = new State<unknown>(<b>x</b>)
    const root = mount(<div>[{view}]</div>)
    expect(html(root)).toBe("<div>[<b>x</b>]</div>")
    view.set(null)
    expect(html(root)).toBe("<div>[]</div>")
    view.set(<i>y</i>)
    expect(html(root)).toBe("<div>[<i>y</i>]</div>")
  })

  it("a root-level state holding JSX swaps through null and back", () => {
    const view = new State<unknown>(<b>x</b>)
    const root = mount(view)
    view.set(null)
    expect(html(root)).toBe("")
    view.set(<i>y</i>)
    expect(html(root)).toBe("<i>y</i>")
  })

  it("a state holding a Node follows the state", () => {
    const first = document.createElement("b")
    const second = document.createElement("i")
    const view = new State<Node>(first)
    const root = mount(<div>[{view}]</div>)
    expect(html(root)).toBe("<div>[<b></b>]</div>")
    view.set(second)
    expect(html(root)).toBe("<div>[<i></i>]</div>")
  })

  it("throws a TypeError for unsupported JSX types", () => {
    expect(() => new WebInflator().inflateJSX({ type: 42, props: {} } as never)).toThrow(TypeError)
  })
})

describe("Iterable children", () => {
  it("renders Set and generator children", () => {
    function* gen() { yield <i>1</i>; yield <i>2</i> }
    const root = mount(<div><ul>{new Set([<li>a</li>, <li>b</li>])}</ul><p>{gen()}</p></div>)
    expect(html(root)).toBe("<div><ul><li>a</li><li>b</li></ul><p><i>1</i><i>2</i></p></div>")
  })
})

describe("Style and aria binding", () => {
  it("binds CSS custom properties, static and reactive", () => {
    const gap = new State("4px")
    const el = new WebInflator().inflate(<div style={{ "--gap": gap, "--static": "1px", color: "red", margin: null }} />) as HTMLElement
    expect(el.style.getPropertyValue("--gap")).toBe("4px")
    expect(el.style.getPropertyValue("--static")).toBe("1px")
    expect(el.style.color).toBe("red")
    gap.set("8px")
    expect(el.style.getPropertyValue("--gap")).toBe("8px")
  })

  it("binds aria properties from a record", () => {
    const label = new State("first")
    const el = new WebInflator().inflate(<div aria={{ ariaLabel: label }} />) as any
    expect(el.ariaLabel).toBe("first")
    label.set("second")
    expect(el.ariaLabel).toBe("second")
  })
})

describe("`mounted` guard", () => {
  it("an element that starts unmounted appears when the guard turns valid", () => {
    const shown = new State(false)
    const root = mount(<div>a<b mounted={shown}>x</b>c</div>)
    expect(html(root)).toBe("<div>ac</div>")
    shown.set(true)
    expect(html(root)).toBe("<div>a<b>x</b>c</div>")
    shown.set(false)
    expect(html(root)).toBe("<div>ac</div>")
  })

  it("toggles an element that sits directly inside a fragment root", () => {
    const shown = new State(true)
    const root = mount(<><b mounted={shown}>x</b></>)
    expect(html(root)).toBe("<b>x</b>")
    shown.set(false)
    expect(html(root)).toBe("")
  })
})

describe("Flags", () => {
  it("skipAsync renders nothing for async components", () => {
    async function Async() { return <b>late</b> }
    const inflator = new WebInflator
    inflator.flags.skipAsync = true
    const root = mount(<div>a<Async />b</div>, inflator)
    expect(html(root)).toBe("<div>ab</div>")
  })
})

describe("Delegated events", () => {
  it("handlers see the bound element as currentTarget", () => {
    let currentTarget: EventTarget | null = null
    const button = new WebInflator().inflate(<button on={{ click: (event: Event) => { currentTarget = event.currentTarget } }} />) as HTMLButtonElement
    document.body.replaceChildren(button)
    button.click()
    expect(currentTarget).toBe(button as never)
  })

  it("fire for elements inside a shadow root", () => {
    let clicks = 0
    const host = document.createElement("div")
    document.body.replaceChildren(host)
    const shadow = host.attachShadow({ mode: "open" })
    const button = new WebInflator().inflate(<button on={{ click: () => clicks++ }} />) as HTMLButtonElement
    shadow.append(button)

    button.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
    expect(clicks).toBe(1)
  })

  // Delegation listens on `document`, so a detached element's events never reach it — by design.
  it.todo("fire for an element that is not in the document", () => {
    let clicks = 0
    const button = new WebInflator().inflate(<button on={{ click: () => clicks++ }} />) as HTMLButtonElement
    button.click()
    expect(clicks).toBe(1)
  })
})

describe("Custom JSX attributes across components", () => {
  it("are inherited by class components and stay local to them when added inside", () => {
    const parent = new WebInflator
    parent.jsxAttributes.set("tag" as never, (context: any) => context.bind("id", "tag-" + context.value))

    function Child(this: any) {
      this.inflator.jsxAttributes.set("local" as never, (context: any) => context.bind("title", context.value))
      const props: any = { tag: "child", local: "L" }
      return <span {...props} />
    }
    const outside: any = { local: "outside" }
    const root = mount(<div><Child /><i {...outside} /></div>, parent)
    const span = root.querySelector("span") as HTMLElement
    const italic = root.querySelector("i") as HTMLElement
    expect(span.id).toBe("tag-child")
    expect(span.title).toBe("L")
    expect(italic.title).toBe("")
  })
})

describe("Component errors", () => {
  it("an error inside a component reaches catch handlers of the parent tree", () => {
    const error = spyOn(console, "error").mockImplementation(() => { })
    const caught: unknown[] = []
    function Broken(this: any): never { void this; throw new Error("broken") }
    function Parent(this: any) {
      this.tree.catch((thrown: unknown) => caught.push(thrown))
      return <section><Broken /></section>
    }
    const root = mount(<Parent />)
    expect(html(root)).toBe("<section></section>")
    expect((caught[0] as Error).message).toBe("broken")
    error.mockRestore()
  })
})
