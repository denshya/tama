import { State } from "@denshya/reactive"

const contactOptions = ["email", "phone", "none"] as const

export const TwoWayFormDemo = () => {
  const fullName = new State("Ada Lovelace")
  const email = new State("ada@example.com")
  const password = new State("")
  const age = new State("36")
  const startDate = new State("2026-01-01")
  const accent = new State("#3b82f6")
  const experience = new State("5")
  const bio = new State("")
  const plan = new State("standard")
  const newsletter = new State(false)
  const contact = new State<(typeof contactOptions)[number]>("email")
  const confirmation = new State("")

  const values = State.collect({
    fullName, email, password, age, startDate, accent, experience, bio, plan, newsletter, contact,
  })
  const summary = values.to(value => JSON.stringify(value, null, 2))

  const submit = (event: Event) => {
    event.preventDefault()
    confirmation.set(`Form submitted for ${fullName.get().trim() || "an unnamed user"}.`)
  }

  return (
    <form className="demo-two-way-form" on={{ submit }}>
      <div className="demo-two-way-form__grid">
        <label className="demo-field">
          <span>Full name</span>
          <input value={fullName} autoComplete="name" />
        </label>

        <label className="demo-field">
          <span>Email</span>
          <input type="email" value={email} autoComplete="email" />
        </label>

        <label className="demo-field">
          <span>Password</span>
          <input type="password" value={password} autoComplete="new-password" />
        </label>

        <label className="demo-field">
          <span>Age</span>
          <input type="number" min="18" max="99" value={age} />
        </label>

        <label className="demo-field">
          <span>Start date</span>
          <input type="date" value={startDate} />
        </label>

        <label className="demo-field">
          <span>Accent</span>
          <input type="color" value={accent} />
        </label>

        <label className="demo-field">
          <span>Plan</span>
          <select value={plan}>
            <option value="standard">Standard</option>
            <option value="team">Team</option>
            <option value="enterprise">Enterprise</option>
          </select>
        </label>

        <label className="demo-field demo-two-way-form__wide">
          <span>Experience: {experience} years</span>
          <input type="range" min="0" max="10" value={experience} />
        </label>

        <label className="demo-field demo-two-way-form__wide">
          <span>Bio</span>
          <textarea value={bio} rows={3} placeholder="A short introduction" />
        </label>
      </div>

      <label className="demo-two-way-form__choice">
        <input
          type="checkbox"
          checked={newsletter}
          on={{ change: event => newsletter.set((event.target as HTMLInputElement).checked) }}
        />
        <span>Send product news</span>
      </label>

      <fieldset className="demo-two-way-form__group">
        <legend>Preferred contact</legend>
        {contactOptions.map(option => (
          <label className="demo-two-way-form__choice">
            <input
              type="radio"
              name="contact"
              value={option}
              checked={contact.to(value => value === option)}
              on={{ change: () => contact.set(option) }}
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>

      <div className="demo-two-way-form__summary-block">
        <span className="demo-two-way-form__summary-label">Live summary</span>
        <pre className="demo-two-way-form__summary">{summary}</pre>
      </div>

      <div className="demo-two-way-form__actions">
        <button type="submit">Submit</button>
        <span className="demo-two-way-form__status" role="status">{confirmation}</span>
      </div>

      <p className="demo-two-way-form__note">
        File inputs cannot use <code>value</code>. Read <code>event.target.files</code> in a change handler.
      </p>
    </form>
  )
}
