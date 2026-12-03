import { State } from "@denshya/reactive"

type PreviewSource = "name" | "alias"
type Role = "engineer" | "designer" | "writer"

const INITIAL = {
  name: "Ada Lovelace",
  alias: "countess",
  role: "engineer" as Role,
  subscribed: true,
  source: "name" as PreviewSource,
  volume: 40,
}

export const FormBindingLabDemo = () => {
  const name = new State(INITIAL.name)
  const alias = new State(INITIAL.alias)
  const role = new State<Role>(INITIAL.role)
  const subscribed = new State(INITIAL.subscribed)
  const source = new State<PreviewSource>(INITIAL.source)
  const volume = new State(INITIAL.volume)

  const preview = State.combine([source, name, alias], (which, primary, secondary) => which === "name" ? primary : secondary)
  const volumeText = volume.to(value => String(value))
  const json = State.combine(
    [name, alias, role, subscribed, source, volume],
    (nameValue, aliasValue, roleValue, subscribedValue, sourceValue, volumeValue) => JSON.stringify({
      name: nameValue,
      alias: aliasValue,
      role: roleValue,
      subscribed: subscribedValue,
      source: sourceValue,
      volume: volumeValue,
    }, null, 2),
  )

  const copyNameToAlias = () => alias.set(name.get())

  const resetAll = () => {
    name.set(INITIAL.name)
    alias.set(INITIAL.alias)
    role.set(INITIAL.role)
    subscribed.set(INITIAL.subscribed)
    source.set(INITIAL.source)
    volume.set(INITIAL.volume)
  }

  return (
    <div className="demo-form-binding-lab">
      <p className="demo-form-binding-lab__note">
        A writable binding owns its field in both directions. A readonly binding only reads. Use the buttons to write the one-way fields.
      </p>

      <div className="demo-form-binding-lab__form">
        <div className="demo-form-binding-lab__row">
          <label className="demo-field">
            <span>Name (two-way)</span>
            <input value={name} ariaLabel="Name" />
          </label>

          <label className="demo-field">
            <span>Alias (readonly binding)</span>
            <input value={alias.readonly} readOnly ariaLabel="Alias" />
          </label>
        </div>

        <div className="demo-form-binding-lab__actions">
          <button type="button" on={{ click: copyNameToAlias }}>Copy name to alias</button>
          <span className="demo-form-binding-lab__note">The alias field cannot write its state. The button writes it.</span>
        </div>

        <div className="demo-form-binding-lab__row">
          <label className="demo-field">
            <span>Role (select)</span>
            <select value={role} ariaLabel="Role">
              <option value="engineer">Engineer</option>
              <option value="designer">Designer</option>
              <option value="writer">Writer</option>
            </select>
          </label>

          <label className="demo-field">
            <span>Preview (readonly)</span>
            <input value={preview.readonly} readOnly ariaLabel="Preview" />
          </label>
        </div>

        <fieldset className="demo-form-binding-lab__group">
          <legend>Preview source</legend>
          <div className="demo-form-binding-lab__radios">
            <label>
              <input
                type="radio"
                name="preview-source"
                checked={source.is("name")}
                on={{ change: () => source.set("name") }}
              />
              name
            </label>
            <label>
              <input
                type="radio"
                name="preview-source"
                checked={source.is("alias")}
                on={{ change: () => source.set("alias") }}
              />
              alias
            </label>
          </div>
        </fieldset>

        <label className="demo-form-binding-lab__check">
          <input
            type="checkbox"
            checked={subscribed}
            on={{ change: event => subscribed.set((event.target as HTMLInputElement).checked) }}
          />
          Subscribed
        </label>

        <label className="demo-field">
          <span>Volume (range, readonly plus setter): {volume}</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={volumeText.readonly}
            on={{ input: event => volume.set((event.target as HTMLInputElement).valueAsNumber) }}
            ariaLabel="Volume"
          />
        </label>

        <div className="demo-form-binding-lab__actions">
          <button type="button" on={{ click: resetAll }}>Reset all</button>
          <span className="demo-form-binding-lab__note">Reset writes every state, not the DOM.</span>
        </div>

        <pre className="demo-form-binding-lab__json">{json}</pre>
      </div>
    </div>
  )
}
