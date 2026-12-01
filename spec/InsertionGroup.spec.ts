import { describe, it, expect } from "bun:test"

import { InsertionGroup } from "@/InsertionGroup"



describe("InsertionGroup", () => {
  it("is registered in customElements by define(), idempotently", () => {
    InsertionGroup.define()
    InsertionGroup.define()
    expect(customElements.getName(InsertionGroup)).toBe(InsertionGroup.TAG)
  })
})
