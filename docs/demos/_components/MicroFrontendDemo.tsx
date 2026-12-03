import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

function TamaCounterApp(props: { session: State<string> }) {
  const count = new State(0)

  return (
    <div className="demo-micro-frontend__app">
      <p className="demo-micro-frontend__eyebrow">Tama</p>
      <p className="demo-micro-frontend__shared">Session: {props.session}</p>
      <output className="demo-micro-frontend__value">{count}</output>
      <div className="demo-micro-frontend__actions">
        <button type="button" on={{ click: () => count.set(value => value + 1) }}>Add click</button>
      </div>
    </div>
  )
}

function mountTamaWidget(node: HTMLElement, session: State<string>) {
  const view = new WebInflator().inflate(<TamaCounterApp session={session} />)
  node.replaceChildren(view as Node)

  return () => {
    if (view instanceof Node) view.remove()
  }
}

function mountPlainWidget(node: HTMLElement, session: State<string>) {
  let count = 0
  const root = document.createElement("div")
  root.className = "demo-micro-frontend__app"
  const eyebrow = document.createElement("p")
  eyebrow.className = "demo-micro-frontend__eyebrow"
  eyebrow.textContent = "Plain DOM"
  const shared = document.createElement("p")
  shared.className = "demo-micro-frontend__shared"
  const value = document.createElement("output")
  value.className = "demo-micro-frontend__value"
  value.textContent = "0"
  const actions = document.createElement("div")
  actions.className = "demo-micro-frontend__actions"
  const button = document.createElement("button")
  button.type = "button"
  button.textContent = "Add click"

  const onClick = () => {
    count += 1
    value.textContent = String(count)
  }
  const renderSession = (text: string) => {
    shared.textContent = `Session: ${text}`
  }

  button.addEventListener("click", onClick)
  const subscription = session.subscribe(renderSession)
  renderSession(session.get())

  actions.append(button)
  root.append(eyebrow, shared, value, actions)
  node.replaceChildren(root)

  return () => {
    button.removeEventListener("click", onClick)
    subscription.unsubscribe()
    root.remove()
  }
}

class TinyStore {
  #value = 0
  #listeners = new Set<(value: number) => void>()

  get(): number {
    return this.#value
  }

  set(value: number): void {
    this.#value = value
    for (const listener of this.#listeners) listener(value)
  }

  subscribe(listener: (value: number) => void) {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }
}

function mountStoreWidget(node: HTMLElement, session: State<string>) {
  const store = new TinyStore()

  const root = document.createElement("div")
  root.className = "demo-micro-frontend__app"

  const eyebrow = document.createElement("p")
  eyebrow.className = "demo-micro-frontend__eyebrow"
  eyebrow.textContent = "Tiny store"

  const shared = document.createElement("p")
  shared.className = "demo-micro-frontend__shared"

  const value = document.createElement("output")
  value.className = "demo-micro-frontend__value"

  const actions = document.createElement("div")
  actions.className = "demo-micro-frontend__actions"

  const button = document.createElement("button")
  button.type = "button"
  button.textContent = "Add click"

  const render = () => {
    value.textContent = String(store.get())
    shared.textContent = `Session: ${session.get()}`
  }
  const onClick = () => store.set(store.get() + 1)

  button.addEventListener("click", onClick)
  const unsubscribeStore = store.subscribe(render)
  const subscription = session.subscribe(render)
  render()

  actions.append(button)
  root.append(eyebrow, shared, value, actions)
  node.replaceChildren(root)

  return () => {
    button.removeEventListener("click", onClick)
    unsubscribeStore()
    subscription.unsubscribe()
    root.remove()
  }
}

type MountApp = (node: HTMLElement, session: State<string>) => () => void

export function MicroFrontendDemo(this: Tama.Component) {
  const session = new State("guest")

  const mount = (node: HTMLDivElement | null, app: MountApp) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return
      this.disposal.add(app(node, session))
    })
  }

  return (
    <div className="demo-micro-frontend">
      <label className="demo-field demo-micro-frontend__session">
        <span>Shared session label</span>
        <input value={session} ariaLabel="Shared session label" />
      </label>

      <p className="demo-micro-frontend__note">
        The label is the only shared value. Each app keeps its own count.
      </p>

      <div className="demo-micro-frontend__grid">
        <section className="demo-micro-frontend__cell">
          <div ref={node => mount(node, mountTamaWidget)}>
            <p className="demo-micro-frontend__pending">Mounting...</p>
          </div>
        </section>

        <section className="demo-micro-frontend__cell">
          <div ref={node => mount(node, mountPlainWidget)}>
            <p className="demo-micro-frontend__pending">Mounting...</p>
          </div>
        </section>

        <section className="demo-micro-frontend__cell">
          <div ref={node => mount(node, mountStoreWidget)}>
            <p className="demo-micro-frontend__pending">Mounting...</p>
          </div>
        </section>
      </div>
    </div>
  )
}
