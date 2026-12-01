// OffsetMap's pattern applied to a set (optimization/docs/zero-gc.md §1, §3).
//
// Spec deviations vs native Set (intentional):
//   - add/clear/size only; read the items with `at(index)` over [0, size).
//   - The first item lives in a field, so a set of one item has no backing array.
//   - Later items MUST be extensible objects: a hidden symbol slot is written onto the item.
//   - An item held by two sets at once may be stored twice — consumers must be idempotent.
//   - `clear()` keeps the backing array (no right-trim), only releasing the references.
const SLOT = Symbol("OffsetSet.slot")

interface Slot { [SLOT]?: number }

/** @internal */
export class OffsetSet<T extends object> {
  private first: T | null = null
  private rest: T[] | null = null
  size = 0

  add(item: T): void {
    if (this.size === 0) {
      this.first = item
      this.size = 1
      return
    }
    if (this.first === item) return

    const rest = this.rest ??= []
    const count = this.size - 1
    const slot = (item as Slot)[SLOT]
    if (slot !== undefined && slot < count && rest[slot] === item) return

    ;(item as Slot)[SLOT] = count
    rest[count] = item
    this.size++
  }

  at(index: number): T {
    return index === 0 ? this.first! : this.rest![index - 1]
  }

  clear(): void {
    const rest = this.rest
    if (rest !== null) for (let index = 0; index < this.size - 1; index++) rest[index] = undefined as never
    this.first = null
    this.size = 0
  }
}
