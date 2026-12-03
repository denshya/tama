import { State } from "@denshya/reactive"

type Trip = "one-way" | "return"

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DATE_FIELD = "demo-7guis-flight-booker__date"

function isDate(value: string) {
  if (DATE_PATTERN.test(value) === false) return false

  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-")
  return `${day}.${month}.${year}`
}

export const FlightBookerDemo = () => {
  const trip = new State<Trip>("one-way")
  const departure = new State("2026-12-10")
  const returnDate = new State("2026-12-17")
  const message = new State("")

  const departureClass = departure.to(value => isDate(value) ? DATE_FIELD : `${DATE_FIELD} demo-7guis-flight-booker__date--invalid`)
  const returnClass = State.combine([trip, returnDate], (kind, value) =>
    kind === "return" && isDate(value) === false ? `${DATE_FIELD} demo-7guis-flight-booker__date--invalid` : DATE_FIELD
  )

  const canBook = State.combine([trip, departure, returnDate], (kind, start, end) => {
    if (isDate(start) === false) return false
    if (kind === "one-way") return true

    return isDate(end) && end >= start
  })

  const orderError = State.combine([trip, departure, returnDate], (kind, start, end) => {
    if (kind === "one-way" || isDate(start) === false || isDate(end) === false) return ""
    return end < start ? "The return date cannot be before the departure date." : ""
  })

  const clearMessage = () => message.set("")

  const book = (event: Event) => {
    event.preventDefault()
    if (canBook.get() === false) return

    const start = formatDate(departure.get())
    if (trip.get() === "one-way") {
      message.set(`You booked a one-way flight on ${start}.`)
      return
    }

    message.set(`You booked a return flight from ${start} to ${formatDate(returnDate.get())}.`)
  }

  return (
    <form className="demo-7guis-flight-booker" on={{ submit: book }}>
      <label className="demo-field">
        <span>Flight type</span>
        <select value={trip} on={{ change: clearMessage }} ariaLabel="Flight type">
          <option value="one-way">One-way flight</option>
          <option value="return">Return flight</option>
        </select>
      </label>

      <div className="demo-7guis-flight-booker__dates">
        <label className="demo-field">
          <span>Departure</span>
          <input
            type="date"
            value={departure}
            className={departureClass}
            on={{ input: clearMessage }}
            ariaLabel="Departure date"
          />
        </label>

        <label className="demo-field">
          <span>Return</span>
          <input
            type="date"
            value={returnDate}
            className={returnClass}
            disabled={trip.to(kind => kind === "one-way")}
            on={{ input: clearMessage }}
            ariaLabel="Return date"
          />
        </label>
      </div>

      <p className="demo-7guis-flight-booker__error" role="alert">{orderError}</p>

      <button type="submit" disabled={canBook.to(value => value === false)}>Book</button>

      <p className="demo-7guis-flight-booker__message" role="status">{message}</p>
    </form>
  )
}
