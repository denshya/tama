import { State, StateArray } from "@denshya/reactive"

class Person {
  constructor(
    readonly id: number,
    readonly firstName: string,
    readonly lastName: string,
  ) { }
}

let nextId = 4

export const CrudDemo = () => {
  const people = new StateArray<Person>([
    new Person(1, "Ada", "Lovelace"),
    new Person(2, "Grace", "Hopper"),
    new Person(3, "Alan", "Turing"),
  ])
  const filter = new State("")
  const selectedId = new State<number | null>(null)
  const firstName = new State("")
  const lastName = new State("")

  const namesFilled = State.combine([firstName, lastName], (first, last) =>
    first.trim() !== "" && last.trim() !== ""
  )
  const canUpdate = State.combine([selectedId, namesFilled], (id, filled) => id != null && filled)

  const filtered = State.combine([people, filter], (list, query) => ({ list, query }))
    .to(({ list, query }) => {
      const needle = query.trim().toLowerCase()
      if (needle === "") return [...list]

      return list.filter(person =>
        person.firstName.toLowerCase().includes(needle)
        || person.lastName.toLowerCase().includes(needle)
      )
    })

  const select = (person: Person) => {
    selectedId.set(person.id)
    firstName.set(person.firstName)
    lastName.set(person.lastName)
  }

  const clear = () => {
    selectedId.set(null)
    firstName.set("")
    lastName.set("")
  }

  const create = (event: Event) => {
    event.preventDefault()
    if (namesFilled.get() === false) return

    people.push(new Person(nextId++, firstName.get().trim(), lastName.get().trim()))
    clear()
  }

  const update = () => {
    const id = selectedId.get()
    if (id == null || namesFilled.get() === false) return

    people.set(people.get().map(person => person.id === id
      ? new Person(person.id, firstName.get().trim(), lastName.get().trim())
      : person
    ))
  }

  const remove = () => {
    const id = selectedId.get()
    if (id == null) return

    people.set(people.get().filter(person => person.id !== id))
    clear()
  }

  const rows = filtered.to(list => list.map(person => (
    <li>
      <button
        type="button"
        className={selectedId.to(id => id === person.id ? "demo-7guis-crud__person demo-7guis-crud__person--selected" : "demo-7guis-crud__person")}
        on={{ click: () => select(person) }}
      >
        {person.firstName} {person.lastName}
      </button>
    </li>
  )))

  return (
    <div className="demo-7guis-crud">
      <label className="demo-field">
        <span>Filter by first or last name</span>
        <input value={filter} placeholder="Try “ho”" ariaLabel="Filter people" />
      </label>

      <div className="demo-7guis-crud__body">
        <div className="demo-7guis-crud__list">
          <ul className="demo-7guis-crud__people">{rows}</ul>
          {filtered.to(list => list.length === 0
            ? <p className="demo-7guis-crud__empty">No people match the filter.</p>
            : null
          )}
        </div>

        <form className="demo-7guis-crud__form" on={{ submit: create }}>
          <h3 className="demo-7guis-crud__heading">
            {selectedId.to(id => id == null ? "New person" : "Edit person")}
          </h3>

          <label className="demo-field">
            <span>First name</span>
            <input value={firstName} ariaLabel="First name" />
          </label>

          <label className="demo-field">
            <span>Last name</span>
            <input value={lastName} ariaLabel="Last name" />
          </label>

          <div className="demo-7guis-crud__actions">
            <button type="submit" disabled={namesFilled.to(value => value === false)}>Create</button>
            <button type="button" disabled={canUpdate.to(value => value === false)} on={{ click: update }}>Update</button>
            <button type="button" disabled={selectedId.to(id => id == null)} on={{ click: remove }}>Delete</button>
          </div>
        </form>
      </div>
    </div>
  )
}
