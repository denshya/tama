import { Group } from "node-group"

import { appendFlat, firstNodeOf, flattenGroups } from "@/utils/groupNodes"

/**
 * Where a component's view lives when its parent element is already known — a static JSX child.
 *
 * It does the job an `InsertionGroup` does for a component (keep a position, swap the view in it)
 * without being a node: no custom element construction, no connect-and-unwrap, no ordered list.
 * Its nodes are plain children of `parent`, so everything that walks the parent (release walk,
 * positional patching) sees exactly what a flattened group would have produced.
 *
 * Only usable where nobody needs a handle to the component — escaping results (`inflate()`
 * return values, list records, cached JSX) still get an `InsertionGroup`.
 * @internal
 */
export class ComponentRegion {
  /** What the region currently shows — usually one node, possibly a group (nested component, array view). */
  private nodes: readonly Node[] = []
  /** Holds the position while the region shows nothing. */
  private placeholder: Comment | null = null

  constructor(readonly parent: ParentNode) { }

  /** Initial mount: appends `node` at the end of the parent. */
  appendChild(node: Node): void {
    this.nodes = [node]
    appendFlat(this.parent, node)
  }

  adopt(node: Node): void {
    this.nodes = [node]
  }

  replaceChildren(...nodes: Node[]): void {
    const old = this.nodes
    const unchanged = nodes.length === old.length && nodes.every((node, index) => node === old[index])
    // Still empty is only "unchanged" once the placeholder holds the position.
    if (unchanged && (nodes.length > 0 || this.placeholder != null)) return

    const anchor = old.length > 0 ? firstNodeOf(old[0]) : this.placeholder
    const incoming = nodes.length > 0 ? flattenGroups(nodes) : [this.placeholder ??= new Comment("ComponentRegion")]

    // Detached anchor: the region was removed with its surroundings — `before` is a no-op then,
    // same as a removed group handle staying removed.
    if (anchor != null) anchor.before(...incoming)
    else this.parent.append(...incoming)

    for (const node of old) {
      if (nodes.includes(node)) continue
      ;(node as ChildNode).remove()
    }
    if (nodes.length > 0 && this.placeholder?.parentNode != null) this.placeholder.remove()

    this.nodes = nodes
  }

  /** Whether `node` can host a region: real elements only — a group parent keeps the group path. */
  static canHost(node: Node): node is ParentNode & Node {
    return node instanceof Group === false && (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE)
  }
}
