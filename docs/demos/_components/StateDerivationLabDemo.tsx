import { State } from "@denshya/reactive"

const fullNameOf = (first: string, last: string) => `${first} ${last}`.trim() || "Anonymous"
const initialsOf = (first: string, last: string) => `${first.trim().charAt(0)}${last.trim().charAt(0)}`.toUpperCase() || "?"

export const StateDerivationLabDemo = () => {
  const first = new State("Ada")
  const last = new State("Lovelace")
  const counter = new State(0)
  const profile = new State({ label: "Tama", version: "0.10" })

  const fullName = State.combine([first, last], fullNameOf)
  const initials = State.combine([first, last], initialsOf)
  const greeting = State.f`Hello, ${fullName}!`
  const isEven = counter.is(value => value % 2 === 0)
  const parity = counter.to(value => value % 2 === 0 ? "even" : "odd")
  const profileLabel = profile.$.label
  const profileJson = profile.to(value => JSON.stringify(value))

  const initialFullName = fullName.get()

  return (
    <div className="demo-state-derivation-lab">
      <p className="demo-state-derivation-lab__note">
        Live rows update from their source. The frozen row is a plain string copied once with get().
      </p>

      <div className="demo-state-derivation-lab__names">
        <label className="demo-field">
          <span>First name</span>
          <input value={first} ariaLabel="First name" />
        </label>
        <label className="demo-field">
          <span>Last name</span>
          <input value={last} ariaLabel="Last name" />
        </label>
      </div>

      <dl className="demo-state-derivation-lab__facts">
        <div>
          <dt>fullName (combine)</dt>
          <dd>{fullName}</dd>
        </div>
        <div>
          <dt>initials (combine)</dt>
          <dd>{initials}</dd>
        </div>
        <div>
          <dt>greeting (f)</dt>
          <dd>{greeting}</dd>
        </div>
        <div className="demo-state-derivation-lab__fact--frozen">
          <dt>snapshot (get)</dt>
          <dd>{initialFullName}</dd>
        </div>
      </dl>

      <div className="demo-state-derivation-lab__counter">
        <button type="button" on={{ click: () => counter.set(value => value - 1) }}>Decrease</button>
        <span className="demo-state-derivation-lab__value">{counter}</span>
        <button type="button" on={{ click: () => counter.set(value => value + 1) }}>Increase</button>
        <span className="demo-state-derivation-lab__flag">isEven: {isEven}</span>
        <span className="demo-state-derivation-lab__flag">{parity}</span>
      </div>

      <div className="demo-state-derivation-lab__profile">
        <label className="demo-field">
          <span>Profile label ($)</span>
          <input value={profileLabel} ariaLabel="Profile label" />
        </label>
        <code>{profileJson}</code>
      </div>

      <p className="demo-state-derivation-lab__note">
        A to() fork detaches from its source when its last observer leaves. A DOM binding keeps it attached while the node lives.
      </p>
    </div>
  )
}
