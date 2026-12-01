import { describe, expect, it } from "bun:test"
import WebInflator from "../src/Inflator/web/WebInflator"
import { JSXTemplate, jsxTemplate } from "../src/JSXTemplate"
import WebJSXSerializer from "../src/jsx/JSXSerializer"
import Mount from "../src/Mount"

import { State, StateArray } from "@denshya/reactive"

const html = (node: Node) => {
  const host = document.createElement("div")
  host.append(node)
  return host.innerHTML.replace(/<!--.*?-->/g, "")
}
const frame = () => new Promise(resolve => setTimeout(resolve, 40))

describe("JSXTemplate", () => {
  it("renders the same DOM as the equivalent JSX", () => {
    const title = "Hello"
    const items = ["a", "b"]
    // <article class="card"><h4 class="title">{title}</h4><p>Count: {2} items</p><ul>{items.map(...)}</ul></article>
    const template = new JSXTemplate(`<article class="card" _p="0"><h4 class="title" _c="1"></h4><p>Count: <!--_2--> items</p><ul _c="3"></ul></article>`)
    const templated = new WebInflator().inflate(jsxTemplate(template, [{ "data-id": "7" }, title, 2, items.map(item => <li>{item}</li>)]))
    const regular = new WebInflator().inflate(
      <article class="card" data-id="7"><h4 class="title">{title}</h4><p>Count: {2} items</p><ul>{items.map(item => <li>{item}</li>)}</ul></article>
    )

    expect(html(templated)).toBe(html(regular))
  })

  it("binds reactive props, content and children", () => {
    const cls = new State("a")
    const text = new State("one")
    const count = new State(1)
    const template = new JSXTemplate(`<div _p="0"><span _c="1"></span><b>n=<!--_2--></b></div>`)
    const node = new WebInflator().inflate(jsxTemplate(template, [{ class: cls }, text, count]))

    expect(html(node)).toBe(`<div class="a"><span>one</span><b>n=1</b></div>`)
    cls.set("b"); text.set("two"); count.set(2)
    expect(html(node)).toBe(`<div class="b"><span>two</span><b>n=2</b></div>`)
  })

  it("attaches event handlers", () => {
    let clicks = 0
    const template = new JSXTemplate(`<div><button _p="0">Add</button></div>`)
    const node = new WebInflator().inflate(jsxTemplate(template, [{ on: { click: () => clicks++ } }])) as HTMLElement
    document.body.append(node)
    ;(node.querySelector("button") as HTMLElement).click()
    node.remove()

    expect(clicks).toBe(1)
  })

  it("reconciles a reactive list in a content hole", () => {
    const rows = new StateArray(["x", "y"])
    const template = new JSXTemplate(`<table><tbody _c="0"></tbody></table>`)
    const node = new WebInflator().inflate(jsxTemplate(template, [rows.map(row => <tr><td>{row}</td></tr>)]))

    expect(html(node)).toBe(`<table><tbody><tr><td>x</td></tr><tr><td>y</td></tr></tbody></table>`)
    rows.push("z")
    expect(html(node)).toBe(`<table><tbody><tr><td>x</td></tr><tr><td>y</td></tr><tr><td>z</td></tr></tbody></table>`)
  })

  it("inflates components in holes as children of the current component", async () => {
    let parentSaw = false
    function Child() { throw new Error("boom") }
    function Parent(this: any) {
      this.tree.catch(() => { parentSaw = true })
      return jsxTemplate(new JSXTemplate(`<section><h1>Parent</h1><!--_0--></section>`), [<Child />])
    }
    const host = document.createElement("div")
    document.body.append(host)
    host.append(new WebInflator().inflate(<Parent />))
    await frame()

    expect(parentSaw).toBe(true)
    expect(host.innerHTML.replace(/<!--.*?-->/g, "")).toBe("<section><h1>Parent</h1></section>")
    host.remove()
  })

  it("keeps SVG elements in the SVG namespace", () => {
    const template = new JSXTemplate(`<svg width="16" height="16" viewBox="0 0 24 24"><path _p="0" fill="currentColor"/></svg>`)
    const node = new WebInflator().inflate(jsxTemplate(template, [{ d: "M0 0L1 1" }])) as Element

    const path = node.firstChild as Element
    expect(node.namespaceURI).toBe("http://www.w3.org/2000/svg")
    expect(path.namespaceURI).toBe("http://www.w3.org/2000/svg")
    expect(path.getAttribute("d")).toBe("M0 0L1 1")
    expect(node.getAttribute("viewBox")).toBe("0 0 24 24")
  })

  it("finds holes after the HTML parser restructures the markup", () => {
    // The parser inserts a <tbody> between <table> and <tr>; paths must come from the parsed DOM.
    const template = new JSXTemplate(`<table><tr _p="0"><td _c="1"></td></tr></table>`)
    const node = new WebInflator().inflate(jsxTemplate(template, [{ class: "row" }, "cell"])) as Element

    // Browsers insert <tbody> here (happy-dom does not); either way the holes must land on <tr> and <td>.
    expect(node.querySelector("tr")!.className).toBe("row")
    expect(node.querySelector("td")!.textContent).toBe("cell")
    expect(node.querySelectorAll("[_p], [_c]").length).toBe(0)
  })

  it("supports mount guards in a props hole, like the equivalent JSX", () => {
    const templated = new State(false), regular = new State(false)
    const template = new JSXTemplate(`<div><span _p="0">shown</span></div>`)
    const a = new WebInflator().inflate(jsxTemplate(template, [{ "data-x": Mount.If(templated) }]))
    const b = new WebInflator().inflate(<div><span data-x={Mount.If(regular)}>shown</span></div>)
    const host = document.createElement("div")
    host.append(a, b)
    const halves = () => [...host.children].map(child => child.innerHTML.replace(/<!--.*?-->/g, ""))

    expect(halves()[0]).toBe(halves()[1])
    templated.set(true); regular.set(true)
    expect(halves()[0]).toBe(halves()[1])
    expect(halves()[0]).toBe("<span>shown</span>")
  })

  it("can be instantiated many times independently", () => {
    const template = new JSXTemplate(`<li _c="0"></li>`)
    const a = new WebInflator().inflate(jsxTemplate(template, ["a"]))
    const b = new WebInflator().inflate(jsxTemplate(template, ["b"]))

    expect(html(a) + html(b)).toBe(`<li>a</li><li>b</li>`)
  })

  it("serializes like the equivalent JSX (SSR)", () => {
    const template = new JSXTemplate(`<article class="card" _p="0"><h4 class="title" _c="1"></h4><p>Count: <!--_2--> items</p></article>`)
    const serializer = new WebJSXSerializer()

    expect(serializer.toString(jsxTemplate(template, [{ "data-id": "7" }, "Hello", 2])))
      .toBe(`<article class="card" data-id="7"><h4 class="title">Hello</h4><p>Count: 2 items</p></article>`)
    // Dynamic values are inserted literally — `$&`-style replacement patterns must not expand.
    expect(serializer.toString(jsxTemplate(template, [{ title: "$& $1" }, "$'", 2])))
      .toBe(`<article class="card" title="$& $1"><h4 class="title">$'</h4><p>Count: 2 items</p></article>`)
  })
})
