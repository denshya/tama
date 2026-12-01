import { ChildrenType } from "@/jsx/ProtonJSX"

/** Hole kinds of a compiled template, in the order the `@jsx_template` pragma numbered them. */
export const TemplateHole = {
  /** Dynamic props of an element — bound like the props of a regular intrinsic element. */
  Props: 0,
  /** Dynamic sole child of an element — inflated like the children of a regular element. */
  Content: 1,
  /** Dynamic child among static siblings — replaces a `<!--_n-->` marker. */
  Child: 2,
} as const

/** A start tag (static attribute values never contain a raw `>`), or a child marker. */
const TEMPLATE_TOKEN = /<([A-Za-z][^\s/>]*)([^>]*)>|<!--_(\d+)-->/g
const PROPS_ATTRIBUTE = / _p="(\d+)"/
const CONTENT_ATTRIBUTE = / _c="(\d+)"/

const PROPS_MARKER = "_p"
const CONTENT_MARKER = "_c"
const CHILD_MARKER = "_"

/**
 * Static HTML of a JSX clause compiled by the `@jsx_template` pragma, plus the positions of its dynamic holes.
 *
 * The HTML is parsed once, on first use (so importing a module that declares templates needs no DOM).
 * Hole positions are found after parsing — robust to parser restructuring such as implied `<tbody>` —
 * and the markers are stripped. The root is imported into the document once, so every instance is a
 * same-document `cloneNode` of a parentless element plus a path walk per hole.
 */
export class JSXTemplate {
  /** Holes per kind (`TemplateHole`), by hole index. @internal */
  readonly kinds: number[] = []
  /** Child-index path of every hole from the template root, flattened; `offsets[i]..offsets[i + 1]`. @internal */
  private readonly paths: number[] = []
  private readonly offsets: number[] = [0]
  /** Root element, already imported into the document — instances are same-document clones of it. */
  private root: Element | null = null

  constructor(readonly html: string) { }

  /** Clones the template; fills `nodes[i]` with the node of hole `i` and returns the root element. @internal */
  instantiate(nodes: Node[]): Element {
    const root = (this.root ?? this.prepare()).cloneNode(true) as Element
    const paths = this.paths
    const offsets = this.offsets

    for (let hole = 0; hole < this.kinds.length; hole++) {
      let node: Node = root
      for (let step = offsets[hole]; step < offsets[hole + 1]; step++) {
        node = node.firstChild!
        for (let index = paths[step]; index > 0; index--) node = node.nextSibling!
      }
      nodes[hole] = node
    }

    return root
  }

  /**
   * Serializes an instance to HTML without a DOM (SSR): props holes become attributes,
   * content holes are inserted after their start tag, child markers are replaced. @internal
   */
  serialize(values: unknown[], attributes: (props: unknown, tag: string) => string, child: (value: unknown, hole: number) => string): string {
    return this.html.replace(TEMPLATE_TOKEN, (match, tag?: string, rest?: string, marker?: string) => {
      if (marker !== undefined) return child(values[Number(marker)], Number(marker))

      const props = PROPS_ATTRIBUTE.exec(rest!)?.[1]
      const content = CONTENT_ATTRIBUTE.exec(rest!)?.[1]
      if (props === undefined && content === undefined) return match

      // Dynamic attributes land where the props marker sits.
      let out = "<" + tag + rest!.replace(CONTENT_ATTRIBUTE, "").replace(PROPS_ATTRIBUTE, () => props !== undefined ? attributes(values[Number(props)], tag!) : "") + ">"
      if (content !== undefined) out += child(values[Number(content)], Number(content))
      return out
    })
  }

  /** `serialize` for children that serialize asynchronously. @internal */
  async serializeAsync(values: unknown[], attributes: (props: unknown, tag: string) => string, child: (value: unknown) => Promise<string>): Promise<string> {
    const children = new Map<number, string>()
    for (const match of this.html.matchAll(TEMPLATE_TOKEN)) {
      const hole = match[3] ?? (match[2] !== undefined ? CONTENT_ATTRIBUTE.exec(match[2])?.[1] : undefined)
      if (hole !== undefined) children.set(Number(hole), await child(values[Number(hole)]))
    }
    return this.serialize(values, attributes, (_, hole) => children.get(hole) ?? "")
  }

  private prepare(): Element {
    const template = document.createElement("template")
    template.innerHTML = this.html
    const content = template.content
    if (content.childNodes.length !== 1 || content.firstChild!.nodeType !== 1) {
      throw new TypeError("JSXTemplate: the HTML must have exactly one root element", { cause: { html: this.html } })
    }

    const found: { kind: number, path: number[] }[] = []
    const path: number[] = []
    const walk = (parent: Node) => {
      let index = 0
      for (let child = parent.firstChild; child !== null; child = child.nextSibling, index++) {
        path.push(index)
        if (child.nodeType === 1) {
          const element = child as Element
          const props = element.getAttribute(PROPS_MARKER)
          if (props !== null) {
            found[Number(props)] = { kind: TemplateHole.Props, path: path.slice() }
            element.removeAttribute(PROPS_MARKER)
          }
          const content = element.getAttribute(CONTENT_MARKER)
          if (content !== null) {
            found[Number(content)] = { kind: TemplateHole.Content, path: path.slice() }
            element.removeAttribute(CONTENT_MARKER)
          }
          walk(element)
        } else if (child.nodeType === 8 && (child as Comment).data.startsWith(CHILD_MARKER)) {
          found[Number((child as Comment).data.slice(CHILD_MARKER.length))] = { kind: TemplateHole.Child, path: path.slice() }
        }
        path.pop()
      }
    }
    walk(content)

    for (let hole = 0; hole < found.length; hole++) {
      const entry = found[hole]
      if (entry == null) throw new TypeError(`JSXTemplate: hole ${hole} is missing from the parsed HTML`, { cause: { html: this.html } })
      this.kinds.push(entry.kind)
      // Paths start at the fragment; instances start at the root element (always index 0).
      for (let step = 1; step < entry.path.length; step++) this.paths.push(entry.path[step])
      this.offsets.push(this.paths.length)
    }

    this.root = document.importNode(content.firstChild as Element, true)
    return this.root
  }
}

/**
 * A JSX element instantiating `template` with hole `values` — what the `@jsx_template` pragma emits.
 * It is a regular JSX element: inflators, lists and serializers handle it like any other.
 */
export function jsxTemplate(template: JSXTemplate, values: unknown[]): JSX.Element {
  return { type: template, props: values, childrenType: ChildrenType.None, $node: undefined } as JSX.Element
}
