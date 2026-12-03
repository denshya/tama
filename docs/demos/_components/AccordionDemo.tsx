import { State } from "@denshya/reactive"

const sections = [
  { id: "basics", title: "Basics", body: "Only one section is open at a time. The open state holds the section ID." },
  { id: "details", title: "Details", body: "This panel is mounted only while the section is open." },
  { id: "keyboard", title: "Keyboard", body: "ArrowUp, ArrowDown, Home and End move focus between headers." },
] as const

type SectionId = (typeof sections)[number]["id"]

const PanelCounter = () => {
  const count = new State(0)

  return (
    <div className="demo-accordion__counter">
      <span>Panel counter: {count}</span>
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>Add one</button>
    </div>
  )
}

export const AccordionDemo = () => {
  const open = new State<SectionId | null>("basics")
  const headers: Partial<Record<SectionId, HTMLButtonElement | null>> = {}

  const toggle = (id: SectionId) => {
    open.set(open.get() === id ? null : id)
  }

  const move = (event: KeyboardEvent) => {
    const index = sections.findIndex(section => headers[section.id] === event.target)
    if (index === -1) return

    let next = index
    if (event.key === "ArrowDown") next = (index + 1) % sections.length
    else if (event.key === "ArrowUp") next = (index - 1 + sections.length) % sections.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = sections.length - 1
    else return

    event.preventDefault()
    headers[sections[next].id]?.focus()
  }

  return (
    <div className="demo-accordion">
      {sections.map(section => (
        <div className="demo-accordion__section">
          <h3 className="demo-accordion__heading">
            <button
              type="button"
              className="demo-accordion__header"
              id={`header-${section.id}`}
              aria-expanded={open.to(value => value === section.id ? "true" : "false")}
              aria-controls={`panel-${section.id}`}
              ref={element => { headers[section.id] = element }}
              on={{ click: () => toggle(section.id), keydown: move }}
            >
              <span>{section.title}</span>
              <span className="demo-accordion__indicator" aria-hidden="true">
                {open.to(value => value === section.id ? "-" : "+")}
              </span>
            </button>
          </h3>

          {open.to(value => value === section.id ? (
            <div
              className="demo-accordion__panel"
              role="region"
              id={`panel-${section.id}`}
              aria-labelledby={`header-${section.id}`}
            >
              <p>{section.body}</p>
              {section.id === "details" ? <PanelCounter /> : null}
            </div>
          ) : null)}
        </div>
      ))}
    </div>
  )
}
