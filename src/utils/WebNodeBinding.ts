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
  export function dualSignalBind<T extends Node>(node: T, key: string, value: unknown, changeEventKey: string, track?: (subscription: { unsubscribe(): void }) => void): { unsubscribe(): void } | undefined {
    const accessor = value
    if (!isObservableGetter(accessor)) return undefined

    const descriptor = getNativeDescriptor(node, key)

    if (accessor.get) descriptor.set!.call(node, accessor.get())
    if (accessor.set) {
      Object.defineProperty(node, key, {
        configurable: true,
        get: () => descriptor.get!.call(node),
        set: value => {
          descriptor.set!.call(node, value)
          accessor.set!(value)
        }
      })

      node.addEventListener(changeEventKey, event => accessor.set!((event.currentTarget as T)[key]))
    }
    const subscription = accessor.subscribe?.(value => descriptor.set!.call(node, accessor.get?.() ?? value))
    if (subscription != null) track?.(subscription)
    return subscription ?? undefined
  }
}

export default WebNodeBinding

