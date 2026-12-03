import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

export function ModalDemo(this: Tama.Component) {
  const open = new State(false)
  const saved = new State("")

  let trigger: HTMLButtonElement | null = null
  let closeModal: ((restoreFocus?: boolean) => void) | null = null

  const openModal = () => {
    if (closeModal != null) return

    let layer: HTMLDivElement | null = null
    let panel: HTMLFormElement | null = null
    const field = { current: null as HTMLInputElement | null }

    const confirm = (event: Event) => {
      event.preventDefault()
      saved.set(field.current?.value.trim() || "Anonymous")
      closeModal?.()
    }

    const view = this.inflator.inflate(
      <div
        className="demo-modal__layer"
        role="dialog"
        aria-modal="true"
        aria-label="Edit profile"
        ref={element => { layer = element }}
        on={{ click: event => { if (event.target === layer) closeModal?.() } }}
      >
        <form className="demo-modal__panel" ref={element => { panel = element }} on={{ submit: confirm }}>
          <h2 className="demo-modal__title">Edit profile</h2>
          <p className="demo-modal__hint">Press Escape to close. Tab stays inside the dialog.</p>

          <label className="demo-field">
            <span>Display name</span>
            <input placeholder="Ada Lovelace" aria-label="Display name" ref={element => { field.current = element }} />
          </label>

          <div className="demo-modal__actions">
            <button type="button" on={{ click: () => closeModal?.() }}>Cancel</button>
            <button type="submit">Save</button>
          </div>
        </form>
      </div>
    ) as HTMLDivElement

    const previousOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.append(view)
    document.body.style.overflow = "hidden"
    document.documentElement.style.overflow = "hidden"
    open.set(true)

    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>(
      "button, input, select, textarea, a[href], [tabindex]:not([tabindex=\"-1\"])"
    ) ?? [])

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        closeModal?.()
        return
      }
      if (event.key !== "Tab") return

      const controls = focusable()
      if (controls.length === 0) return

      const first = controls[0]
      const last = controls[controls.length - 1]
      if (panel?.contains(document.activeElement) === false) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
        return
      }

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (event.shiftKey === false && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    const teardown = (restoreFocus: boolean) => {
      document.removeEventListener("keydown", onKeyDown)
      view.remove()
      document.body.style.overflow = previousOverflow
      document.documentElement.style.overflow = previousRootOverflow
      open.set(false)
      closeModal = null
      if (restoreFocus) trigger?.focus()
    }

    document.addEventListener("keydown", onKeyDown)
    closeModal = restoreFocus => teardown(restoreFocus !== false)
    field.current?.focus()
  }

  this.disposal.add(() => closeModal?.(false))

  return (
    <div className="demo-modal">
      <button
        type="button"
        ref={element => { trigger = element }}
        aria-haspopup="dialog"
        aria-expanded={open}
        on={{ click: openModal }}
      >
        Open dialog
      </button>

      <p className="demo-modal__status">
        {saved.to(value => value === "" ? "No name saved yet" : `Saved name: ${value}`)}
      </p>
    </div>
  )
}
