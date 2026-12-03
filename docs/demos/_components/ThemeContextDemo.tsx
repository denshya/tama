import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type ThemeMode = "light" | "dark" | "system"
type ThemeName = "light" | "dark"

class ThemeContext {
  constructor(
    readonly mode: State<ThemeMode>,
    readonly resolved: State<ThemeName>,
    readonly setMode: (mode: ThemeMode) => void,
  ) {}
}

const themeClass = (theme: ThemeName) => `demo-theme-context--${theme}`

function createTheme(owner: Tama.Component, initial: ThemeMode): ThemeContext {
  const mode = new State<ThemeMode>(initial)
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  const resolve = (value: ThemeMode): ThemeName => value === "system" ? (media.matches ? "dark" : "light") : value
  const resolved = new State<ThemeName>(resolve(initial))
  const refresh = () => resolved.set(resolve(mode.get()))
  const subscription = mode.subscribe(refresh)
  const onMediaChange = () => {
    if (mode.get() === "system") refresh()
  }

  media.addEventListener("change", onMediaChange)
  owner.disposal.add(() => {
    subscription.unsubscribe()
    media.removeEventListener("change", onMediaChange)
  })

  return new ThemeContext(mode, resolved, value => mode.set(value))
}

function ThemeHeader(this: Tama.Component) {
  const theme = this.tree.context.require(ThemeContext)

  return (
    <div className="demo-theme-context__surface demo-theme-context__header">
      <span className="demo-theme-context__badge">{theme.resolved}</span>
      <span>Mode: {theme.mode}</span>
      <button type="button" on={{ click: () => theme.setMode(theme.resolved.get() === "dark" ? "light" : "dark") }}>
        Switch theme
      </button>
    </div>
  )
}

function ThemeFooter(this: Tama.Component) {
  const theme = this.tree.context.require(ThemeContext)

  return <p className="demo-theme-context__note">A deeper consumer sees {theme.mode} and resolves to {theme.resolved}.</p>
}

function ThemeCard(this: Tama.Component) {
  const theme = this.tree.context.require(ThemeContext)

  return (
    <article className="demo-theme-context__surface demo-theme-context__card">
      <h3>Card consumer</h3>
      <p>This card reads the nearest provider. Mode: {theme.mode}. Resolved: {theme.resolved}.</p>
      <ThemeFooter />
    </article>
  )
}

function ThemeOverride(this: Tama.Component) {
  const theme = createTheme(this, "dark")
  this.tree.context.provide(theme)

  return (
    <section className={theme.resolved.to(value => `demo-theme-context__surface demo-theme-context__nested ${themeClass(value)}`)}>
      <div className="demo-theme-context__header">
        <strong>Nested provider</strong>
        <label className="demo-field">
          <span>Subtree theme</span>
          <select value={theme.mode}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </label>
      </div>
      <ThemeCard />
    </section>
  )
}

export function ThemeContextDemo(this: Tama.Component) {
  const theme = createTheme(this, "system")
  this.tree.context.provide(theme)

  return (
    <div className={theme.resolved.to(value => `demo-theme-context ${themeClass(value)}`)}>
      <div className="demo-theme-context__bar">
        <strong>Theme context</strong>
        <label className="demo-field">
          <span>Page theme</span>
          <select value={theme.mode}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </label>
      </div>
      <ThemeHeader />
      <ThemeCard />
      <ThemeOverride />
    </div>
  )
}
