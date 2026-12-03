import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type SwitchCase = "text" | "element" | "fragment" | "default"

interface SwitchOutputProps {
  readonly switcher: Tama.Switch
}

function SwitchOutput(this: Tama.Component, props: SwitchOutputProps) {
  // The docs stage owns a shared inflator, so the demo uses the component view form.
  this.disposal.add(props.switcher.sets(this.view))
  return props.switcher.current.value
}

interface SwitchCaseRow {
  readonly key: SwitchCase
  readonly label: string
}

const CASES: readonly SwitchCaseRow[] = [
  { key: "text", label: "Text" },
  { key: "element", label: "Element" },
  { key: "fragment", label: "Fragment" },
  { key: "default", label: "Undefined" },
]

const CASE_NAMES: Readonly<Record<SwitchCase, string>> = {
  text: "text",
  element: "element",
  fragment: "fragment",
  default: "undefined",
}

export const SwitchLabDemo = () => {
  const switcher = new Tama.Switch({
    text: "A plain text case.",
    element: <strong className="demo-switch-lab__element">An element case.</strong>,
    fragment: (
      <>
        <span>A fragment</span>
        <em>with two nodes.</em>
      </>
    ),
    default: undefined,
  })
  const active = new State<SwitchCase>("text")
  const activeName = active.to(key => CASE_NAMES[key])

  switcher.set("text")

  const select = (key: SwitchCase) => {
    active.set(key)
    switcher.set(key)
  }

  return (
    <div className="demo-switch-lab">
      <p className="demo-switch-lab__note">
        One switch holds four value shapes. The output slot keeps its position when the active case is undefined.
      </p>

      <div className="demo-switch-lab__cases" role="group" ariaLabel="Switch cases">
        {CASES.map(item => (
          <button
            type="button"
            className={active.to(key => key === item.key ? "is-active" : "")}
            on={{ click: () => select(item.key) }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="demo-switch-lab__status">Active case: <strong>{activeName}</strong></p>

      <div className="demo-switch-lab__output" ariaLabel="Switch output">
        <SwitchOutput switcher={switcher} />
      </div>
    </div>
  )
}
