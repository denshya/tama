import { Notifier } from "@denshya/reactive"

import { AccessorSet } from "@/Accessor"
import { InflatorAdapter } from "@/Inflator/InflatorAdapter"

import { Subscription } from "../Observable"

/**
 * It can be used both for Component View swapping and as a part of any JSX element.
 * In case of being part of JSX, you should connect `ProtonSwitchWebInflator`.
 *
 * @example
 * function SwitchComponent(this: Tama.Component) {
    const switcher = new ProtonSwitch({
      banned: <span>Banned</span>,
      pending: <span>Pending</span>,
      default: <span>Loading...</span>
    })

    switcher.set("banned") // View will change to <span>Banned</span>.
    switcher.set("pending") // View will change to <span>Pending</span>.
    switcher.set("default") // View will change to <span>Loading...</span>.

    switcher.sets(this.view)
    return switcher.current.value
  }
 * @example
  async function UserProfile() {
    const userStatusSwitch = new Tama.Switch({
      banned: <Status color="red">Banned</Status>,
      pending: <Status color="yellow">Pending</Status>,
      default: <Status color="green">Active</Status>
    })

    const user = await requestCurrentUser()
    user.status.sets(userStatusSwitch)

    return (
      <div>
        ...
        <div>Status: {userStatusSwitch}</div>
        ...
      </div>
    )
  }
 *
 */
export class ProtonSwitch<T extends Record<keyof never | "default", unknown> = any> {
  private readonly notifier = new Notifier

  readonly current: { key: keyof T, value: T[keyof T] }
  constructor(readonly cases: T | Record<"default", unknown>) {
    this.current = { key: "default", value: cases["default"] as never }
  }

  set(key: keyof T): void {
    this.current.key = key
    this.current.value = this.cases[key as never]

    this.notifier.dispatch()
  }

  sets<U>(other: AccessorSet<T[keyof T] | U>): Subscription
  sets(callback: (value: T[keyof T]) => void): Subscription
  sets<U>(arg: AccessorSet<T[keyof T] | U> | ((value: T[keyof T]) => void)): Subscription {
    return this.notifier.subscribe(() => {
      if (arg instanceof Function) {
        arg(this.current.value)
      } else {
        arg.set(this.current.value)
      }
    })
  }

  subscribe(next: () => void): Subscription { return this.notifier.subscribe(next) }
}

export class ProtonSwitchWebInflator extends InflatorAdapter {
  inflate(switcher: unknown): unknown {
    if (switcher instanceof ProtonSwitch === false) return

    // A case that renders nothing is held by a comment, so the switch keeps its position.
    const inflateCase = (value: unknown): Node => (this.inflator.inflate(value) as Node | null) ?? document.createComment("ProtonSwitch")

    const inflatedCache = new Map<keyof never, Node>()
    let shown = inflateCase(switcher.current.value)
    inflatedCache.set(switcher.current.key, shown)

    switcher.subscribe(() => {
      let next = inflatedCache.get(switcher.current.key)
      if (next === undefined) {
        next = inflateCase(switcher.current.value)
        inflatedCache.set(switcher.current.key, next)
      }
      if (next === shown) return

      ;(shown as ChildNode).replaceWith(next)
      shown = next
    })

    return shown
  }
}
