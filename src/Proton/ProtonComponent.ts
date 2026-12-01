import { Messager } from "@denshya/reactive"

import { AsyncGeneratorPrototype } from "@/BuiltinObjects"
import { Disposal } from "@/Disposal"
import Inflator from "@/Inflator/Inflator"
import TreeContextAPI from "@/TreeContextAPI"

import ViewAPI from "../ProtonViewAPI"

/** @internal */
export interface ComponentHost {
  viewCreated(component: ProtonComponent): void
  disposalCreated(component: ProtonComponent, disposal: Disposal): void
}

export class ProtonComponent {
  readonly #origin: Inflator
  readonly #parent: ProtonComponent | undefined
  #inflator: Inflator | null = null
  #view: ViewAPI | null = null
  #tree: TreeAPI | null = null
  #disposal: Disposal | null = null
  #initial: unknown = null

  /** @internal */
  host: ComponentHost | null = null
  /** @internal */
  sink: unknown = null
  /** @internal */
  parentNode: unknown = null
  /** @internal */
  node: unknown = null
  /** @internal */
  mounted: unknown = null
  /** @internal */
  mountState = true
  /** @internal The node(s) of the current view — shown again when `mounted` turns valid. */
  shown: unknown = null
  /** @internal A view swap is waiting for the inflator's `viewScheduler`. */
  scheduled = false
  /** @internal */
  anchored: ProtonComponent | null = null

  constructor(inflator: Inflator, parent?: ProtonComponent) {
    this.#origin = inflator
    this.#parent = parent
  }

  /** @internal The inflator that created this component — its flags apply to the component. */
  get origin(): Inflator { return this.#origin }

  get inflator(): Inflator {
    return this.#inflator ??= Inflator.cloneWith(this.#origin, this)
  }

  get view(): ViewAPI {
    let view = this.#view
    if (view === null) {
      view = this.#view = new ViewAPI(this.#initial)
      this.#initial = null
      this.host?.viewCreated(this)
    }
    return view
  }

  get tree(): TreeAPI {
    return this.#tree ??= new TreeAPI(this.#parent?.tree)
  }

  get disposal(): Disposal {
    let disposal = this.#disposal
    if (disposal === null) {
      disposal = this.#disposal = new Disposal
      this.host?.disposalCreated(this, disposal)
    }
    return disposal
  }

  /** @internal */
  get hasView(): boolean { return this.#view !== null }
  /** @internal */
  get existingDisposal(): Disposal | null { return this.#disposal }
  /** @internal */
  get current(): unknown { return this.#view !== null ? this.#view.current : this.#initial }

  /** @internal */
  init(result: unknown): void {
    if (this.#view === null) {
      if (result == null) return
      if (typeof result !== "function" && result instanceof Promise === false && result.constructor !== AsyncGeneratorPrototype) {
        this.#initial = result
        return
      }
    }
    // An async view (promise, async generator) rejects outside any try/catch — report it like a sync throw.
    this.view.initWith(result)?.catch(thrown => {
      this.tree.caught(thrown)
      console.error(thrown)
    })
  }

  /** @internal */
  inflate(subject: unknown): unknown {
    const own = this.#inflator
    if (own !== null) return own.inflate(subject)

    const origin = this.#origin
    const outer = origin.component
    origin.component = this
    try {
      return origin.inflate(subject)
    } finally {
      origin.component = outer
    }
  }
}



class TreeAPI {
  #context: TreeContextAPI | null = null
  #thrown: Messager<unknown> | null = null

  constructor(private readonly parent: TreeAPI | undefined) { }

  /** Created on first use, linked to the parent's context. */
  get context(): TreeContextAPI {
    return this.#context ??= new TreeContextAPI(this.parent?.context)
  }

  /** @internal Notifies this component's handlers first, then bubbles up to the parents. */
  caught(thrown: unknown): void {
    this.#thrown?.dispatch(thrown)
    this.parent?.caught(thrown)
  }
  catch(callback: (thrown: unknown) => void): void { void (this.#thrown ??= new Messager<unknown>).subscribe(callback) }
}
