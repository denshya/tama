import type WebInflator from "@/Inflator/web/WebInflator"
import { ProtonComponent } from "@/Proton/ProtonComponent"
import { isAsyncIterable, isIterable, isJSX, isObservableGetter, isPromiseLike } from "@/utils/testers"

import WebJSXSerializer from "./JSXSerializer"



class WebJSXSerializerAsync {
  protected inflator?: WebInflator
  /** The component whose view is being serialized — the parent of components met inside it. @internal */
  protected component?: ProtonComponent
  /** Set while serializing the children of `<script>`/`<style>`, whose text is not HTML-escaped. @internal */
  protected rawText = false

  /** Inherits customization and options applied to `inflator`. */
  inherit(inflator: WebInflator): void {
    this.inflator = inflator
  }

  async asyncToString(value: unknown): Promise<string> {
    if (value == null) return ""

    if (isPromiseLike(value)) return this.asyncToString(await value)
    if (Array.isArray(value)) return this.iterableToStringAsync(value)

    // DOM nodes
    if (typeof Element !== "undefined" && value instanceof Element) return value.outerHTML
    if (typeof DocumentFragment !== "undefined" && value instanceof DocumentFragment) return this.iterableToStringAsync(value.childNodes)
    if (typeof Node !== "undefined" && value instanceof Node) return this.text(value.textContent ?? "")

    if (isObservableGetter(value)) return this.asyncToString(value.get?.())

    if (isIterable(value)) return this.iterableToStringAsync(value)
    if (isAsyncIterable(value)) return this.asyncIterableToString(value as AsyncIterable<unknown>)

    // JSX
    if (isJSX(value)) {
      if (typeof value.type === "function") {
        return this.asyncComponentToString(value.type, value.props)
      }
      return this.asyncJsxToString(value)
    }

    if (value instanceof Object) {
      throw new TypeError("JSX Child can't be object: " + value.constructor)
    }

    return this.text(String(value))
  }

  private text(text: string): string {
    return this.rawText ? WebJSXSerializer.escapeRawText(text) : WebJSXSerializer.escapeText(text)
  }

  async iterableToStringAsync(iterable: Iterable<unknown>): Promise<string> {
    let children = ""
    for (const item of iterable) children += await this.asyncToString(item)
    return children
  }

  /** The first value an async iterable yields — the same "first view wins" as async generator components. */
  private async asyncIterableToString(iterable: AsyncIterable<unknown>): Promise<string> {
    const { value } = await iterable[Symbol.asyncIterator]().next()
    return this.asyncToString(value)
  }

  async asyncComponentToString(factory: Function, props?: unknown): Promise<string> {
    const component = WebJSXSerializer.createComponent(this.inflator, this.component)
    const outer = this.component
    this.component = component
    try {
      let view = factory.call(component, props)
      if (isPromiseLike(view)) view = await view
      else if (isAsyncIterable(view)) view = (await (view as AsyncIterable<unknown>)[Symbol.asyncIterator]().next()).value

      component.init(view)
      return await this.asyncToString(component.current)
    } finally {
      this.component = outer
      component.existingDisposal?.abort()
    }
  }

  async asyncJsxToString(jsx: any): Promise<string> {
    if (jsx.props == null) {
      const type = jsx.type
      if (WebJSXSerializer.selfClosingTags[type]) return "<" + type + "/>"
      return "<" + type + "></" + type + ">"
    }

    if (jsx.props["data-nosnippet"] === true) return ""
    if (jsx.props["data-nosnippet"] === "true") return ""
    if (WebJSXSerializer.isMounted(jsx.props) === false) return ""

    const rawText = this.rawText
    this.rawText = WebJSXSerializer.rawTextTags[jsx.type] === true
    let children
    try {
      children = await this.asyncToString(jsx.props.children)
    } finally {
      this.rawText = rawText
    }
    if (jsx.type?.constructor === Symbol) return children

    const type = jsx.type
    const attributes = WebJSXSerializer.jsxAttributesToString.call(this, jsx.props, type)

    if (WebJSXSerializer.selfClosingTags[type]) return "<" + type + attributes + "/>"
    if (children.length === 0) return "<" + type + attributes + "></" + type + ">"
    return "<" + type + attributes + ">" + children + "</" + type + ">"
  }
}


export default WebJSXSerializerAsync
