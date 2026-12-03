import { Tama, WebInflator, WebJSXSerializer } from "@denshya/tama"

interface Item {
  readonly name: string
  readonly price: string
}

const ITEMS: readonly Item[] = [
  { name: "Cordless drill", price: "$79" },
  { name: "Bit set", price: "$18" },
  { name: "Safety glasses", price: "$12" },
]

function Page() {
  return (
    <div className="demo-ssr-page__page">
      <header className="demo-ssr-page__header">
        <strong>Northwind Supply</strong>
        <span>Static catalog</span>
      </header>

      <ul className="demo-ssr-page__list">
        {ITEMS.map(item => (
          <li>
            <span>{item.name}</span>
            <span>{item.price}</span>
          </li>
        ))}
      </ul>

      <footer className="demo-ssr-page__footer">
        <span>{ITEMS.length} items</span>
        <span>Built from static data</span>
      </footer>
    </div>
  )
}

export function SsrPageDemo(this: Tama.Component) {
  const signal = this.disposal.signal
  const html = new WebJSXSerializer().toString(<Page />)

  const showSource = (node: HTMLPreElement | null) => {
    if (node == null) return
    node.textContent = html
  }

  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || signal.aborted) return

      const view = new WebInflator().inflate(<Page />)
      if (view instanceof HTMLElement === false) return

      node.replaceChildren(view)
      this.disposal.add(() => {
        view.remove()
        node.replaceChildren()
      })
    })
  }

  return (
    <div className="demo-ssr-page">
      <p className="demo-ssr-page__note">
        The source is inert text. The rendered page is a fresh client mount, not hydration.
      </p>

      <div className="demo-ssr-page__columns">
        <section className="demo-ssr-page__column">
          <h3>Serialized HTML</h3>
          <pre className="demo-ssr-page__source" ref={showSource} ariaLabel="Serialized page HTML" />
        </section>

        <section className="demo-ssr-page__column">
          <h3>Client mount</h3>
          <div className="demo-ssr-page__client" ref={mount}>
            <p>Mounting...</p>
          </div>
        </section>
      </div>
    </div>
  )
}
