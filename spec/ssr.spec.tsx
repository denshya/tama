import { describe, expect, it } from "bun:test"
import { State } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import WebJSXSerializer from "../src/jsx/JSXSerializer"
import WebJSXSerializerAsync from "../src/jsx/JSXSerializerAsync"
import Mount from "../src/Mount"

const sync = (value: unknown) => new WebJSXSerializer().toString(value)
const async = (value: unknown) => new WebJSXSerializerAsync().asyncToString(value)

/** Every case runs through both serializers. */
function both(name: string, value: () => unknown, expected: string) {
  it(name + " (sync)", () => expect(sync(value())).toBe(expected))
  it(name + " (async)", async () => expect(await async(value())).toBe(expected))
}

describe("SSR escaping", () => {
  both("escapes text children", () => <p>{"<img src=x onerror=alert(1)> & co"}</p>, "<p>&lt;img src=x onerror=alert(1)&gt; &amp; co</p>")
  both("escapes observable text", () => <p>a{new State("<b>")}</p>, "<p>a&lt;b&gt;</p>")
  both("escapes attribute values", () => <p title={'"><script>x()</script>'} />, `<p title="&quot;>&lt;script>x()&lt;/script>"></p>`)
  both("escapes style values", () => <p style={{ color: '"red' }} />, `<p style="color:&quot;red;"></p>`)
  both("drops attributes with invalid names", () => <p {...{ 'x" onload="y': "1", ok: "1" } as any} />, `<p ok="1"></p>`)
  both("keeps script and style contents raw but closes no early tag", () => <script>{"if (a < b && c) x('</script>')"}</script>, "<script>if (a < b && c) x('<\\/script>')</script>")
})

describe("SSR attributes", () => {
  both("omits false boolean attributes", () => <button disabled={false} />, "<button></button>")
  both("writes true boolean attributes bare", () => <button disabled={true} />, "<button disabled></button>")
  both("keeps aria and data booleans as strings", () => <p aria-hidden={false as any} data-open={true as any} />, `<p aria-hidden="false" data-open="true"></p>`)
  both("does not write `ref`", () => <p ref={{ current: null } as any} />, "<p></p>")
  both("expands an `aria` record", () => <p aria={{ ariaLabel: "L", ariaExpanded: false } as any} />, `<p aria-label="L" aria-expanded="false"></p>`)
})

describe("SSR mount guards", () => {
  both("renders an element whose `mounted` is valid, without the attribute", () => <p mounted={new State(true) as any}>x</p>, "<p>x</p>")
  both("skips an element whose `mounted` is invalid", () => <div><p mounted={new State(false) as any}>x</p>y</div>, "<div>y</div>")
  both("skips an element with an invalid guard on any prop", () => <div><p data-x={Mount.If(new State(null)) as any}>x</p>y</div>, "<div>y</div>")
})

describe("SSR components", () => {
  function UsesThis(this: any, props: { label: string }) {
    this.disposal.add(() => { })
    return <b>{props.label}</b>
  }

  both("renders components that use `this`", () => <div><UsesThis label="ok" /></div>, "<div><b>ok</b></div>")

  both("renders the view a component sets", () => {
    function SetsView(this: any) { this.view.set(<i>set</i>); return null }
    return <SetsView />
  }, "<i>set</i>")

  both("provides tree context from parent to child", () => {
    class Theme { constructor(readonly name: string) { } }
    function Child(this: any) { return <span>{this.tree.context.require(Theme).name}</span> }
    function Parent(this: any) { this.tree.context.provide(new Theme("dark")); return <section><Child /></section> }
    return <Parent />
  }, "<section><span>dark</span></section>")

  it("disposes components after rendering them", () => {
    let disposed = 0
    function Owner(this: any) { this.disposal.add(() => disposed++); return <b /> }
    sync(<Owner />)
    expect(disposed).toBe(1)
  })
})

describe("SSR async", () => {
  it("renders the first value of an async iterable child", async () => {
    async function* gen() { yield <b>1</b>; yield <b>2</b> }
    expect(await async(<p>{gen()}</p>)).toBe("<p><b>1</b></p>")
  })

  it("async components get `this`", async () => {
    async function Loader(this: any) { this.disposal.add(() => { }); return <b>loaded</b> }
    expect(await async(<Loader />)).toBe("<b>loaded</b>")
  })
})

describe("SSR does not mutate its inputs", () => {
  it("inherit() leaves the inflator's flags alone", () => {
    const inflator = new WebInflator
    new WebJSXSerializer().inherit(inflator)
    expect(inflator.flags.skipAsync).toBe(false)
  })

  it("custom attributes do not write into the JSX props", () => {
    const inflator = new WebInflator
    inflator.jsxAttributes.set("tag" as never, (context: any) => context.bind("data-tag", context.value))
    const serializer = new WebJSXSerializer()
    serializer.inherit(inflator)
    const props: any = { tag: "x" }
    const jsx = <p {...props} />
    expect(serializer.toString(jsx)).toBe(`<p data-tag="x"></p>`)
    expect(serializer.toString(jsx)).toBe(`<p data-tag="x"></p>`)
    expect("data-tag" in (jsx as any).props).toBe(false)
  })
})
