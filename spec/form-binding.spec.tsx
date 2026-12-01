import { describe, expect, it } from "bun:test"
import { State } from "@denshya/reactive"

import WebInflator from "../src/Inflator/web/WebInflator"
import WebNodeBinding from "../src/utils/WebNodeBinding"

const inflate = <T,>(jsx: T) => new WebInflator().inflate(jsx) as any

describe("Two-way form control binding", () => {
  it("input value follows the state and writes user input back", () => {
    const value = new State("a")
    const input = inflate(<input value={value} />) as HTMLInputElement
    expect(input.value).toBe("a")

    value.set("b")
    expect(input.value).toBe("b")

    input.value = "typed"
    input.dispatchEvent(new Event("input"))
    expect(value.get()).toBe("typed")
  })

  it("programmatic assignment to the element writes back to the state", () => {
    const value = new State("a")
    const input = inflate(<input value={value} />) as HTMLInputElement
    input.value = "assigned"
    expect(value.get()).toBe("assigned")
    expect(input.value).toBe("assigned")
  })

  it("textarea binds value both ways", () => {
    const value = new State("x")
    const textarea = inflate(<textarea value={value} />) as HTMLTextAreaElement
    expect(textarea.value).toBe("x")
    value.set("y")
    expect(textarea.value).toBe("y")
    textarea.value = "z"
    textarea.dispatchEvent(new Event("input"))
    expect(value.get()).toBe("z")
  })

  it("select binds value both ways through `change`", () => {
    const value = new State("2")
    const select = inflate(
      <select value={value}>
        <option value="1">1</option>
        <option value="2">2</option>
      </select>
    ) as HTMLSelectElement
    // Options are children: the value applies only if they exist when it is set.
    expect(select.value).toBe("2")

    select.value = "1"
    select.dispatchEvent(new Event("change"))
    expect(value.get()).toBe("1")
  })

  it("valueAsNumber binds after an unrelated `value` binding on another input", () => {
    inflate(<input value={new State("warm the descriptor cache")} />)

    const number = new State(42)
    const input = inflate(<input type="number" valueAsNumber={number} />) as HTMLInputElement
    expect(input.valueAsNumber).toBe(42)
    number.set(7)
    expect(input.valueAsNumber).toBe(7)
  })

  it("valueAsDate binds after an unrelated `value` binding on another input", () => {
    inflate(<input value={new State("warm the descriptor cache")} />)

    const date = new Date("2020-01-02T00:00:00.000Z")
    const input = inflate(<input type="date" valueAsDate={new State(date)} />) as HTMLInputElement
    expect(input.value).toBe("2020-01-02")
  })

  it("a read-only accessor binds one way and does not throw on input", () => {
    const source = new State("ro")
    const readonly = { get: () => source.get(), subscribe: (next: (value: string) => void) => source.subscribe(next) }
    const input = inflate(<input value={readonly} />) as HTMLInputElement
    expect(input.value).toBe("ro")
    source.set("ro2")
    expect(input.value).toBe("ro2")
    expect(() => input.dispatchEvent(new Event("input"))).not.toThrow()
  })

  it("static values are plain properties", () => {
    const input = inflate(<input value="static" />) as HTMLInputElement
    expect(input.value).toBe("static")
  })
})

describe("WebNodeBinding.dualSignalBind", () => {
  it("ignores non-observable values", () => {
    const input = document.createElement("input")
    expect(WebNodeBinding.dualSignalBind(input, "value", "plain", "input")).toBeUndefined()
  })

  it("rejects non-Node targets", () => {
    expect(() => WebNodeBinding.dualSignalBind({} as Node, "value", new State(""), "input")).toThrow(TypeError)
  })

  it("resolves the descriptor per property, not only per element type", () => {
    const first = document.createElement("input")
    WebNodeBinding.dualSignalBind(first, "value", new State("v"), "input")

    const checkbox = document.createElement("input")
    checkbox.type = "checkbox"
    WebNodeBinding.dualSignalBind(checkbox, "checked", new State(true), "change")
    expect(checkbox.checked).toBe(true)
    expect(checkbox.value).not.toBe("true")
  })

  it("hands the subscription to `track`", () => {
    const input = document.createElement("input")
    const tracked: unknown[] = []
    const subscription = WebNodeBinding.dualSignalBind(input, "value", new State("v"), "input", sub => tracked.push(sub))
    expect(tracked).toEqual([subscription])
  })
})
