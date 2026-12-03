import { State } from "@denshya/reactive"
import { WebJSXSerializer, WebJSXSerializerAsync } from "@denshya/tama"
import type { Tama } from "@denshya/tama"

interface SyncTreeProps {
  readonly count: number
}

function SyncTree(props: SyncTreeProps) {
  return (
    <article className="demo-ssr-lab__tree">
      <h3>Sync tree</h3>
      <p>Count: {props.count}</p>
      <ul>
        {["one", "two", "three"].map(item => <li>{item}</li>)}
      </ul>
    </article>
  )
}

interface AttributeListProps {
  readonly items: readonly string[]
}

function AttributeList(props: AttributeListProps) {
  return (
    <section className="demo-ssr-lab__attributes" hidden={true} aria-hidden={false} data-count={props.items.length}>
      <ul hidden={false}>
        {props.items.map(item => <li>{item}</li>)}
      </ul>
    </section>
  )
}

interface AsyncTreeProps {
  readonly signal: AbortSignal
  readonly delayMs: number
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }

    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort)
      resolve()
    }, ms)
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }

    signal.addEventListener("abort", abort, { once: true })
  })
}

async function AsyncTree(props: AsyncTreeProps) {
  await delay(props.delayMs, props.signal)
  return (
    <article className="demo-ssr-lab__tree">
      <h3>Async tree</h3>
      <p>Resolved after {props.delayMs} ms.</p>
    </article>
  )
}

const ITEMS: readonly string[] = ["alpha", "beta", "gamma"]

export function SsrLabDemo(this: Tama.Component) {
  const serializer = new WebJSXSerializer()
  const asyncSerializer = new WebJSXSerializerAsync()

  const syncSource = new State(serializer.toString(<SyncTree count={3} />))
  const escapeSource = new State(serializer.toString(<p>{"<script>alert('x')</script> & 5 > 3"}</p>))
  const attributeSource = new State(serializer.toString(<AttributeList items={ITEMS} />))
  const asyncSource = new State("Waiting for the async tree...")

  asyncSerializer.asyncToString(<AsyncTree signal={this.disposal.signal} delayMs={80} />)
    .then(html => {
      if (this.disposal.signal.aborted) return
      asyncSource.set(html)
    })
    .catch(() => {
      if (this.disposal.signal.aborted) return
      asyncSource.set("Async serialization failed.")
    })

  const bind = (source: State<string>) => (node: HTMLPreElement | null) => {
    if (node == null) return
    node.textContent = source.get()
    this.disposal.add(source.subscribe(value => { node.textContent = value }))
  }

  return (
    <div className="demo-ssr-lab">
      <p className="demo-ssr-lab__note">
        Each result is text inside a <code>pre</code>. The page shows markup and never parses it.
      </p>

      <div className="demo-ssr-lab__grid">
        <section className="demo-ssr-lab__case">
          <header className="demo-ssr-lab__case-head">
            <h3>Sync tree</h3>
            <span className="demo-ssr-lab__kind">WebJSXSerializer</span>
          </header>
          <pre className="demo-ssr-lab__source" ref={bind(syncSource)} ariaLabel="Sync tree HTML" />
        </section>

        <section className="demo-ssr-lab__case">
          <header className="demo-ssr-lab__case-head">
            <h3>Async tree</h3>
            <span className="demo-ssr-lab__kind">WebJSXSerializerAsync</span>
          </header>
          <pre className="demo-ssr-lab__source" ref={bind(asyncSource)} ariaLabel="Async tree HTML" />
        </section>

        <section className="demo-ssr-lab__case">
          <header className="demo-ssr-lab__case-head">
            <h3>Text escaping</h3>
            <span className="demo-ssr-lab__kind">text escape</span>
          </header>
          <pre className="demo-ssr-lab__source" ref={bind(escapeSource)} ariaLabel="Escaped text HTML" />
        </section>

        <section className="demo-ssr-lab__case">
          <header className="demo-ssr-lab__case-head">
            <h3>Attributes and iterables</h3>
            <span className="demo-ssr-lab__kind">booleans + array</span>
          </header>
          <pre className="demo-ssr-lab__source" ref={bind(attributeSource)} ariaLabel="Attribute HTML" />
        </section>
      </div>
    </div>
  )
}
