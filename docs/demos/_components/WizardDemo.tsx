import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type Step = 1 | 2 | 3

const STEPS = [
  { value: 1 as Step, label: "Account" },
  { value: 2 as Step, label: "Profile" },
  { value: 3 as Step, label: "Review" },
]

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

class WizardState {
  readonly step = new State<Step>(1)
  readonly username = new State("")
  readonly email = new State("")
  readonly name = new State("")
  readonly role = new State("developer")
  readonly pending = new State(false)
  readonly done = new State(false)
  readonly error = new State("")

  readonly validators: Record<Step, () => string> = {
    1: () => {
      if (this.username.get().trim().length < 3) return "Use at least 3 characters for the username."
      if (emailPattern.test(this.email.get().trim()) === false) return "Enter an email like ada@example.com."
      return ""
    },
    2: () => {
      if (this.name.get().trim() === "") return "Enter a display name."
      return ""
    },
    3: () => "",
  }

  validate(step: Step): string { return this.validators[step]() }

  next(): void {
    const message = this.validate(this.step.get())
    if (message !== "") this.error.set(message)
    else {
      this.error.set("")
      if (this.step.get() < 3) this.step.set(current => (current + 1) as Step)
    }
  }
  back(): void {
    this.error.set("")
    if (this.step.get() > 1) this.step.set(current => (current - 1) as Step)
  }
  reset(): void {
    this.step.set(1)
    this.username.set("")
    this.email.set("")
    this.name.set("")
    this.role.set("developer")
    this.pending.set(false)
    this.done.set(false)
    this.error.set("")
  }
}

function wait(signal: AbortSignal, ms: number): Promise<void> {
  if (signal.aborted) return Promise.resolve()

  return new Promise(resolve => {
    let timer = 0
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    timer = window.setTimeout(finish, ms)
    signal.addEventListener("abort", finish, { once: true })
  })
}

export function WizardDemo(this: Tama.Component) {
  const wizard = new WizardState()
  const isAccount = wizard.step.is(1)
  const isProfile = wizard.step.is(2)
  const isReview = wizard.step.is(3)
  const cannotGoBack = State.combine([wizard.step, wizard.pending], (step: Step, pending: boolean) => step === 1 || pending)
  const showNext = wizard.step.to(value => value < 3)
  const showForm = wizard.done.to(value => value === false)
  const submitLabel = wizard.pending.to(value => value ? "Sending..." : "Submit")
  const submit = async () => {
    if (wizard.step.get() !== 3 || wizard.pending.get()) return

    const message = wizard.validate(3)
    if (message !== "") {
      wizard.error.set(message)
      return
    }

    wizard.pending.set(true)
    wizard.error.set("")

    await wait(this.disposal.signal, 700)
    if (this.disposal.signal.aborted) return

    wizard.pending.set(false)
    wizard.done.set(true)
  }

  return (
    <div className="demo-wizard">
      <header className="demo-wizard__header">
        <div>
          <p className="demo-wizard__eyebrow">Account setup</p>
          <h3>Step {wizard.step} of 3</h3>
        </div>
        <p className="demo-wizard__note">Next validates. Back keeps the draft.</p>
      </header>

      <ol className="demo-wizard__steps" ariaLabel="Progress">
        {STEPS.map(item => (
          <li className={wizard.step.to(current => current === item.value ? "is-current" : current > item.value ? "is-done" : "")}>
            <span>{item.value}</span>
            {item.label}
          </li>
        ))}
      </ol>

      <form className="demo-wizard__form" mounted={showForm} noValidate on={{ submit: event => { event.preventDefault(); void submit() } }}>
        <fieldset className="demo-wizard__step" mounted={isAccount}>
          <legend>Account</legend>
          <label className="demo-field">
            <span>Username</span>
            <input value={wizard.username} ariaLabel="Username" autoComplete="username" />
          </label>
          <label className="demo-field">
            <span>Email</span>
            <input value={wizard.email} type="email" ariaLabel="Email" autoComplete="email" />
          </label>
        </fieldset>

        <fieldset className="demo-wizard__step" mounted={isProfile}>
          <legend>Profile</legend>
          <label className="demo-field">
            <span>Display name</span>
            <input value={wizard.name} ariaLabel="Display name" autoComplete="name" />
          </label>
          <label className="demo-field">
            <span>Role</span>
            <select value={wizard.role} ariaLabel="Role">
              <option value="developer">Developer</option>
              <option value="designer">Designer</option>
              <option value="manager">Manager</option>
            </select>
          </label>
        </fieldset>

        <fieldset className="demo-wizard__step" mounted={isReview}>
          <legend>Review</legend>
          <dl className="demo-wizard__review">
            <div><dt>Username</dt><dd>{wizard.username}</dd></div>
            <div><dt>Email</dt><dd>{wizard.email}</dd></div>
            <div><dt>Display name</dt><dd>{wizard.name}</dd></div>
            <div><dt>Role</dt><dd>{wizard.role}</dd></div>
          </dl>
        </fieldset>

        <p className="demo-wizard__error" role="alert">{wizard.error}</p>

        <div className="demo-wizard__actions">
          <button type="button" disabled={cannotGoBack} on={{ click: () => wizard.back() }}>Back</button>
          <button type="button" mounted={showNext} on={{ click: () => wizard.next() }}>Next</button>
          <button type="submit" mounted={isReview} disabled={wizard.pending}>{submitLabel}</button>
        </div>
      </form>

      <section className="demo-wizard__success" mounted={wizard.done}>
        <strong>Account created</strong>
        <p>{wizard.name} starts with the {wizard.role} role.</p>
        <button type="button" on={{ click: () => wizard.reset() }}>Start over</button>
      </section>
    </div>
  )
}
