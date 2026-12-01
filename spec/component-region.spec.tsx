import { describe, expect, it } from "bun:test"
import { State, StateArray } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"

/** View swaps after the first one are scheduled on the next animation frame. */
const frame = () => new Promise(resolve => setTimeout(resolve, 40))
const html = (node: Node = document.body) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

describe("Class components as list rows", () => {
  function Row(this: any, props: { label: State<string> | string }) { return <p>{props.label}</p> }

  it("replaces component rows with a different shape", () => {
    const rows = new StateArray<unknown>([<Row label="1" />, <Row label="2" />])
    const div = new WebInflator().inflate(<div>{rows}</div>) as HTMLElement
    document.body.replaceChildren(div)

    rows.set([<article>a</article>, <article>b</article>])
    expect(html(div)).toBe("<article>a</article><article>b</article>")
  })

  it("removing one row keeps the following rows bound", () => {
    const labels = [new State("a"), new State("b"), new State("c")]
    const rows = new StateArray<unknown>(labels.map(label => <Row label={label} />))
    const div = new WebInflator().inflate(<div>{rows}</div>) as HTMLElement
    document.body.replaceChildren(div)

    rows.set(rows.get().slice(1))
    labels[1].set("B")
    labels[2].set("C")

    expect(html(div)).toBe("<p>B</p><p>C</p>")
  })

  it("releases bindings a row's component acquired by swapping its view", async () => {
    const label = new State("on")
    let api: any
    function Swapping(this: any) { api = this; return <p>initial</p> }
    const rows = new StateArray<unknown>([<Swapping />])
    const div = new WebInflator().inflate(<div>{rows}</div>) as HTMLElement
    document.body.replaceChildren(div)

    api.view.set(<p className={label}>swapped</p>)
    await frame()
    const swapped = div.querySelector("p")!
    expect(swapped.className).toBe("on")

    rows.set([])
    label.set("off")
    expect(swapped.className).toBe("on") // Released with the row.
  })
})

describe("Class components among static children", () => {
  function swappable() {
    const ref: { api?: any } = {}
    function Swappable(this: any) {
      ref.api = this
      return <b>initial</b>
    }
    return { Swappable, ref }
  }

  it("swaps, empties and refills in place", async () => {
    const { Swappable, ref } = swappable()
    document.body.replaceChildren(new WebInflator().inflate(<ul><li>a</li><Swappable /><li>b</li></ul>))
    expect(html()).toBe("<ul><li>a</li><b>initial</b><li>b</li></ul>")

    ref.api.view.set(null)
    await frame()
    expect(html()).toBe("<ul><li>a</li><li>b</li></ul>")

    ref.api.view.set(<i>back</i>)
    await frame()
    expect(html()).toBe("<ul><li>a</li><i>back</i><li>b</li></ul>")
  })

  it("starts empty and fills its position later", async () => {
    let api: any
    function Late(this: any) { api = this; return null }
    document.body.replaceChildren(new WebInflator().inflate(<div><b>x</b><Late /><b>y</b></div>))
    expect(html()).toBe("<div><b>x</b><b>y</b></div>")

    api.view.set(<i>late</i>)
    await frame()
    expect(html()).toBe("<div><b>x</b><i>late</i><b>y</b></div>")
  })

  it("hosts a component whose view is another component and swaps the inner one", async () => {
    const { Swappable, ref } = swappable()
    function Outer(this: any) { return <Swappable /> }
    document.body.replaceChildren(new WebInflator().inflate(<div><b>x</b><Outer /><b>y</b></div>))
    expect(html()).toBe("<div><b>x</b><b>initial</b><b>y</b></div>")

    ref.api.view.set(<i>inner</i>)
    await frame()
    expect(html()).toBe("<div><b>x</b><i>inner</i><b>y</b></div>")
  })

  it("renders several nodes from an array view, then swaps them out", async () => {
    let api: any
    function Many(this: any) { api = this; return [<li>1</li>, <li>2</li>] }
    document.body.replaceChildren(new WebInflator().inflate(<ul><li>0</li><Many /><li>3</li></ul>))
    expect(html()).toBe("<ul><li>0</li><li>1</li><li>2</li><li>3</li></ul>")

    api.view.set(<li>x</li>)
    await frame()
    expect(html()).toBe("<ul><li>0</li><li>x</li><li>3</li></ul>")
  })

  it("is released through the enclosing list row", async () => {
    const label = new State("on")
    let api: any
    function Inner(this: any) { api = this; return <i>initial</i> }
    const rows = new StateArray<unknown>([<section><b>x</b><Inner /></section>])
    const div = new WebInflator().inflate(<div>{rows}</div>) as HTMLElement
    document.body.replaceChildren(div)

    api.view.set(<i className={label}>swapped</i>)
    await frame()
    const swapped = div.querySelector("i")!
    expect(swapped.className).toBe("on")

    rows.set([])
    label.set("off")
    expect(swapped.className).toBe("on")
  })
})
