import { State, StateOrPlain } from "@denshya/reactive"

import ProtonJSX from "@/jsx/ProtonJSX"

import { ProtonComponent } from "./ProtonComponent"

/**
 *
 *
 * @example Dynamic(CharacterForm, { character })
 */
export function ProtonDynamic<Props>(componentFactory: (props: Props) => unknown, props: { [K in keyof Props]: StateOrPlain<Props[K]> }): unknown {
  const results = new Map<unknown[], unknown>()
  const resultsAge = new Map<unknown[], number>()

  function getCachedFactory(component: ProtonComponent, props: any) {
    // Keyed by name and value: sorting the values alone let {a:1,b:2} hit {a:2,b:1}.
    const propsValues = Object.keys(props).sort().flatMap(key => [key, props[key]])

    const cachedResultKey = results.keys().find(oldPropsValues => arrayEquals(propsValues, oldPropsValues))
    if (cachedResultKey != null) {
      const keyAge = resultsAge.get(cachedResultKey) ?? 0
      if (keyAge >= Date.now()) return results.get(cachedResultKey)

      // Expired — drop it and render afresh.
      results.delete(cachedResultKey)
      resultsAge.delete(cachedResultKey)
    }

    const newResult = component.inflator.inflate(componentFactory(props))

    results.set(propsValues, newResult)
    resultsAge.set(propsValues, Date.now() + SECONDS_100)

    return newResult
  }

  function DynamicComponent(this: ProtonComponent) {
    const propsState = State.collect(props)
    propsState.subscribe(props => this.view.set(getCachedFactory(this, props)))
    return getCachedFactory(this, propsState.get())
  }

  DynamicComponent.for = componentFactory.name
  return ProtonJSX.Element(DynamicComponent, null)
}


const SECONDS_100 = 1_000_000

function arrayEquals(a: unknown[], b: unknown[]) {
  return a.length === b.length && a.every((aItem, i) => aItem === b[i])
}
