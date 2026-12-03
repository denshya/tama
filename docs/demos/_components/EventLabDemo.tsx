import { State, StateArray } from "@denshya/reactive"

const MAX_LOG = 8

const tagNameOf = (target: EventTarget | null) => {
  if (target == null) return "none"
  if (target instanceof Element) return target.tagName
  return target.constructor.name
}

export const EventLabDemo = () => {
  const lastEvent = new State("none")
  const targetTag = new State("none")
  const currentTag = new State("none")
  const log = new StateArray<string>([])

  const record = (entry: string) => {
    log.set(entries => [entry, ...entries].slice(0, MAX_LOG))
  }

  const logClick = (event: MouseEvent) => {
    const target = tagNameOf(event.target)
    const current = tagNameOf(event.currentTarget)
    lastEvent.set(`click on ${target}`)
    targetTag.set(target)
    currentTag.set(current)
    record(`click: target ${target}, currentTarget ${current}`)
  }

  const logKey = (event: KeyboardEvent) => {
    const target = tagNameOf(event.target)
    lastEvent.set(`keydown ${event.key}`)
    targetTag.set(target)
    currentTag.set(tagNameOf(event.currentTarget))
    record(`keydown: key ${event.key}, target ${target}`)
  }

  const preventSubmit = (event: SubmitEvent) => {
    event.preventDefault()
    lastEvent.set("submit prevented")
    targetTag.set(tagNameOf(event.target))
    currentTag.set(tagNameOf(event.currentTarget))
    record("submit: default prevented")
  }

  const logLink = (event: MouseEvent) => {
    lastEvent.set("link navigation")
    targetTag.set(tagNameOf(event.target))
    currentTag.set(tagNameOf(event.currentTarget))
    record("link: default action allowed")
  }

  return (
    <div className="demo-event-lab">
      <p className="demo-event-lab__note">
        The outer block owns one click handler and one keydown handler. <code>event.target</code> is the element you used. <code>event.currentTarget</code> is the block that owns the handler.
      </p>

      <div className="demo-event-lab__target" on={{ click: logClick, keydown: logKey }}>
        <p className="demo-event-lab__target-text">Click the button, the nested text or the input. Then type in the input.</p>
        <button type="button" className="demo-event-lab__target-button">
          Click the <strong className="demo-event-lab__nested">nested strong</strong>
        </button>
        <label className="demo-field">
          <span>Keydown input</span>
          <input placeholder="Press a key" ariaLabel="Keydown input" />
        </label>
      </div>

      <div className="demo-event-lab__controls">
        <form className="demo-event-lab__form" on={{ submit: preventSubmit }}>
          <button type="submit">Submit with preventDefault</button>
        </form>

        <p className="demo-event-lab__link-row" on={{ click: logLink }}>
          <a href="#demo-event-lab-note">Follow the in-page link</a>
        </p>
      </div>

      <div className="demo-event-lab__stats">
        <p className="demo-event-lab__stat"><span>Last event</span><strong>{lastEvent}</strong></p>
        <p className="demo-event-lab__stat"><span>event.target</span><strong>{targetTag}</strong></p>
        <p className="demo-event-lab__stat"><span>event.currentTarget</span><strong>{currentTag}</strong></p>
      </div>

      <div className="demo-event-lab__log-panel">
        <h3>Event log</h3>
        <ol className="demo-event-lab__log">
          {log.map(entry => <li>{entry}</li>)}
        </ol>
      </div>

      <p className="demo-event-lab__note" id="demo-event-lab-note">
        The link scrolls here. Its handler logs the click and leaves the default action alone.
      </p>
    </div>
  )
}
