import { State } from "@denshya/reactive"
import { WebInflator } from "@denshya/tama"
import type { Tama } from "@denshya/tama"

interface PreInflateTab {
  readonly id: string
  readonly label: string
  readonly view: () => unknown
}

interface CacheEntry {
  readonly tab: PreInflateTab
  readonly container: HTMLDivElement
  readonly view: unknown
}

const tabs: readonly PreInflateTab[] = [
  {
    id: "summary",
    label: "Summary",
    view: () => (
      <section className="demo-pre-inflate-lab__view">
        <h3>Summary</h3>
        <p>Four views are built once and kept in detached containers.</p>
        <p>A tab click moves one container into the host.</p>
      </section>
    ),
  },
  {
    id: "metrics",
    label: "Metrics",
    view: () => (
      <section className="demo-pre-inflate-lab__view">
        <h3>Metrics</h3>
        <dl className="demo-pre-inflate-lab__metrics">
          <div><dt>Views</dt><dd>4</dd></div>
          <div><dt>Containers</dt><dd>4</dd></div>
          <div><dt>Builds per swap</dt><dd>0</dd></div>
        </dl>
      </section>
    ),
  },
  {
    id: "notes",
    label: "Notes",
    view: () => (
      <section className="demo-pre-inflate-lab__view">
        <h3>Notes</h3>
        <p>The cache trades memory and build time for fast swaps.</p>
        <p>Rebuild discards every container and inflates four fresh views.</p>
      </section>
    ),
  },
  {
    id: "markup",
    label: "Markup",
    view: () => (
      <section className="demo-pre-inflate-lab__view">
        <h3>Markup</h3>
        <ul className="demo-pre-inflate-lab__list">
          <li><code>inflator.inflate(jsx)</code> returns detached DOM.</li>
          <li>The view keeps any bindings while it waits.</li>
          <li>A move does not clone the nodes.</li>
        </ul>
      </section>
    ),
  },
]

const formatMs = (value: number) => `${value.toFixed(2)} ms`

const releaseView = (node: Node) => {
  WebInflator.dispose(node)
  // `dispose` covers one node, not its subtree.
  for (const child of node.childNodes) releaseView(child)
}

export function PreInflateLabDemo(this: Tama.Component) {
  const active = new State("summary")
  const buildMs = new State("pending")
  const swapMs = new State("pending")
  const cacheSize = new State(0)

  let inflator: WebInflator | null = null
  let host: HTMLDivElement | null = null
  let cache: CacheEntry[] = []

  const releaseCache = () => {
    for (const entry of cache) {
      if (entry.view instanceof Node) releaseView(entry.view)
      entry.container.remove()
    }
    cache = []
  }

  const build = () => {
    const viewer = inflator ?? new WebInflator()
    inflator = viewer
    const started = performance.now()

    cache = tabs.map(tab => {
      const container = document.createElement("div")
      container.className = "demo-pre-inflate-lab__panel"
      const view = viewer.inflate(tab.view())
      if (view instanceof Node) container.append(view)
      return { tab, container, view }
    })

    buildMs.set(formatMs(performance.now() - started))
    swapMs.set("pending")
    cacheSize.set(cache.length)
  }

  const attach = (id: string) => {
    const entry = cache.find(item => item.tab.id === id)
    if (entry == null || host == null) return

    host.replaceChildren(entry.container)
  }

  const show = (id: string) => {
    active.set(id)
    if (host == null) return

    const started = performance.now()
    attach(id)
    swapMs.set(formatMs(performance.now() - started))
  }

  const rebuild = () => {
    if (host == null) return
    releaseCache()
    build()
    attach(active.get())
  }

  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return
    host = node
    build()
    attach(active.get())

    this.disposal.add(() => {
      host = null
      releaseCache()
    })
  }

  return (
    <div className="demo-pre-inflate-lab">
      <p className="demo-pre-inflate-lab__note">
        All four views exist before the first swap. The cache holds DOM, so memory and build time go up while swap time goes down.
      </p>

      <div className="demo-pre-inflate-lab__tabs" role="group" ariaLabel="Pre-inflated views">
        {tabs.map(tab => (
          <button
            type="button"
            className={active.to(value => value === tab.id ? "is-active" : "")}
            on={{ click: () => show(tab.id) }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="demo-pre-inflate-lab__stats">
        <p className="demo-pre-inflate-lab__stat"><span>Build four views</span><strong>{buildMs}</strong></p>
        <p className="demo-pre-inflate-lab__stat"><span>Last swap</span><strong>{swapMs}</strong></p>
        <p className="demo-pre-inflate-lab__stat"><span>Cached views</span><strong>{cacheSize}</strong></p>
      </div>

      <div className="demo-pre-inflate-lab__host" ref={mount} ariaLabel="Pre-inflated view host" />

      <button type="button" className="demo-pre-inflate-lab__rebuild" on={{ click: rebuild }}>Rebuild cache</button>
    </div>
  )
}
