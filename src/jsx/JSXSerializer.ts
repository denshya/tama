import { AsyncFunction, AsyncGeneratorFunction } from "@/BuiltinObjects"
import { NAMESPACE_SVG } from "@/Inflator/web/consts"
import { truthyNonNull } from "@/Inflator/web/helpers"
import type WebInflator from "@/Inflator/web/WebInflator"
import { MountGuard } from "@/MountGuard"
import { ProtonComponent } from "@/Proton/ProtonComponent"
import { kebabCase } from "@/utils/string"
import { isIterable, isJSX, isObservableGetter, isPromiseLike, isRecord } from "@/utils/testers"

import { attributeNameForProperty, normalizeAttributeName } from "./attributes"


interface WebInflatorBased {
  inflator?: WebInflator
}


class WebJSXSerializer {
  protected inflator?: WebInflator
  /** The component whose view is being serialized — the parent of components met inside it. @internal */
  protected component?: ProtonComponent
  /** Set while serializing the children of `<script>`/`<style>`, whose text is not HTML-escaped. @internal */
  protected rawText = false

  /** Inherits customization and options applied to `inflator`. */
  inherit(inflator: WebInflator): void {
    this.inflator = inflator
  }

  toString(value: unknown): string {
    if (value == null) return ""
    if (Array.isArray(value)) return this.iterableToString(value)

    if (typeof Element !== "undefined" && value instanceof Element) return value.outerHTML
    if (typeof DocumentFragment !== "undefined" && value instanceof DocumentFragment) return this.iterableToString(value.childNodes)
    if (typeof Node !== "undefined" && value instanceof Node) return this.text(value.textContent ?? "")

    if (isObservableGetter(value)) return this.toString(value.get?.())
    if (isIterable(value)) return this.iterableToString(value)

    if (isJSX(value)) {
      if (typeof value.type === "function") {
        return this.componentToString(value.type, value.props)
      }
      return this.jsxToString(value)
    }

    if (value instanceof Object) {
      throw new TypeError("JSX Child can't be object: " + value.constructor)
    }
    return this.text(String(value))
  }

  private iterableToString(iterable: Iterable<unknown>) {
    let children = "", child
    for (child of iterable) children += this.toString(child)
    return children
  }

  /** @internal */
  protected text(text: string): string {
    return this.rawText ? WebJSXSerializer.escapeRawText(text) : WebJSXSerializer.escapeText(text)
  }

  jsxAttributesToString: (this: WebInflatorBased, props: any, type?: string) => string = WebJSXSerializer.jsxAttributesToString

  jsxToString(jsx: JSX.Element): string {
    if (jsx.props == null) {
      const type = jsx.type

      if (WebJSXSerializer.selfClosingTags[type]) {
        return "<" + type + "/>"
      }
      return "<" + type + "></" + type + ">"
    }

    // Skip for SEO + better visual.
    if (jsx.props["data-nosnippet"] === true) return ""
    if (jsx.props["data-nosnippet"] === "true") return ""
    if (WebJSXSerializer.isMounted(jsx.props) === false) return ""

    const rawText = this.rawText
    this.rawText = WebJSXSerializer.rawTextTags[jsx.type] === true
    let children
    try {
      children = this.toString(jsx.props.children)
    } finally {
      this.rawText = rawText
    }
    if (jsx.type.constructor === Symbol) return children

    const type = jsx.type
    const attributes = WebJSXSerializer.jsxAttributesToString.call(this, jsx.props, type)

    if (WebJSXSerializer.selfClosingTags[type]) {
      return "<" + type + attributes + "/>"
    }
    if (children.length === 0) {
      return "<" + type + attributes + "></" + type + ">"
    }
    return "<" + type + attributes + ">" + children + "</" + type + ">"
  }

  componentToString(factory: Function, props?: any): string {
    if (factory instanceof AsyncFunction.constructor) return ""
    if (factory instanceof AsyncGeneratorFunction.constructor) return ""

    const component = WebJSXSerializer.createComponent(this.inflator, this.component)
    const outer = this.component
    this.component = component
    try {
      const view = factory.call(component, props)
      // A sync serialization can't wait for an async view.
      if (isPromiseLike(view)) return ""
      component.init(view)
      return this.toString(component.current)
    } finally {
      this.component = outer
      component.existingDisposal?.abort()
    }
  }
}

namespace WebJSXSerializer {
  /** A component to call a factory with during serialization — the same `this` it gets in the browser. @internal */
  export function createComponent(inflator: WebInflator | undefined, parent: ProtonComponent | undefined): ProtonComponent {
    return new ProtonComponent(inflator as never, parent)
  }

  export function escapeText(text: string): string {
    return text.replace(/[&<>]/g, character => character === "&" ? "&amp;" : character === "<" ? "&lt;" : "&gt;")
  }

  export function escapeAttribute(value: string): string {
    return value.replace(/[&"<]/g, character => character === "&" ? "&amp;" : character === "\"" ? "&quot;" : "&lt;")
  }

  /** `<script>`/`<style>` text is not HTML: it is kept as is, except that it can't close its element early. */
  export function escapeRawText(text: string): string {
    return text.replace(/<\//g, "<\\/")
  }

  /** Whether every mount guard on the element (`mounted`, `Mount.If`, …) currently lets it render. */
  export function isMounted(props: Record<string, any>): boolean {
    for (const key in props) {
      const value = props[key]
      if (value == null) continue
      if (key === "mounted") {
        const valid = typeof value.valid === "function" ? value.valid : truthyNonNull
        if (!valid(gettable(value))) return false
        continue
      }
      if (MountGuard.is(value) && !value.valid(gettable(value))) return false
    }
    return true
  }

  export function styleToString(style: unknown): string {
    if (isRecord(style)) {
      let styleString = ""
      for (const propertyName in style) {
        const key = kebabCase(propertyName)
        const value = gettable(style[propertyName])
        if (value == null) continue

        styleString += key + ":" + value + ";"
      }

      return styleString
    }

    return String(gettable(style))
  }

  export function gettable(value: unknown): unknown {
    if (isObservableGetter(value)) return value.get?.()
    return value
  }

  /** Runs custom JSX attributes over a copy of `props` — the caller's JSX is left untouched. */
  export function applyCustomJSXAttributes(this: WebInflatorBased, props: any): any {
    if (this.inflator == null) return props
    if (this.inflator.jsxAttributes.size === 0) return props

    const copy = { ...props }
    const bind = (key: string, value: unknown) => {
      copy[key] = gettable(value)
    }

    for (const key of this.inflator.jsxAttributes.keys()) {
      if (key in props === false) continue

      const attributeSetup = this.inflator.jsxAttributes.get(key)!
      attributeSetup({ props: copy, key, value: props[key], bind })
    }
    return copy
  }

  /** Attribute names a parser reads as one name — anything else could break out of the tag. */
  const VALID_ATTRIBUTE_NAME = /^[^\s"'<>/=\u0000-\u001F\u007F]+$/

  /** One attribute: `true` writes the bare name, `false` omits it — except `aria-*`/`data-*`, whose values are strings. */
  function attributeToString(attribute: string, value: unknown): string {
    if (VALID_ATTRIBUTE_NAME.test(attribute) === false) return ""
    if (typeof value === "boolean" && attribute.startsWith("aria-") === false && attribute.startsWith("data-") === false) {
      return value ? " " + attribute : ""
    }
    return " " + attribute + "=\"" + escapeAttribute(String(value)) + "\""
  }

  export function jsxAttributesToString(this: WebInflatorBased, props: any, type?: string): string {
    if (props == null) return ""

    props = applyCustomJSXAttributes.call(this, props)

    const isSVG = type != null && NAMESPACE_SVG.has(type)
    let attributes = "", key, value
    for (key in props) {
      if (key === "on") continue
      if (key === "ns") continue
      if (key === "children") continue
      if (key === "ref") continue
      if (key === "mounted") continue

      if (this.inflator?.jsxAttributes.has(key)) continue

      value = props[key]
      if (value == null) continue
      if (MountGuard.is(value)) continue

      if (key === "aria") {
        if (isRecord(value)) {
          for (const ariaKey in value) {
            const ariaValue = gettable(value[ariaKey])
            if (ariaValue != null) attributes += attributeToString(kebabCase(ariaKey), ariaValue)
          }
        }
        continue
      }

      const name = normalizeAttributeName(key, isSVG)
      const attribute = isSVG ? name : attributeNameForProperty(name, isSVG)
      if (attribute === "style") value = styleToString(value)

      value = gettable(value)
      if (value == null) continue

      attributes += attributeToString(attribute, value)
    }
    return attributes
  }

  export const selfClosingTags: Record<keyof never, boolean> = {
    "area": true, "base": true, "br": true, "col": true, "embed": true, "hr": true, "img": true, "input": true, "link": true, "meta": true, "param": true, "source": true, "track": true, "wbr": true
  }

  /** Elements whose text content is not HTML-escaped. */
  export const rawTextTags: Record<keyof never, boolean> = { "script": true, "style": true }
}

export default WebJSXSerializer
