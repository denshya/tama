import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

const GREETING_TAG = "demo-greeting-tag"

const SHADOW_STYLES = `
  :host { display: block; }
  .greeting {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-small);
    background: var(--bg);
  }
  .greeting__text { margin: 0; }
  .greeting__text strong { color: var(--accent); }
  .greeting__button {
    padding: 0.375rem 0.625rem;
    font: inherit;
    color: var(--accent-fg);
    background: var(--accent);
    border: 1px solid var(--accent);
    border-radius: var(--radius-small);
    cursor: pointer;
  }
  .greeting__button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
`

function disposeTree(node: Node) {
  WebInflator.dispose(node)
  for (const child of Array.from(node.childNodes)) disposeTree(child)
}

function defineGreetingTag() {
  if (customElements.get(GREETING_TAG) != null) return

  customElements.define(GREETING_TAG, class extends HTMLElement {
    static observedAttributes = ["name"]

    readonly #name = new State("guest")
    readonly #root: ShadowRoot
    #view: Element | null = null

    constructor() {
      super()
      this.#root = this.attachShadow({ mode: "open" })
    }

    connectedCallback() {
      if (this.#view != null) return

      const view = new WebInflator().inflate(
        <div className="greeting">
          <style>{SHADOW_STYLES}</style>
          <p className="greeting__text">
            Hello, <strong>{this.#name}</strong>
          </p>
          <button
            className="greeting__button"
            type="button"
            on={{
              click: (event: Event) => (event.target as Element).dispatchEvent(new CustomEvent("name-change", {
                detail: this.#name.get(),
                bubbles: true,
                composed: true,
              })),
            }}
          >
            Send greeting
          </button>
        </div>
      )

      this.#root.replaceChildren(view)
      this.#view = view
    }

    disconnectedCallback() {
      const view = this.#view
      if (view == null) return

      disposeTree(view)
      view.remove()
      this.#view = null
    }

    attributeChangedCallback(_attribute: string, _previous: string | null, next: string | null) {
      const value = next ?? "guest"
      if (value !== this.#name.get()) this.#name.set(value)
    }
  })
}

function createGreetingTag() {
  defineGreetingTag()
  return document.createElement(GREETING_TAG)
}

export function CustomElementDemo(this: Tama.Component) {
  const name = new State("Ada")
  const received = new State("none")
  const boundary = new State("waiting for mount")

  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const element = createGreetingTag()
      element.setAttribute("name", name.get())

      const onNameChange = (event: Event) => {
        received.set((event as CustomEvent<string>).detail)
      }
      const unsubscribe = name.subscribe(value => element.setAttribute("name", value))

      element.addEventListener("name-change", onNameChange)
      node.replaceChildren(element)

      const root = element.shadowRoot
      boundary.set(`shadow root: ${root?.mode ?? "none"}, light DOM children: ${element.childNodes.length}`)

      this.disposal.add(() => {
        unsubscribe.unsubscribe()
        element.removeEventListener("name-change", onNameChange)
        element.remove()
      })
    })
  }

  return (
    <div className="demo-custom-element">
      <label className="demo-field">
        <span>Attribute value</span>
        <input value={name} ariaLabel="Name passed to the custom element" />
      </label>

      <div className="demo-custom-element__stage" ref={mount} />

      <p className="demo-custom-element__status">{boundary}</p>
      <p className="demo-custom-element__event">Last event detail: <strong>{received}</strong></p>
      <p className="demo-custom-element__note">
        The demo stage holds only the host tag. The greeting and the button live inside its shadow root.
      </p>
    </div>
  )
}
