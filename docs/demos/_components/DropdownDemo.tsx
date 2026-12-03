import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

interface DropdownProps {
  label: string
  items: readonly string[]
}

function Dropdown(this: Tama.Component, props: DropdownProps) {
  const open = new State(false)
  const selected = new State(props.items[0] ?? "")

  let wrapper: HTMLDivElement | null = null
  let trigger: HTMLButtonElement | null = null
  let menu: HTMLDivElement | null = null
  let removeDocumentListeners: (() => void) | null = null

  const menuItems = () => Array.from(menu?.querySelectorAll<HTMLElement>("[role=\"menuitem\"]") ?? [])

  const focusItem = (index: number) => {
    const all = menuItems()
    if (all.length === 0) return

    all[(index + all.length) % all.length].focus()
  }

  const close = (restoreFocus: boolean) => {
    removeDocumentListeners?.()
    removeDocumentListeners = null
    if (open.get() === false) return

    open.set(false)
    if (restoreFocus) trigger?.focus()
  }

  const listen = () => {
    if (removeDocumentListeners != null) return

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target != null && wrapper?.contains(target)) return

      close(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return

      event.preventDefault()
      close(true)
    }

    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("keydown", onKeyDown)

    removeDocumentListeners = () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("keydown", onKeyDown)
    }
  }

  const show = (index: number) => {
    if (open.get() === false) {
      open.set(true)
      listen()
    }

    queueMicrotask(() => {
      if (open.get() && menu?.isConnected) focusItem(index)
    })
  }

  const toggle = () => {
    if (open.get()) close(true)
    else show(0)
  }

  const select = (item: string) => {
    selected.set(item)
    close(true)
  }

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      show(0)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      show(-1)
    }
  }

  const onMenuKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()

      const all = menuItems()
      const current = all.indexOf(document.activeElement as HTMLElement)
      const step = event.key === "ArrowDown" ? 1 : -1
      focusItem(current === -1 ? (step === 1 ? 0 : -1) : current + step)
      return
    }
    if (event.key !== "Enter") return

    const active = document.activeElement
    if (active instanceof HTMLElement && active.getAttribute("role") === "menuitem") {
      event.preventDefault()
      active.click()
    }
  }

  this.disposal.add(() => removeDocumentListeners?.())

  return (
    <div className="demo-dropdown__field" ref={element => { wrapper = element }}>
      <button
        type="button"
        className="demo-dropdown__trigger"
        ref={element => { trigger = element }}
        aria-haspopup="menu"
        aria-expanded={open}
        on={{ click: toggle, keydown: onTriggerKeyDown }}
      >
        <span>{props.label}</span>
        <span className="demo-dropdown__value">{selected}</span>
      </button>

      <div
        className="demo-dropdown__menu"
        role="menu"
        aria-label={props.label}
        mounted={open}
        ref={element => { menu = element }}
        on={{ keydown: onMenuKeyDown }}
      >
        {props.items.map(item => (
          <button
            type="button"
            role="menuitem"
            tabindex={-1}
            className={selected.to(current => current === item ? "demo-dropdown__item is-active" : "demo-dropdown__item")}
            on={{ click: () => select(item) }}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  )
}

export const DropdownDemo = () => (
  <div className="demo-dropdown">
    <p className="demo-dropdown__hint">
      Each menu owns its open and selected state. Open with ArrowDown, move with the arrow keys and select with Enter.
    </p>

    <div className="demo-dropdown__row">
      <Dropdown label="Theme" items={["Light", "Dark", "System"]} />
      <Dropdown label="Density" items={["Comfortable", "Compact"]} />
    </div>
  </div>
)
