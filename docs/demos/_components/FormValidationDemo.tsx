import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type Field = "name" | "email" | "password"

interface FieldErrors {
  name: string
  email: string
  password: string
  form: string
}

const emptyErrors = (): FieldErrors => ({ name: "", email: "", password: "", form: "" })

const validators: Record<Field, (value: string) => string> = {
  name: value => value.trim().length >= 2 ? "" : "Enter at least 2 characters",
  email: value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? "" : "Enter a valid email address",
  password: value => value.length >= 8 ? "" : "Use at least 8 characters",
}

class SignupState {
  readonly name = new State("")
  readonly email = new State("")
  readonly password = new State("")
  readonly pending = new State(false)
  readonly success = new State("")
  readonly errors = new State<FieldErrors>(emptyErrors())

  check(field: Field) {
    const message = validators[field](this[field].get())
    this.errors.set({ ...this.errors.get(), [field]: message })
  }

  validate() {
    const errors: FieldErrors = {
      name: validators.name(this.name.get()),
      email: validators.email(this.email.get()),
      password: validators.password(this.password.get()),
      form: "",
    }
    const valid = errors.name === "" && errors.email === "" && errors.password === ""
    if (valid === false) errors.form = "Fix the marked fields and try again."

    this.errors.set(errors)
    return valid
  }
}

export function FormValidationDemo(this: Tama.Component) {
  const form = new SignupState()

  const wait = (ms: number) => new Promise<void>(resolve => {
    if (this.disposal.signal.aborted) {
      resolve()
      return
    }

    const finish = () => {
      window.clearTimeout(timer)
      this.disposal.signal.removeEventListener("abort", finish)
      resolve()
    }
    const timer = window.setTimeout(finish, ms)
    this.disposal.signal.addEventListener("abort", finish, { once: true })
  })

  const submit = async (event: Event) => {
    event.preventDefault()
    if (form.pending.get()) return

    form.success.set("")
    if (form.validate() === false) return

    const email = form.email.get()
    form.pending.set(true)
    await wait(600)

    if (this.disposal.signal.aborted) return

    if (email === "taken@example.com") {
      form.errors.set({ ...emptyErrors(), email: "This email is already registered", form: "Choose another email." })
    } else {
      form.success.set(`Account created for ${email}`)
    }

    form.pending.set(false)
  }

  return (
    <div className="demo-form-validation">
      <form className="demo-form-validation__form" novalidate on={{ submit }}>
        <label className="demo-field">
          <span>Name</span>
          <input
            value={form.name}
            aria-label="Name"
            aria-invalid={form.errors.to(errors => errors.name !== "")}
            on={{ blur: () => form.check("name") }}
          />
          <span className="demo-form-validation__error">{form.errors.to(errors => errors.name)}</span>
        </label>

        <label className="demo-field">
          <span>Email</span>
          <input
            type="email"
            value={form.email}
            aria-label="Email"
            aria-invalid={form.errors.to(errors => errors.email !== "")}
            on={{ blur: () => form.check("email") }}
          />
          <span className="demo-form-validation__error">{form.errors.to(errors => errors.email)}</span>
        </label>

        <label className="demo-field">
          <span>Password</span>
          <input
            type="password"
            value={form.password}
            aria-label="Password"
            aria-invalid={form.errors.to(errors => errors.password !== "")}
            on={{ blur: () => form.check("password") }}
          />
          <span className="demo-form-validation__error">{form.errors.to(errors => errors.password)}</span>
        </label>

        <p className="demo-form-validation__summary" role="alert">{form.errors.to(errors => errors.form)}</p>

        <div className="demo-form-validation__actions">
          <button type="submit" disabled={form.pending}>
            {form.pending.to(pending => pending ? "Creating..." : "Create account")}
          </button>
        </div>

        <p className="demo-form-validation__success" role="status">{form.success}</p>
      </form>
    </div>
  )
}
