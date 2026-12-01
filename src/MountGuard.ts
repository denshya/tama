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

    if (source?.parentElement == null) return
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

  static is(property: { valid?: Function, subscribe?: Function, get?: Function }): boolean {
    if (property == null) return false
    if (typeof property !== "object") return false

    // if (key === "mounted" && property.valid == null) property.valid = truthyNonNull

    if (typeof property.valid !== "function") return false
    if (property.subscribe == null) return false

    return true
  }

  static truthy(property: { valid: Function, subscribe?: Function, get?: Function }): boolean {
    if (property.valid(property.get?.() ?? property.valueOf()) === false) {
      return true
    }

    return false
  }
}
