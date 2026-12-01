import { isObservableGetter } from "./testers"

/** Native accessor descriptors, per prototype and property. */
const nativeDescriptors = new WeakMap<object, Map<keyof never, PropertyDescriptor>>()

function getNativeDescriptor(instance: Node, property: keyof never): PropertyDescriptor {
  if (instance instanceof Node === false) {
    throw new TypeError("This type of instance is not supported: " + instance, { cause: { instance } })
  }

  const prototype = Object.getPrototypeOf(instance) as object
  let descriptors = nativeDescriptors.get(prototype)
  if (descriptors === undefined) nativeDescriptors.set(prototype, descriptors = new Map)

  let descriptor = descriptors.get(property)
  if (descriptor === undefined) {
    // Walk the chain: the accessor may live on a parent prototype (custom element subclasses, `Element` props).
    for (let owner: object | null = prototype; owner !== null && descriptor === undefined; owner = Object.getPrototypeOf(owner)) {
      descriptor = Object.getOwnPropertyDescriptor(owner, property)
    }
    if (descriptor == null) {
      throw new TypeError("This instance does not provide a property descriptor for: " + String(property), { cause: { property } })
    }
    descriptors.set(property, descriptor)
  }

  return descriptor
}


/** @internal */
namespace WebNodeBinding {
  /**
   * Binds `node[key]` and an observable both ways: the observable writes the property, and user input
   * (`changeEventKey`) or assignment to the property writes the observable back.
   * @returns one teardown for the subscription, the listener and the property override — or `undefined` for non-observables.
   */
  export function dualSignalBind<T extends Node>(node: T, key: string, value: unknown, changeEventKey: string, track?: (subscription: { unsubscribe(): void }) => void): { unsubscribe(): void } | undefined {
    const accessor = value
    if (!isObservableGetter(accessor)) return undefined

    const descriptor = getNativeDescriptor(node, key)
    // Skipping equal values keeps the caret in place when the state echoes back what was typed.
    const write = (next: unknown) => {
      if (descriptor.get?.call(node) !== next) descriptor.set!.call(node, next)
    }

    if (accessor.get) write(accessor.get())

    let onChange: ((event: Event) => void) | null = null
    if (accessor.set) {
      Object.defineProperty(node, key, {
        configurable: true,
        get: () => descriptor.get!.call(node),
        set: value => {
          descriptor.set!.call(node, value)
          accessor.set!(value)
        }
      })

      onChange = event => accessor.set!((event.currentTarget as T)[key as keyof T])
      node.addEventListener(changeEventKey, onChange)
    }
    const subscription = accessor.subscribe?.(value => write(accessor.get?.() ?? value))

    const teardown = {
      unsubscribe(): void {
        subscription?.unsubscribe()
        if (onChange !== null) {
          node.removeEventListener(changeEventKey, onChange)
          delete (node as Record<string, unknown>)[key] // Back to the prototype's accessor.
          onChange = null
        }
      }
    }
    track?.(teardown)
    return teardown
  }
}

export default WebNodeBinding

