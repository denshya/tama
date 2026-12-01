import Guarded from "./Guarded"
import { MountGuard } from "./MountGuard"
import Observable from "./Observable"

namespace Mount {
  const nullable = (value: unknown) => !value
  const nonNullable = (value: unknown) => value
  /** Wraps an observable in a guard; the observable itself is left untouched. Other values pass through. */
  const patch = (value: any, valid: any) => MountGuard.over(value, valid) ?? value

  export const If = <T>(value: Observable<T>, predicate?: <U extends T>(value: T) => value is U): Guarded<NonNullable<T>, T> & Observable<NonNullable<T>> => patch(value, predicate ?? nonNullable)
  export const Unless = <T>(value: Observable<T>): Guarded<T | null | undefined, T | null | undefined> & Observable<T | null | undefined> => patch(value, nullable)
}

export default Mount
