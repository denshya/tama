import { onDemandRef, truthyNonNull } from "./Inflator/web/helpers"


/** @internal */
export class MountGuard {
  private readonly properties: object[] = []
  private validCount = 0
  /** @internal */
  public immediate = false
  public readonly placeholder: { current: Comment } = onDemandRef(() => document.createComment(this.constructor.name))

  constructor(private readonly element: ChildNode) { }

  private toggleMount(condition: unknown) {
    const placeholder = this.placeholder.current

    const source = condition ? placeholder : this.element
    const target = condition ? this.element : placeholder

    // `parentNode`: the element may sit directly in a fragment or a group, which are not elements.
    if (source?.parentNode == null) return
    source.replaceWith(target)
  }

  for(property: { valid: Function, subscribe: Function, get?: Function }): void {
    if (this.properties.includes(property)) return
    this.properties.push(property)

    let valid = property.valid(property.get?.() ?? property.valueOf()) ? true : false
    if (valid) this.validCount++

    property.subscribe((value: any) => {
      const next = property.valid?.(value) ? true : false
      if (next !== valid) {
        valid = next
        this.validCount += next ? 1 : -1
      }

      this.toggleMount(this.validCount >= this.properties.length)
    })
  }

  /**
   * A guard that reads `source` with `valid` — a wrapper, so the user's observable is never written to
   * and several guards over one observable stay independent. `null` for values that can't be observed.
   */
  static over(source: unknown, valid: (value: any) => unknown): { valid: (value: any) => unknown, get(): unknown, subscribe: Function, valueOf(): unknown } | null {
    if (source == null || typeof (source as { subscribe?: unknown }).subscribe !== "function") return null
    const observable = source as { get?(): unknown, valueOf(): unknown, subscribe: (next: (value: unknown) => void) => unknown }
    const get = () => observable.get?.() ?? observable.valueOf()
    return { valid, get, valueOf: get, subscribe: (next: (value: unknown) => void) => observable.subscribe(next) }
  }

  /** A `mounted` prop as a guard: a guard as is, a plain observable checked for a truthy, non-null value. */
  static ofMounted(value: unknown): { valid: Function, subscribe: Function, get?: Function } | null {
    if (value == null) return null
    if (MountGuard.is(value as never)) return value as never
    return MountGuard.over(value, truthyNonNull)
  }

  static is(property: { valid?: Function, subscribe?: Function, get?: Function }): boolean {
    if (property == null) return false
    if (typeof property !== "object") return false

    // if (key === "mounted" && property.valid == null) property.valid = truthyNonNull

    if (typeof property.valid !== "function") return false
    if (property.subscribe == null) return false

    return true
  }

  /** Whether the guard currently hides its element. `valid` may return any falsy value, not only `false`. */
  static truthy(property: { valid: Function, subscribe?: Function, get?: Function }): boolean {
    return !property.valid(property.get?.() ?? property.valueOf())
  }
}
