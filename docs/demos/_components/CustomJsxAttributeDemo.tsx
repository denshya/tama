import { Tama, WebInflator } from "@denshya/tama"

declare global {
  namespace JSX {
    interface CustomAttributes {
      icon?: string
      classMods?: unknown
    }
  }
}

const ICON_GLYPHS: Record<string, string> = {
  check: "✓",
  save: "↓",
  star: "★",
}

function bemClass(base: string, modifiers: Record<string, unknown>): string {
  const classes = [base]
  for (const name in modifiers) {
    if (modifiers[name]) classes.push(`${base}--${name}`)
  }
  return classes.join(" ")
}

let inflator: WebInflator | null = null

function getInflator() {
  if (inflator !== null) return inflator

  const next = new WebInflator

  next.jsxAttributes.set("icon", context => {
    if (context.value == null) return

    const name = String(context.value)
    const glyph = ICON_GLYPHS[name] ?? "?"
    const base = String(context.props.className ?? "")
    const iconClass = bemClass("demo-custom-jsx-attribute__icon", { [name]: true })

    context.bind("className", [base, iconClass].filter(Boolean).join(" "))
    context.bind("data-icon", name)
    context.bind("textContent", glyph)
  })

  next.jsxAttributes.set("classMods", context => {
    const modifiers = context.value
    if (modifiers == null || Array.isArray(modifiers)) return

    const base = String(context.props.className ?? "")
    if (base === "") return

    context.bind("className", bemClass(base, modifiers as Record<string, unknown>))
  })

  inflator = next
  return next
}

export function CustomJsxAttributeDemo(this: Tama.Component) {
  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const view = getInflator().inflate(
        <div className="demo-custom-jsx-attribute__examples">
          <div className="demo-custom-jsx-attribute__row">
            <button type="button" icon="save" ariaLabel="Save draft" />
            <button type="button" icon="star" ariaLabel="Feature item" />
            <button type="button" icon="check" ariaLabel="Approve item" />
          </div>

          <article className="demo-custom-jsx-attribute__card" classMods={{ featured: true, compact: false }}>
            <span icon="star" aria={{ ariaHidden: true }} />
            <h3>Featured card</h3>
            <p>The modifier record adds <code>--featured</code> and skips <code>--compact</code>.</p>
          </article>
        </div>
      )

      node.replaceChildren(view)
      this.disposal.add(() => {
        if (view instanceof Element) view.remove()
      })
    })
  }

  return (
    <div className="demo-custom-jsx-attribute">
      <p className="demo-custom-jsx-attribute__note">
        One local inflator owns both attributes. The buttons and the card below are inflated through a ref.
      </p>
      <div ref={mount} />
    </div>
  )
}
