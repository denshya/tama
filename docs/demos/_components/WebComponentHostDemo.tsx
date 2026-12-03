import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

const COUNTER_TAG = "tama-demo-counter-host"

const SHADOW_STYLES = `
  :host { display: block; }
  .host { display: grid; gap: 0.5rem; }
  .control { display: grid; gap: 0.5rem; }
  .label {
    margin: 0;
    font-size: 0.75rem;
    color: var(--fg-mute);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .row { display: flex; align-items: center; gap: 0.625rem; }
  .value { font-size: 1.5rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  button {
    padding: 0.375rem 0.625rem;
    font: inherit;
    color: var(--fg);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    cursor: pointer;
  }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
`

interface HostControlProps {
  label: State<string>
  count: State<number>
  step: () => void
}

function HostControl(props: HostControlProps) {
  return (
    <div className="control">
      <p className="label">{props.label}</p>
      <div className="row">
        <button type="button" on={{ click: props.step }}>Add one</button>
        <output className="value">{props.count}</output>
      </div>
    </div>
  )
}

function defineCounterElement() {
  if (typeof customElements === "undefined") return
  if (customElements.get(COUNTER_TAG) != null) return

  customElements.define(COUNTER_TAG, class extends HTMLElement {
    static observedAttributes = ["data-label"]

    readonly #label = new State("Counter")
    readonly #count = new State(0)
    readonly #root: ShadowRoot
    #view: Node | null = null

    constructor() {
      super()
      this.#root = this.attachShadow({ mode: "open" })
    }

    connectedCallback() {
      this.#render()
    }

    disconnectedCallback() {
      this.#disposeView()
    }

    attributeChangedCallback(name: string, _previous: string | null, next: string | null) {
      if (name === "data-label") this.#label.set(next ?? "Counter")
    }

    #render() {
      if (this.#view != null) return

      const view = new WebInflator().inflate(
        <div className="host">
          <style>{SHADOW_STYLES}</style>
          <HostControl label={this.#label} count={this.#count} step={this.#step} />
        </div>
      )

      this.#root.replaceChildren(view as Node)
      this.#view = view instanceof Node ? view : null
    }

    #disposeView() {
      const view = this.#view
      if (view == null) return

      this.#disposeTree(view)
      view.parentNode?.removeChild(view)
      this.#view = null
    }

    #disposeTree(node: Node) {
      WebInflator.dispose(node)
      for (const child of Array.from(node.childNodes)) this.#disposeTree(child)
    }

    readonly #step = () => {
      const value = this.#count.get() + 1
      this.#count.set(value)
      this.dispatchEvent(new CustomEvent("count-change", {
        detail: { label: this.#label.get(), value },
        bubbles: true,
        composed: true,
      }))
    }
  })
}

export function WebComponentHostDemo(this: Tama.Component) {
  defineCounterElement()

  const lastValue = new State("No event yet")

  const listen = (node: HTMLDivElement | null) => {
    if (node == null) return

    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ label: string, value: number }>).detail
      lastValue.set(`${detail.label}: ${detail.value}`)
    }

    node.addEventListener("count-change", onChange)
    this.disposal.add(() => node.removeEventListener("count-change", onChange))
  }

  const mount = (label: string) => (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const element = document.createElement(COUNTER_TAG)
      // A hyphenated attribute reaches attributeChangedCallback without a property accessor.
      element.setAttribute("data-label", label)
      element.className = "demo-web-component-host__instance"
      node.replaceChildren(element)

      this.disposal.add(() => element.remove())
    })
  }

  return (
    <div className="demo-web-component-host">
      <p className="demo-web-component-host__note">
        Two hosts, one contract. The parent sets <code>data-label</code> and listens for <code>count-change</code>.
      </p>

      <div className="demo-web-component-host__grid" ref={listen}>
        <div className="demo-web-component-host__slot" ariaLabel="Alpha host" ref={mount("Alpha")} />
        <div className="demo-web-component-host__slot" ariaLabel="Beta host" ref={mount("Beta")} />
      </div>

      <p className="demo-web-component-host__last">Last change: <strong>{lastValue}</strong></p>
    </div>
  )
}
