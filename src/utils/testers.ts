import Accessor from "@/Accessor"
import { Subscriptable } from "@/Observable"

/**
 * https://stackoverflow.com/questions/38304401/javascript-check-if-dictionary/71975382#71975382
 */
export function isRecord(object: unknown): object is Record<keyof never, unknown> {
  return object != null && object.constructor === Object
}

export function isObservableGetter<T>(value: unknown): value is Partial<Accessor<T> & Subscriptable<T>> {
  // @ts-expect-error ok to check this way.
  if (value != null && value.subscribe instanceof Function) {
    return true
  }

  return false
}

export function isIterable<T>(value: unknown): value is Iterable<T> {
  // @ts-expect-error ok to check this way.
  return value instanceof Object && value[Symbol.iterator]
}

/**
 * A JSX element is an object with both `type` and `props` (`props` may be `null`). A `type` field alone is not enough:
 * records like `{ type: "user" }`, `File`, `Blob` or `Event` carry one too. Hand-built `{ type, props }` objects still count.
 */
export function isJSX(value: unknown): value is JSX.Element {
  return value != null && typeof value === "object" && (value as { type?: unknown }).type != null && "props" in value && Array.isArray(value) === false
}

export function isPrimitive(value: unknown): boolean {
  switch (typeof value) {
    case "function": return false
    case "object": return value == null

    default: return true
  }
}



export function isPromiseLike(value: unknown): boolean {
  return value != null && typeof value.then === "function"
}
export function isAsyncIterable(value: unknown): boolean {
  return value != null && typeof value[Symbol.asyncIterator] === "function"
}
