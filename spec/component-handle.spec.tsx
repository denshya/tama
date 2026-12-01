import { describe, expect, it } from "bun:test"
import WebInflator from "../src/Inflator/web/WebInflator"

import { State } from "@denshya/reactive"

/** View swaps after the first one are scheduled on the next animation frame. */
const frame = () => new Promise(resolve => setTimeout(resolve, 40))
const html = (node: Node = document.body) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

function swappable() {
  const ref: { api?: any } = {}
  function Swappable(this: any) {
    ref.api = this
    return <b>initial</b>
  }
  return { Swappable, ref }
}

describe("Component handle", () => {
  it("re-fills the same position after set(null)", async () => {
    document.body.innerHTML = ""
    const { Swappable, ref } = swappable()
    document.body.append(new WebInflator().inflate(<div><Swappable /></div>))

    ref.api.view.set(null)
    await frame()
    ref.api.view.set(123)
    await frame()

    expect(html()).toBe("<div>123</div>")
  })

  it("stays removed when the consumer removed it, and shows the latest view when re-attached", async () => {
    document.body.innerHTML = ""
    const { Swappable, ref } = swappable()
    const handle = new WebInflator().inflate(<Swappable />)
    document.body.append(handle)

    ref.api.view.set(null)
    await frame()
    handle.remove()
    ref.api.view.set(<i>late</i>)
    await frame()
    expect(html()).toBe("")

    document.body.append(handle)
    expect(html()).toBe("<i>late</i>")
  })

  it("leaves no ghost when a list drops a component that swapped its view", async () => {
    document.body.innerHTML = ""
    const { Swappable, ref } = swappable()
    const items = new State<unknown[]>([<Swappable />])
    document.body.append(new WebInflator().inflate(<ul><li>head</li>{items}</ul>))

    ref.api.view.set(<em>swapped</em>)
    await frame()
    items.set([])
    await frame()

    expect(html()).toBe("<ul><li>head</li></ul>")
  })

  it("keeps its position among static siblings across swaps", async () => {
    document.body.innerHTML = ""
    const { Swappable, ref } = swappable()
    document.body.append(new WebInflator().inflate(<ul><li>a</li><Swappable /><li>b</li></ul>))

    ref.api.view.set(<li>swapped</li>)
    await frame()
    expect(html()).toBe("<ul><li>a</li><li>swapped</li><li>b</li></ul>")

    ref.api.view.set(null)
    await frame()
    ref.api.view.set(<li>back</li>)
    await frame()
    expect(html()).toBe("<ul><li>a</li><li>back</li><li>b</li></ul>")
  })

  it("swaps a nested component inside an outer component, and the outer handle removes both", async () => {
    document.body.innerHTML = ""
    const { Swappable, ref } = swappable()
    function Outer() { return <section><Swappable /></section> }
    const handle = new WebInflator().inflate(<Outer />)
    document.body.append(handle)

    ref.api.view.set(<em>inner</em>)
    await frame()
    expect(html()).toBe("<section><em>inner</em></section>")

    handle.remove()
    expect(html()).toBe("")
  })

  it("places every node of a component that renders several nodes", () => {
    document.body.innerHTML = ""
    function Many() { return [<li>1</li>, <li>2</li>] }
    document.body.append(new WebInflator().inflate(<ul><li>0</li><Many /><li>3</li></ul>))

    expect(html()).toBe("<ul><li>0</li><li>1</li><li>2</li><li>3</li></ul>")
  })
})
