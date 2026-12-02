import { State } from "@denshya/reactive"

const round = (value: number) => Math.round(value * 100) / 100
const toFahrenheit = (celsius: number) => celsius * 9 / 5 + 32
const toCelsius = (fahrenheit: number) => (fahrenheit - 32) * 5 / 9
const tempFormat = (value: string) => value.trim() || "?"

export function TemperatureDemo() {
  const celsius = new State("0")
  const fahrenheit = new State("32")
  const error = new State("")

  const summary = State.f`${celsius.to(tempFormat)} °C = ${fahrenheit.to(tempFormat)} °F`

  const updateFromCelsius = (event: Event) => {
    const text = (event.target as HTMLInputElement).value
    // The value binding already wrote celsius; convert into fahrenheit.
    if (text.trim() === "") {
      fahrenheit.set("")
      error.set("")
      return
    }

    const value = Number(text)
    if (!Number.isFinite(value)) {
      error.set("Celsius must be a number")
      return
    }

    error.set("")
    fahrenheit.set(toFahrenheit(value).toFixed(2))
  }

  const updateFromFahrenheit = (event: Event) => {
    const text = (event.target as HTMLInputElement).value
    // The value binding already wrote fahrenheit; convert into celsius.
    if (text.trim() === "") {
      celsius.set("")
      error.set("")
      return
    }

    const value = Number(text)
    if (!Number.isFinite(value)) {
      error.set("Fahrenheit must be a number")
      return
    }

    error.set("")
    celsius.set(toCelsius(value).toFixed(2))
  }

  return (
    <div className="demo-temperature">
      <label className="demo-field">
        <span>Celsius</span>
        <input value={celsius} inputMode="decimal" ariaLabel="Celsius" on={{ input: updateFromCelsius }} />
      </label>

      <label className="demo-field">
        <span>Fahrenheit</span>
        <input value={fahrenheit} inputMode="decimal" ariaLabel="Fahrenheit" on={{ input: updateFromFahrenheit }} />
      </label>

      <p className="demo-temperature__summary">{summary}</p>
      <p className="demo-temperature__error" role="alert">{error}</p>
    </div>
  )
}
