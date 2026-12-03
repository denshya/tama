import { State } from "@denshya/reactive"

const tabs = [
  { id: "overview", label: "Overview", title: "Overview", body: "Tabs keep one active value, not three selected flags." },
  { id: "usage", label: "Usage", title: "Usage", body: "This panel is mounted only while its tab is active." },
  { id: "notes", label: "Notes", title: "Notes", body: "ArrowLeft, ArrowRight, Home and End move the selection." },
] as const

type TabId = (typeof tabs)[number]["id"]

const PanelCounter = () => {
  const count = new State(0)

  return (
    <div className="demo-tabs__counter">
      <span>Panel counter: {count}</span>
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>Add one</button>
    </div>
  )
}

export const TabsDemo = () => {
  const active = new State<TabId>("overview")
  const buttons: Partial<Record<TabId, HTMLButtonElement | null>> = {}

  const select = (id: TabId) => {
    if (active.get() !== id) active.set(id)
  }

  const move = (event: KeyboardEvent) => {
    const index = tabs.findIndex(tab => tab.id === active.get())
    let next = index

    if (event.key === "ArrowRight") next = (index + 1) % tabs.length
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = tabs.length - 1
    else return

    event.preventDefault()
    const id = tabs[next].id
    select(id)
    buttons[id]?.focus()
  }

  return (
    <div className="demo-tabs">
      <div className="demo-tabs__list" role="tablist" aria-label="Demo tabs" on={{ keydown: move }}>
        {tabs.map(tab => (
          <button
            type="button"
            className="demo-tabs__tab"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active.to(value => value === tab.id ? "true" : "false")}
            aria-controls={`panel-${tab.id}`}
            tabIndex={active.to(value => value === tab.id ? 0 : -1)}
            ref={element => { buttons[tab.id] = element }}
            on={{ click: () => select(tab.id) }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="demo-tabs__panels">
        {active.to(value => {
          const tab = tabs.find(item => item.id === value)
          if (tab == null) return null

          return (
            <section
              className="demo-tabs__panel"
              role="tabpanel"
              id={`panel-${tab.id}`}
              aria-labelledby={`tab-${tab.id}`}
            >
              <h3 className="demo-tabs__heading">{tab.title}</h3>
              <p>{tab.body}</p>
              {tab.id === "usage" ? <PanelCounter /> : null}
            </section>
          )
        })}
      </div>
    </div>
  )
}
