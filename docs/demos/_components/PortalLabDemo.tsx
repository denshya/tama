import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"
const focusable = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
  .filter(node => node.hasAttribute("disabled") === false)
const wrapTab = (event: KeyboardEvent, root: HTMLElement | null) => {
  if (event.key !== "Tab" || root == null) return
  const items = focusable(root)
  const first = items[0]
  const last = items.at(-1)
  if (first == null || last == null) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}
export function PortalLabDemo(this: Tama.Component) {
  const triggerRef = { current: null as HTMLButtonElement | null }
  const wrapRef = { current: null as HTMLDivElement | null }
  const menuRef = { current: null as HTMLDivElement | null }
  const open = new State(false)
  const choice = new State("Choose action")
  const status = new State("")
  let modal: HTMLDivElement | null = null
  let restoreFocus: HTMLElement | null = null
  let toast: HTMLDivElement | null = null
  let toastTimer: ReturnType<typeof setTimeout> | null = null
  let detachOutside: (() => void) | null = null
  const closeModal = () => {
    if (modal == null) return
    modal.remove()
    modal = null
    if (restoreFocus?.isConnected) restoreFocus.focus()
    restoreFocus = null
  }
  const menuItems = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']") ?? [])]
  const focusItem = (index: number) => {
    const items = menuItems()
    if (items.length > 0) items[(index + items.length) % items.length].focus()
  }
  const onModalKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      closeModal()
      return
    }
    wrapTab(event, modal?.querySelector<HTMLElement>("[role='dialog']") ?? null)
  }
  const onBackdrop = (event: Event) => { if (event.target === modal) closeModal() }
  const openModal = () => {
    if (modal != null) return
    restoreFocus = document.activeElement as HTMLElement | null
    const view = this.inflator.inflate(
      <div className="demo-portal-lab__backdrop" role="presentation" on={{ keydown: onModalKey, pointerdown: onBackdrop }}>
        <div className="demo-portal-lab__dialog" role="dialog" aria-label="Demo dialog" aria-modal="true">
          <h3>Detached dialog</h3>
          <p>This view lives at the end of <code>document.body</code>.</p>
          <input data-autofocus="true" aria-label="Name" placeholder="Ada" />
          <div className="demo-portal-lab__actions">
            <button type="button" on={{ click: closeModal }}>Cancel</button>
            <button type="button" on={{ click: () => { status.set("Dialog saved"); closeModal() } }}>Save</button>
          </div>
        </div>
      </div>
    )
    modal = view as HTMLDivElement
    document.body.append(modal)
    modal.querySelector<HTMLElement>("[data-autofocus]")?.focus()
  }
  const showToast = () => {
    toast?.remove()
    toast = null
    if (toastTimer != null) clearTimeout(toastTimer)
    const view = this.inflator.inflate(<div className="demo-portal-lab__toast" role="status" aria-live="polite">Draft saved</div>)
    toast = view as HTMLDivElement
    document.body.append(toast)
    toastTimer = setTimeout(() => {
      toast?.remove()
      toast = null
      toastTimer = null
    }, 2600)
  }
  const attachOutside = () => {
    if (detachOutside != null) return
    const handler = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target != null && wrapRef.current?.contains(target)) return
      open.set(false)
    }
    document.addEventListener("pointerdown", handler, true)
    detachOutside = () => document.removeEventListener("pointerdown", handler, true)
  }
  const detachOutsideHandler = () => {
    detachOutside?.()
    detachOutside = null
  }
  const onMenuKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      open.set(false)
      triggerRef.current?.focus()
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    const items = menuItems()
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === "ArrowDown" ? 1 : -1
    const next = current === -1 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length
    items[next].focus()
  }
  const onTrigger = () => {
    const next = !open.get()
    open.set(next)
    if (next) queueMicrotask(() => focusItem(0))
  }
  const onTriggerKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      open.set(false)
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    if (!open.get()) open.set(true)
    queueMicrotask(() => focusItem(event.key === "ArrowDown" ? 0 : -1))
  }
  const choose = (value: string) => {
    choice.set(value)
    open.set(false)
    triggerRef.current?.focus()
  }
  this.disposal.add(closeModal)
  this.disposal.add(() => {
    if (toastTimer != null) clearTimeout(toastTimer)
    toast?.remove()
    toast = null
  })
  this.disposal.add(open.subscribe(value => value ? attachOutside() : detachOutsideHandler()))
  this.disposal.add(detachOutsideHandler)
  return (
    <div className="demo-portal-lab">
      <div className="demo-portal-lab__grid">
        <section className="demo-portal-lab__panel">
          <h3>Modal</h3>
          <p>Backdrop, Escape, focus trap, focus restore.</p>
          <button type="button" on={{ click: openModal }}>Open modal</button>
          <p className="demo-portal-lab__hint">{status}</p>
        </section>
        <section className="demo-portal-lab__panel">
          <h3>Toast</h3>
          <p>A detached status view with one timer.</p>
          <button type="button" on={{ click: showToast }}>Show toast</button>
        </section>
        <section className="demo-portal-lab__panel">
          <h3>Tooltip</h3>
          <p>CSS only, on hover and focus.</p>
          <span className="demo-portal-lab__tip" tabindex={0} data-tooltip="No portal, no listener.">Hover or focus</span>
        </section>
        <section className="demo-portal-lab__panel">
          <h3>Dropdown</h3>
          <p>Outside click, Escape, arrow keys.</p>
          <div className="demo-portal-lab__menu-wrap" ref={wrapRef}>
            <button ref={triggerRef} type="button" className="demo-portal-lab__trigger" aria-haspopup="menu" aria-expanded={open} on={{ click: onTrigger, keydown: onTriggerKey }}>
              {choice}
            </button>
            <div ref={menuRef} className="demo-portal-lab__menu" role="menu" style={{ position: "static", marginTop: "0.25rem" }} mounted={open} on={{ keydown: onMenuKey }}>
              <button type="button" role="menuitem" on={{ click: () => choose("Duplicate") }}>Duplicate</button>
              <button type="button" role="menuitem" on={{ click: () => choose("Archive") }}>Archive</button>
              <button type="button" role="menuitem" on={{ click: () => choose("Delete") }}>Delete</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
