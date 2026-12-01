import { AccessorGet } from "@/Accessor"
import Observable from "@/Observable"
import { ProtonComponent } from "@/Proton/ProtonComponent"
import { isAsyncIterable, isIterable, isObservableGetter } from "@/utils/testers"

import InflatorAdaptersMap from "./InflatorAdaptersMap"



abstract class Inflator {
  private ownAdapters: InflatorAdaptersMap | null = null
  private inheritedAdapters: InflatorAdaptersMap | null = null

  /** Inherited from the parent inflator until first accessed, then owned (copy-on-write). */
  get adapters(): InflatorAdaptersMap {
    return this.ownAdapters ??= new InflatorAdaptersMap(this, this.inheritedAdapters ?? undefined)
  }
  set adapters(adapters: InflatorAdaptersMap) { this.ownAdapters = adapters }

  public inflate(subject: unknown): unknown {
    const adapters = this.ownAdapters ?? this.inheritedAdapters
    if (adapters !== null && adapters.size !== 0) {
      for (const adapter of adapters.values()) {
        // @ts-expect-error ok.
        adapter.inflator = this
        const result = adapter.inflate(subject)
        if (result) return result
      }
    }

    if (subject == null) return subject

    if (isIterable(subject)) return this.inflateIterable(subject)
    if (isAsyncIterable(subject)) return this.inflateAsyncIterable(subject)
    if (isObservableGetter(subject)) return this.inflateObservable(subject)

    return this.inflatePrimitive(subject)
  }

  protected abstract inflatePrimitive(primitive: unknown): unknown
  protected abstract inflateFragment(): unknown

  protected abstract inflateIterable<T>(iterable: Iterable<T>): unknown
  protected abstract inflateAsyncIterable<T>(asyncIterable: AsyncIterable<T>): unknown
  protected abstract inflateObservable<T>(observable: Observable<T> & AccessorGet<T>): unknown

  protected abstract clone(): Inflator

  /** @internal */
  declare component?: ProtonComponent

  /** @internal */
  static cloneWith(inflator: Inflator, component: ProtonComponent): Inflator {
    const clone = inflator.clone()

    clone.component = component
    clone.inheritedAdapters = inflator.ownAdapters ?? inflator.inheritedAdapters

    return clone
  }
}

export default Inflator
