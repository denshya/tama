import { Tama, WebInflator } from "@denshya/tama"

let inflator: WebInflator | null = null

function getInflator() {
  return inflator ??= new WebInflator()
}

interface DemoStageProps {
  render: () => unknown
}

const fallback = () => (
  <p className="demo__fallback">This demo runs in the browser. Enable JavaScript to try it.</p>
)

/**
 * Mounts a live demo in the browser.
 *
 * A serializer may call the factory without a component instance, so the
 * null branch must not touch `this`, `props.render` or the DOM. When an
 * instance is present, the stage serializes its fallback and mounts the demo
 * after the page is inflated.
 */
export function DemoStage(this: Tama.Component, props: DemoStageProps) {
  const component = this as Tama.Component | undefined
  if (component == null) {
    return <div className="demo__stage">{fallback()}</div>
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

  return <div className="demo__stage" ref={mount}>{fallback()}</div>
}
