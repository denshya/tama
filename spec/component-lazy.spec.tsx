import { describe, expect, it } from "bun:test"

import WebInflator from "../src/Inflator/web/WebInflator"
import { ProtonComponent } from "../src/Proton/ProtonComponent"

const frame = () => new Promise(resolve => setTimeout(resolve, 40))
const html = (node: Node) => (node as Element).innerHTML.replace(/<!--.*?-->/g, "")

class Theme { constructor(readonly name: string) { } }

describe("Components without `this`", () => {
  it("renders the same DOM as a component that uses `this`", () => {
    function Plain(props: { text: string }) { return <p>{props.text}</p> }
    function Aware(this: ProtonComponent, props: { text: string }) { void this; return <p>{props.text}</p> }

    const plain = new WebInflator().inflate(<div><Plain text="a" /><Plain text="b" /></div>) as HTMLElement
    const aware = new WebInflator().inflate(<div><Aware text="a" /><Aware text="b" /></div>) as HTMLElement

    expect(html(plain)).toBe("<p>a</p><p>b</p>")
    expect(html(plain)).toBe(html(aware))
  })

  it("keeps the tree context chain through a component without `this`", () => {
    let found: Theme | null = null
    function Provider(this: ProtonComponent) {
      this.tree.context.provide(new Theme("dark"))
      return <section><Middle /></section>
    }
    function Middle() { return <div><Consumer /></div> }
    function Consumer(this: ProtonComponent) {
      found = this.tree.context.require(Theme)
      return <span>ok</span>
    }

    new WebInflator().inflate(<main><Provider /></main>)
    expect(found!.name).toBe("dark")
  })

  it("reports an error to the nearest component that uses `this`", () => {
    const caught: unknown[] = []
    function Boundary(this: ProtonComponent) {
      this.tree.catch(thrown => caught.push(thrown))
      return <section><Broken /><p>after</p></section>
    }
    function Broken(): never { throw new Error("broken") }

    const error = console.error
    console.error = () => { }
    try {
      const node = new WebInflator().inflate(<main><Boundary /></main>) as HTMLElement
      expect(html(node)).toBe("<section><p>after</p></section>")
    } finally {
      console.error = error
    }
    expect(caught.length).toBe(1)
  })
})

describe("Component members", () => {
  it("creates the view on first access with the rendered result as the default", async () => {
    let api: ProtonComponent | undefined
    function Late(this: ProtonComponent) {
      api = this
      return <b>initial</b>
    }

    const node = new WebInflator().inflate(<div><i>before</i><Late /><i>after</i></div>) as HTMLElement
    document.body.replaceChildren(node)
    expect(api!.hasView).toBe(false)

    const view = api!.view
    expect((view.default as JSX.Element).type).toBe("b")

    view.set(<u>next</u>)
    await frame()
    expect(html(node)).toBe("<i>before</i><u>next</u><i>after</i>")
  })

  it("creates the inflator clone and the disposal only on access", () => {
    const inflator = new WebInflator
    const component = new ProtonComponent(inflator)

    expect(component.existingDisposal).toBe(null)
    expect(component.disposal).toBe(component.disposal)
    expect(component.existingDisposal).toBe(component.disposal)
    expect(component.inflator).not.toBe(inflator)
    expect(component.inflator).toBe(component.inflator)
  })
})

describe("List rows with a live inner list", () => {
  it("rebuilds a row when its inner list source changes", async () => {
    const { StateArray, StateReconciler } = await import("@denshya/reactive")
    const reconciled = <T,>(items: T[]) => {
      const array = new StateArray<T>(items)
      array.reconciler = StateReconciler.IDENTITY
      return array
    }
    const first = { title: "A", cards: reconciled(["a1", "a2"]) }
    const second = { title: "B", cards: reconciled(["b1", "b2", "b3"]) }
    const columns = reconciled([first])
    const views = columns.map(column => <section><h2>{column.title}</h2><div>{column.cards.map(card => <p>{card}</p>)}</div></section>)

    const node = new WebInflator().inflate(<main>{views}</main>) as HTMLElement
    document.body.replaceChildren(node)
    expect(html(node)).toBe("<section><h2>A</h2><div><p>a1</p><p>a2</p></div></section>")

    columns.set([second])
    expect(html(node)).toBe("<section><h2>B</h2><div><p>b1</p><p>b2</p><p>b3</p></div></section>")

    second.cards.set(["b3"])
    expect(html(node)).toBe("<section><h2>B</h2><div><p>b3</p></div></section>")
  })
})
