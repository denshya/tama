import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

declare global {
  namespace JSX {
    interface CustomAttributes {
      classMods?: unknown
      styleVars?: unknown
      label?: unknown
    }
  }
}

const cssText = (vars: Record<string, unknown>) => Object.entries(vars)
  .map(([name, value]) => `${name.startsWith("--") ? name : `--${name}`}: ${String(value)}`)
  .join("; ")

const classList = (base: string, mods: Record<string, unknown>) => {
  const modifiers = Object.entries(mods)
    .filter(([, value]) => Boolean(value))
    .map(([name, value]) => value === true ? `${base}--${name}` : `${base}--${name}-${String(value)}`)
  return [base, ...modifiers].join(" ")
}

const observableOr = <T,>(value: unknown, transform: (value: T) => string): unknown => {
  const source = value as { to?: (fn: (value: T) => string) => unknown }
  if (typeof source.to === "function") return source.to(transform)
  return transform(value as T)
}

function createCardInflator() {
  const inflator = new WebInflator

  inflator.jsxAttributes.set("classMods", context => {
    if (context.value == null) return
    const base = typeof context.props.className === "string" ? context.props.className : ""
    const build = (mods: Record<string, unknown>) => classList(base, mods)
    context.bind("className", observableOr(context.value, build))
  })

  inflator.jsxAttributes.set("styleVars", context => {
    if (context.value == null) return
    context.bind("style", observableOr(context.value, cssText))
  })

  inflator.jsxAttributes.set("label", context => {
    if (context.value != null) context.bind("ariaLabel", context.value)
  })

  return inflator
}

export function CustomAttributesLabDemo(this: Tama.Component) {
  const raised = new State(true)
  const tone = new State("mint")
  const label = new State("Primary card")
  const mods = State.combine([raised, tone], (raised, tone) => ({ raised, tone }))
  const vars = tone.to(value => ({ "--card-tone": value === "mint" ? "#2f9e78" : "#b45309", "--card-pad": "1rem" }))

  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return
    const inflator = createCardInflator()
    const view = inflator.inflate(
      <article className="demo-custom-attributes-lab__card" classMods={mods} styleVars={vars} label={label}>
        <p className="demo-custom-attributes-lab__eyebrow">Local inflator</p>
        <h3>{label}</h3>
        <p>Three custom attributes on one card.</p>
      </article>
    )
    node.replaceChildren(view as Node)
    this.disposal.add(() => { if (view instanceof Node) view.remove() })
  }

  return (
    <div className="demo-custom-attributes-lab">
      <div className="demo-custom-attributes-lab__controls">
        <button type="button" on={{ click: () => raised.set(!raised.get()) }}>
          {raised.to(value => value ? "Lower card" : "Raise card")}
        </button>
        <button type="button" on={{ click: () => tone.set(tone.get() === "mint" ? "amber" : "mint") }}>
          Switch tone
        </button>
        <button type="button" on={{ click: () => label.set(label.get() === "Primary card" ? "Secondary card" : "Primary card") }}>
          Rename label
        </button>
      </div>

      <div className="demo-custom-attributes-lab__host" ref={mount} />

      <ul className="demo-custom-attributes-lab__notes">
        <li><code>classMods</code> adds BEM modifiers for the record keys.</li>
        <li><code>styleVars</code> writes CSS custom properties through the style object.</li>
        <li><code>label</code> writes <code>aria-label</code>.</li>
      </ul>
    </div>
  )
}
