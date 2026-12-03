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
 * Releases bindings and component disposals under a detached demo view.
 *
 * The stage removes the view outside the page component tree, so the normal
 * release walk does not see it. Walking the subtree keeps timers and listeners
 * owned by the demo from outliving the stage.
 */
const release = (value: unknown): void => {
  if (value instanceof Node) {
    WebInflator.dispose(value)
    for (const child of Array.from(value.childNodes)) release(child)
    if (typeof (value as ChildNode).remove === "function") (value as ChildNode).remove()
    return
  }
  if (value != null && typeof value === "object") WebInflator.dispose(value)
}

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
        release(view)
      })
    })
  }

  return <div className="demo__stage" ref={mount}>{fallback()}</div>
}
