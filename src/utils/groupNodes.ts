import { Group } from "node-group"

/**
 * Helpers that resolve a node handle to where it actually lives in the DOM.
 *
 * A connected `Group` (component handle, fragment) is never in the document itself — it
 * unwraps on connect and only tracks the nodes it shows, which change across view swaps.
 * Anything that uses a handle as a DOM *position* (insert before it, remove a range up to it)
 * must go through these instead of `parentNode`/`nextSibling` of the handle.
 * @internal
 */

/** The nodes a group currently tracks, without the array copy `childNodes` makes (node-group internals). */
export function groupNodes(group: Group): ArrayLike<ChildNode> {
  return (group as unknown as { orderedNodes?: { items?: ChildNode[] } }).orderedNodes?.items ?? group.childNodes
}

/** First real (non-group) node a handle shows, or the handle itself when it shows nothing. */
export function firstNodeOf(node: Node): ChildNode {
  while (node instanceof Group) {
    const nodes = groupNodes(node)
    if (nodes.length === 0) break
    node = nodes[0]
  }
  return node as ChildNode
}

/** Last real (non-group) node a handle shows, or the handle itself when it shows nothing. */
export function lastNodeOf(node: Node): ChildNode {
  while (node instanceof Group) {
    const nodes = groupNodes(node)
    if (nodes.length === 0) break
    node = nodes[nodes.length - 1]
  }
  return node as ChildNode
}

/**
 * Expands groups into the nodes they show (recursively), so they can be inserted into a real
 * parent directly instead of being inserted and unwrapping themselves on connect.
 * Empty groups stay as themselves — they are the only handle to their future content.
 */
export function flattenGroups(nodes: readonly Node[]): Node[] {
  let flat: Node[] | null = null
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index]
    if (node instanceof Group && groupNodes(node).length > 0) {
      flat ??= nodes.slice(0, index)
      pushFlattened(node, flat)
    } else {
      flat?.push(node)
    }
  }
  return flat ?? nodes as Node[]
}

function pushFlattened(group: Group, into: Node[]): void {
  const nodes = groupNodes(group)
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index]
    if (node instanceof Group && groupNodes(node).length > 0) pushFlattened(node, into)
    else into.push(node)
  }
}

export function appendFlat(parent: Node, node: Node): void {
  if (node instanceof Group) {
    const nodes = groupNodes(node)
    const count = nodes.length
    if (count === 1) {
      appendFlat(parent, nodes[0])
      return
    }
    if (count > 1) {
      const snapshot = Array.prototype.slice.call(nodes) as Node[]
      for (let index = 0; index < count; index++) appendFlat(parent, snapshot[index])
      return
    }
  }
  parent.appendChild(node)
}
