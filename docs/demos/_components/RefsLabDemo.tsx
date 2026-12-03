import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const items = Array.from({ length: 12 }, (_, index) => `List item ${index + 1}`)

export function RefsLabDemo(this: Tama.Component) {
  const width = new State(0)
  const height = new State(0)
  const dialogStatus = new State("closed")

  let input: HTMLInputElement | null = null
  let list: HTMLUListElement | null = null
  let dialog: HTMLDialogElement | null = null

  const focusInput = () => {
    input?.focus()
    input?.select()
  }

  const scrollToLast = () => {
    if (list == null) return
    list.scrollTo({ top: list.scrollHeight, behavior: "smooth" })
  }

  const measure = (node: HTMLDivElement | null) => {
    if (node == null) return

    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (rect == null) return

      width.set(Math.round(rect.width))
      height.set(Math.round(rect.height))
    })

    observer.observe(node)
    this.disposal.add(() => observer.disconnect())
  }

  const bindDialog = (node: HTMLDialogElement | null) => {
    dialog = node
    if (node == null) return

    const onClose = () => dialogStatus.set("closed")
    node.addEventListener("close", onClose)
    this.disposal.add(() => {
      node.removeEventListener("close", onClose)
      if (node.open) node.close()
    })
  }

  const openDialog = () => {
    if (dialog == null || dialog.open) return
    dialog.showModal()
    dialogStatus.set("open")
  }

  return (
    <div className="demo-refs-lab">
      <p className="demo-refs-lab__hint">
        Each tile uses a callback ref. The ref stores the node once, and the handler uses it later.
      </p>

      <div className="demo-refs-lab__grid">
        <section className="demo-refs-lab__cell">
          <h3>Focus</h3>
          <input className="demo-refs-lab__input" placeholder="Focus me" aria-label="Focus target" ref={node => { input = node }} />
          <button type="button" on={{ click: focusInput }}>Focus input</button>
        </section>

        <section className="demo-refs-lab__cell">
          <h3>Scroll</h3>
          <ul className="demo-refs-lab__list" ref={node => { list = node }}>
            {items.map(item => <li>{item}</li>)}
          </ul>
          <button type="button" on={{ click: scrollToLast }}>Scroll to last</button>
        </section>

        <section className="demo-refs-lab__cell">
          <h3>Measure</h3>
          <div className="demo-refs-lab__box" ref={measure}>Drag the corner</div>
          <p className="demo-refs-lab__size">Width {width} px, height {height} px</p>
        </section>

        <section className="demo-refs-lab__cell">
          <h3>Dialog</h3>
          <p className="demo-refs-lab__size">Status: {dialogStatus}</p>
          <button type="button" on={{ click: openDialog }}>Open native dialog</button>
        </section>
      </div>

      <dialog className="demo-refs-lab__dialog" aria-label="Refs demo dialog" ref={bindDialog}>
        <h3>Native dialog</h3>
        <p>This uses the browser top layer. No portal and no focus trap code.</p>
        <button type="button" on={{ click: () => dialog?.close() }}>Close</button>
      </dialog>
    </div>
  )
}
