import { Tama, WebInflator } from "@denshya/tama"

let inflator: WebInflator | null = null

function getInflator() {
  return inflator ??= new WebInflator()
}

interface DemoStageProps {
  render: () => unknown
}

const stageStyle = {
  padding: "1.5rem",
  background: "var(--bg)",
}

/**
 * Mounts a live demo in the browser.
 *
 * documaru serializes pages on the server by calling component factories
 * without a component instance. The `this == null` branch is the SSR branch:
 * it must not touch `this`, `props.render`, or the DOM.
 */
export function DemoStage(this: Tama.Component, props: DemoStageProps) {
  const component = this as Tama.Component | undefined
  if (component == null) {
    return (
      <div className="demo__stage" style={stageStyle}>
        <p className="demo__fallback">This demo runs in the browser. Enable JavaScript to try it.</p>
      </div>
    )
  }

  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      const view = getInflator().inflate(props.render())
      node.replaceChildren(view as Node)

      component.disposal.add(() => {
        if (view instanceof Node) view.remove()
      })
    })
  }

  return <div className="demo__stage" style={stageStyle} ref={mount} />
}
