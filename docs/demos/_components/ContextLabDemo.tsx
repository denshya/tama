import { Tama } from "@denshya/tama"

class LocaleContext {
  constructor(readonly value: string) { }
}

class ThemeContext {
  constructor(readonly value: "light" | "dark") { }
}

class AuditContext {
  constructor(readonly value: string) { }
}

const Readout = (props: { locale: string, theme: string }) => {
  return (
    <div className="demo-context-lab__readout">
      <span className="demo-context-lab__key">locale</span>
      <strong>{props.locale}</strong>
      <span className="demo-context-lab__key">theme</span>
      <strong>{props.theme}</strong>
    </div>
  )
}

function LocaleReader(this: Tama.Component) {
  const locale = this.tree.context.require(LocaleContext)
  const theme = this.tree.context.require(ThemeContext)

  return <Readout locale={locale.value} theme={theme.value} />
}

function DeepBranch(this: Tama.Component) {
  const locale = this.tree.context.require(LocaleContext)
  const theme = this.tree.context.require(ThemeContext)

  return (
    <div className="demo-context-lab__deep">
      <p className="demo-context-lab__hint">
        This wrapper provides nothing. It reads the nearest values itself.
      </p>
      <Readout locale={locale.value} theme={theme.value} />
    </div>
  )
}

function FrenchBranch(this: Tama.Component) {
  this.tree.context.provide(new LocaleContext("fr"))

  return (
    <section className="demo-context-lab__branch">
      <h3>Nested provider: locale fr</h3>
      <LocaleReader />
      <DeepBranch />
    </section>
  )
}

function readAudit(component: Tama.Component) {
  try {
    return component.tree.context.require(AuditContext)
  } catch {
    return null
  }
}

function GuardedAuditReader(this: Tama.Component) {
  const audit = readAudit(this)

  if (audit == null) {
    return (
      <p className="demo-context-lab__guard">
        No <code>AuditContext</code> is provided. The guard caught the error and returned this fallback.
      </p>
    )
  }

  return <p className="demo-context-lab__audit">{audit.value}</p>
}

export function ContextLabDemo(this: Tama.Component) {
  this.tree.context.provide(new LocaleContext("en"))
  this.tree.context.provide(new ThemeContext("light"))

  return (
    <div className="demo-context-lab">
      <section className="demo-context-lab__panel">
        <h3>Root: locale en, theme light</h3>
        <LocaleReader />
      </section>

      <FrenchBranch />

      <section className="demo-context-lab__panel demo-context-lab__panel--guard">
        <h3>Missing provider: AuditContext</h3>
        <GuardedAuditReader />
      </section>
    </div>
  )
}
