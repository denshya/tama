import { State } from "@denshya/reactive"
import { Group } from "node-group"

import { AccessorGet } from "@/Accessor"
import { AsyncFunction, AsyncGeneratorFunction, AsyncGeneratorPrototype } from "@/BuiltinObjects"
import { CallbackList } from "@/CallbackList"
import { ComponentRegion } from "@/ComponentRegion"
import { Disposal } from "@/Disposal"
import { InsertionGroup } from "@/InsertionGroup"
import { attributeNameForProperty, bindsAsAttribute, normalizeAttributeName } from "@/jsx/attributes"
import { CustomAttributesMap, JSXAttributeSetup } from "@/jsx/JSXCustomizationAPI"
import { MountGuard } from "@/MountGuard"
import Observable from "@/Observable"
import { ComponentHost, ProtonComponent } from "@/Proton/ProtonComponent"
import { ProtonRef } from "@/Proton/ProtonRef"
import { ChildrenType } from "@/jsx/ProtonJSX"
import { ListArchetype, ListArchetypes, ListInflation, ListReconciler, ListRecord } from "@/Reconciler/ListReconciler"
import { noteNestedLiveList, subscriptions } from "@/Subscriptions"
import { Primitive } from "@/type-helpers"
import { isIterable, isJSX, isRecord } from "@/utils/testers"
import { firstNodeOf, groupNodes } from "@/utils/groupNodes"
import WebNodeBinding from "@/utils/WebNodeBinding"

import { NAMESPACE_MATH, NAMESPACE_SVG } from "./consts"
import { iterableOf, onDemandRef } from "./helpers"

import Inflator from "../Inflator"


type WebInflateResult<T> =
  T extends Node ? T :
  T extends JSX.Element ? Element :
  T extends Observable<unknown> ? Text :
  T extends (undefined | null) ? T :
  T extends Primitive ? Text :
  T extends any[] ? DocumentFragment :
  Node


interface WebInflatorFlags {
  skipAsync: boolean
  disableJSXCache: boolean
  /**
   * Unsubscribe bindings of removed list records at idle time instead of synchronously.
   * DOM removal stays synchronous; until released, removed nodes keep following their state.
   * `flushReleases()` releases everything pending immediately.
   */
  deferRelease: boolean
  /**
   * Take removed list records out of the DOM at idle time instead of synchronously.
   * A removed element is hidden at once (`display: none`) and stays in its parent until the removal runs,
   * so `children`, selectors and `:last-child` still see it. `flushReleases()` removes everything pending immediately.
   */
  deferRemoval: boolean
  /**
   * Schedules component view swaps after the first one. `null` (default) applies each swap synchronously.
   * Pass e.g. `requestAnimationFrame` or `queueMicrotask` to batch: swaps made before `apply` runs show only the latest view.
   */
  viewScheduler: ((apply: () => void) => unknown) | null
}

class WebInflator extends Inflator implements ListInflation {
  constructor() {
    super()
    // DOM setup happens on first use, not at import.
    InsertionGroup.define()
  }

  flags: WebInflatorFlags = {
    skipAsync: false,
    disableJSXCache: false,
    deferRelease: false,
    deferRemoval: false,
    viewScheduler: null,
  }
  /**
   * Custom JSX attributes.
   * Adds or Overrides JSX attribute to provide new behavior.
   * These attributes are virtual and won't be presented in the element.
   * Inherited from the parent inflator until first accessed, then owned (copy-on-write).
   * */
  get jsxAttributes(): CustomAttributesMap {
    return this.ownJsxAttributes ??= new Map(this.inheritedJsxAttributes ?? undefined) as CustomAttributesMap
  }
  set jsxAttributes(attributes: CustomAttributesMap) { this.ownJsxAttributes = attributes }

  private ownJsxAttributes: CustomAttributesMap | null = null
  private inheritedJsxAttributes: CustomAttributesMap | null = null

  protected clone(): WebInflator {
    const clone = new WebInflator
    clone.flags = { ...this.flags }
    clone.inheritedJsxAttributes = this.ownJsxAttributes ?? this.inheritedJsxAttributes
    return clone
  }

  public inflate<T>(subject: T): WebInflateResult<T> {
    if (subject instanceof Node) return subject as never
    if (isJSX(subject)) return this.inflateJSXDeeply(subject) as never

    return super.inflate(subject) as never
  }
  protected inflatePrimitive(primitive: unknown): Text {
    if (typeof primitive === "object") throw new TypeError("Objects are not valid JSX children", { cause: { child: primitive } })
    return document.createTextNode(primitive as string)
  }

  protected inflateFragment(): Group {
    return new Group
  }

  public inflateJSX(jsx: JSX.Element): Node {
    // Alternatives checks.
    switch (typeof jsx.type) {
      case "string": return this.inflateIntrinsic(jsx)
      case "function": return this.inflateComponent(jsx.type, jsx.props)
      case "symbol": return this.inflateFragment()
      default: break
    }

    throw new TypeError("Unsupported type of `jsx`", { cause: { jsx } })
  }

  protected inflateObservable<T>(observable: Observable<T> & Partial<AccessorGet<T>>): Node | Text {
    const value = observable.get?.()

    if (typeof value !== "object") return this.inflateObservableText(observable)
    if (value !== null && value instanceof Node === false && isJSX(value) === false && isIterable(value)) return this.inflateIterable(observable as never)
    // Nothing, JSX or a Node — and whatever comes next.
    return this.inflateObservableNode(observable)
  }

  protected inflateObservableText<T>(observable: Observable<T> & Partial<AccessorGet<T>>): Text {
    const value = observable.get?.()
    const textNode = document.createTextNode(value as string)

    WebInflator.subscribe(observable, value => { textNode.nodeValue = (observable.get?.() ?? value) as string }, textNode, "nodeValue")

    return textNode
  }

  /** A node that follows the observable: swapped in place on every change, an anchor comment while it holds nothing. */
  protected inflateObservableNode<T>(observable: Observable<T> & Partial<AccessorGet<T>>): Node {
    const placeholder = onDemandRef(() => new Comment("Observable/" + observable.constructor.name))
    const owner = this.component
    const render = (value: unknown): Node => {
      const outer = this.component
      this.component = owner
      try {
        return (this.inflate(value) as Node | null) ?? placeholder.current
      } finally {
        this.component = outer
      }
    }

    let node = render(observable.get?.())
    observable.subscribe?.(value => {
      const next = render(observable.get?.() ?? value)
      if (next === node) return
      ;(node as Partial<ChildNode>).replaceWith?.(next)
      node = next
    })
    return node
  }

  /**
   * Binds the only child of `parent`: text goes to `textContent`, anything else (JSX, a Node) replaces
   * the content. With `replace`, an existing binding is released first — the patch-path rebind.
   */
  private bindSoleChild(parent: Node, source: unknown, replace = false): void {
    if (source == null) return
    // Stringified up front: DOM implementations differ on falsy `textContent` values (`0`).
    if (typeof source !== "object" && typeof source !== "function") {
      parent.textContent = String(source)
      return
    }
    // Not a value observable (e.g. a switch handled by an adapter) — it renders itself.
    if (typeof (source as { get?: unknown }).get !== "function") {
      const node = this.inflate(source) as Node | null
      if (node != null) WebInflator.place(parent, node)
      return
    }
    const owner = this.component
    const apply = (value: unknown) => {
      if (value == null || typeof value !== "object") {
        parent.textContent = value == null ? "" : String(value)
        return
      }
      const outer = this.component
      this.component = owner
      try {
        const node = this.inflate(value) as Node | null
        ;(parent as ParentNode).replaceChildren(...(node != null ? [node] : []))
      } finally {
        this.component = outer
      }
    }
    WebInflator.subscribe(source, value => apply((source as { get?: () => unknown }).get?.() ?? value), parent, "textContent", replace)
  }

  protected inflateIterable<T, P extends ParentNode = InsertionGroup>(iterable: (IteratorObject<T> & Partial<Observable<IteratorObject<T>>>), parent: P = new InsertionGroup as never): P {
    this.bindList(new ListReconciler(parent, this), iterable)

    return parent
  }

  private inflatePositionedIterable<T>(
    iterable: IteratorObject<T> & Partial<Observable<IteratorObject<T>>>,
    parent: ParentNode,
  ): void {
    this.bindList(new ListReconciler(parent, this, true), iterable)
  }

  private bindList<T>(reconciler: ListReconciler, iterable: IteratorObject<T> & Partial<Observable<IteratorObject<T>>>): void {
    reconciler.reconcile(toItems(iterableOf(iterable)))
    if (iterable.subscribe == null) return
    this.subscribeList(reconciler, iterable as Observable<IteratorObject<T>>)
  }

  private subscribeList<T>(reconciler: ListReconciler, iterable: Observable<IteratorObject<T>>): void {
    const binding = new ListBinding(this, reconciler, this.component)
    binding.follow(iterable)
    WebInflator.trackSubscription(reconciler.parent, LIST_BINDING, binding)
  }

  private relist(element: Element, source: unknown): boolean {
    if (this.patchingClone) return false
    const binding = subscriptions.find(element, LIST_BINDING)
    if (binding instanceof ListBinding === false) return false
    if (source == null || typeof (source as Partial<Observable<unknown>>).subscribe !== "function") return false

    binding.follow(source as Observable<IteratorObject<unknown>>)
    return true
  }
  protected inflateAsyncIterable<T>(asyncIterable: AsyncIteratorObject<T>): unknown {
    throw new TypeError("Async Iterator is not supported", { cause: { asyncIterable } })
  }

  private inflateJSXDeeply(jsx: JSX.Element): Element | DocumentFragment | Node {
    let inflated

    if (this.flags.disableJSXCache) {
      inflated = this.inflateJSX(jsx)
    } else {
      const inflatedCached = jsx.$node
      if (inflatedCached != null) return inflatedCached

      inflated = this.inflateJSX(jsx)
      jsx.$node = inflated
    }
    // Inflation of Component children is handled by the component itself.
    if (typeof jsx.type === "function") return inflated

    this.inflateJSXChildren(jsx, inflated)
    if (jsx.type === "select") WebInflator.syncSelectValue(inflated, jsx.props?.value)

    return inflated
  }

  /** A select's value only applies once its options exist — set it again after the children inflate. */
  private static syncSelectValue(node: Node, source: unknown): void {
    const select = (node.nodeType === Node.COMMENT_NODE ? (node as Comment & { inflated?: Element }).inflated : node) as HTMLSelectElement | undefined
    if (select == null || source == null) return
    const value = typeof source === "object" || typeof source === "function" ? (source as { get?: () => unknown }).get?.() : source
    if (value != null) select.value = String(value)
  }

  private inflateJSXChildren(jsx: JSX.Element, parent: Node): void {
    const childrenType = jsx.childrenType ?? ChildrenType.None
    if (childrenType === ChildrenType.None) return

    // @ts-expect-error 123
    const actualParent = parent.nodeType === Node.COMMENT_NODE ? parent.inflated : parent
    this.inflateChildren(jsx.props!.children, childrenType, actualParent)
  }

  /** Inflates `children` of the given shape into `parent`. */
  private inflateChildren(children: unknown, childrenType: ChildrenType, parent: Node): void {
    try {
      switch (childrenType) {
        case ChildrenType.None:
          return
        case ChildrenType.Primitive:
          this.bindSoleChild(parent, children)
          return
        case ChildrenType.ObservableText:
          this.bindSoleChild(parent, children)
          return
        case ChildrenType.ArrayStatic:
        case ChildrenType.ArrayReactive:
          // A JSX children array never changes — only the observables in it do. Each child is placed
          // directly: components get a region, live lists reconcile in place, no group handles.
          this.inflateStaticChildren(children, parent)
          return
        case ChildrenType.ObservableIterable:
          this.inflatePositionedIterable(children as never, parent as ParentNode)
          return
        case ChildrenType.VNode: {
          // A component as the only child: its parent is final, so it renders into a region, not a group handle.
          if (isJSX(children) && typeof children.type === "function" && ComponentRegion.canHost(parent) && this.inflateComponentInto(parent, children.type, children.props)) return
          const child = this.inflate(children) as Node | null
          if (child != null) WebInflator.place(parent, child)
          return
        }
      }
    } catch (error) {
      console.trace(error, "inflateChildren")
      throw error
    }
  }

  /**
   * Appends `node` to `parent`. A group contributes its current nodes (recursively) instead of itself:
   * it stays the handle — it only ever works through the nodes it tracks — but skips being inserted
   * and then unwrapping itself on connect. Empty groups and group parents keep the plain append.
   */
  private static place(parent: Node, node: Node): void {
    if (node instanceof Group && parent instanceof Group === false) {
      const nodes = groupNodes(node)
      if (nodes.length > 0) {
        for (let index = 0; index < nodes.length; index++) WebInflator.place(parent, nodes[index])
        return
      }
    }
    parent.appendChild(node)
  }

  /** Static children never reconcile — inflate and append them directly, no list records. */
  private inflateStaticChildren(children: unknown, parent: Node): void {
    if (Array.isArray(children) === false) {
      this.inflateIterable(children as never, parent as ParentNode)
      return
    }

    const cacheWasDisabled = this.flags.disableJSXCache
    this.flags.disableJSXCache = true
    // The parent is final, so class components can skip the group handle (see `inflateComponentInto`).
    const host = ComponentRegion.canHost(parent) ? parent : null
    try {
      for (let index = 0; index < children.length; index++) {
        const item = children[index]
        if (host != null && isJSX(item) && typeof item.type === "function" && this.inflateComponentInto(host, item.type, item.props)) continue
        if (isLiveList(item)) {
          // Its own anchor: the node before it may belong to a neighboring dynamic region and go away.
          if (parent instanceof Group === false) parent.appendChild(document.createComment("list"))
          this.inflatePositionedIterable(item as never, parent as ParentNode)
          continue
        }

        const child = this.inflate(item) as Node | null
        if (child != null) WebInflator.place(parent, child)
      }
    } finally {
      this.flags.disableJSXCache = cacheWasDisabled
    }
  }

  private inflateElement(type: string, options?: { namespace?: string, is?: string }, isSVG: boolean = NAMESPACE_SVG.has(type)) {
    if (options?.namespace != null) return document.createElementNS(options.namespace, type, options)

    if (isSVG) return document.createElementNS("http://www.w3.org/2000/svg", type, options)
    if (NAMESPACE_MATH.has(type)) return document.createElementNS("http://www.w3.org/1998/Math/MathML", type, options)

    return document.createElement(type, options)
  }

  /**
   * Creates element and binds properties.
   */
  public inflateIntrinsic(jsx: JSX.Element): Element | Comment {
    const type = jsx.type as string
    const props = jsx.props as Record<string, any> | null | undefined

    if (props == null) return this.inflateElement(type)

    const isSVG = NAMESPACE_SVG.has(type)
    const inflated = this.inflateElement(type, props.ns != null ? { namespace: props.ns as string } : undefined, isSVG)

    const guard = this.bindIntrinsicProps(type, props, inflated, isSVG)

    if (guard !== null && guard.immediate) {
      const placeholder = guard.placeholder.current as Comment & { inflated?: Element }
      placeholder.inflated = inflated
      return placeholder
    }

    return inflated
  }

  /** Binds every prop of an intrinsic element — shared by inflation and whole-node rebinding. */
  private bindIntrinsicProps(type: string, props: Record<string, any>, inflated: Element, isSVG: boolean): MountGuard | null {
    let mountGuard: MountGuard | null = null
    let immediate = false

    for (const key in props) {
      if (key === "children" || key === "ns") continue
      const value = props[key]
      const name = normalizeAttributeName(key, isSVG)

      if (MountGuard.is(value)) {
        mountGuard ??= new MountGuard(inflated)
        if (MountGuard.truthy(value)) immediate = true
        mountGuard.for(value)
        continue
      }

      if (name === "ref") {
        if (value != null) ProtonRef.resolve(value, inflated)
        continue
      }
      if (name === "className" || name === "class") {
        if (value != null) this.bindClassName(value, inflated, isSVG)
        continue
      }
      if (name === "style") {
        if (value != null) this.bindStyle(value, inflated.style, inflated)
        continue
      }
      if (name === "on") {
        this.bindEventListeners(value, inflated)
        continue
      }
      if (name === "aria") {
        if (isRecord(value)) this.bindNodeAria(value, inflated)
        continue
      }
      if (name === "mounted") {
        const guard = MountGuard.ofMounted(value)
        if (guard !== null) {
          if (MountGuard.truthy(guard as never)) immediate = true
          mountGuard ??= new MountGuard(inflated)
          mountGuard.for(guard as never)
        }
        continue
      }

      // Unknown props — bind as attribute or property
      if (typeof value !== "object" && typeof value !== "function" && value != null) {
        if (bindsAsAttribute(name, isSVG)) inflated.setAttribute(name, value as string)
        else (inflated as any)[name] = value
      } else if (value != null) {
        if (bindsAsAttribute(name, isSVG)) WebInflator.subscribeAttribute(inflated, name, value)
        // Form-control values bind two-way in `bindFormControls`; a second one-way binding would feed back forever.
        else if (FORM_VALUE_PROPS.has(name) === false || FORM_CONTROLS.has(type) === false) WebInflator.subscribeProperty(name, value, inflated)
      }
    }

    this.bindFormControls(type, props, inflated)
    this.bindCustomAttributes(props, inflated)

    if (mountGuard !== null) mountGuard.immediate = immediate
    return mountGuard
  }

  protected bindClassName(cls: unknown, node: Element, isSVG: boolean): void {
    if (typeof cls !== "object") {
      if (isSVG) node.setAttribute("class", String(cls))
      else node.className = String(cls)
    } else if (isSVG) {
      WebInflator.subscribeAttribute(node, "class", cls)
    } else {
      WebInflator.subscribeProperty("className", cls, node)
    }
  }

  protected bindStyle(style: unknown, element: CSSStyleDeclaration, owner: object = element): void {
    if (isRecord(style)) {
      for (const property in style) {
        if (property.startsWith("--")) WebInflator.subscribeCustomProperty(element, property, style[property], owner)
        else WebInflator.subscribeStyleProperty(element, property, style[property], owner)
      }
      return
    }
    WebInflator.subscribeCssText(element, style, owner)
  }

  private static subscribeCssText(style: CSSStyleDeclaration, source: unknown, owner: object): void {
    WebInflator.subscribe(source, value => { style.cssText = value as string }, owner, "style")
  }

  private static subscribeCustomProperty(style: CSSStyleDeclaration, property: string, source: unknown, owner: object): void {
    WebInflator.subscribe(source, value => style.setProperty(property, value as string), owner, styleKey(property))
  }

  private static subscribeStyleProperty(style: CSSStyleDeclaration, property: string, source: unknown, owner: object): void {
    if (source == null) return
    if (typeof source !== "object" && typeof source !== "function") {
      (style as any)[property] = source
      return
    }
    WebInflator.subscribe(source, value => { (style as any)[property] = value }, owner, styleKey(property))
  }

  protected bindNodeAria(aria: Record<string, unknown>, node: Element): void {
    for (const key in aria) {
      WebInflator.subscribeProperty(key, aria[key], node)
    }
  }

  protected bindFormControls(type: string, props: Record<string, any> | null | undefined, node: Element): void {
    if (props == null) return

    if (type === "input") {
      if (props.type != null) WebInflator.subscribeProperty("type", props.type, node)
      if (props.valueAsDate != null) WebInflator.bindFormControl(node, "valueAsDate", props.valueAsDate, "input")
      if (props.valueAsNumber != null) WebInflator.bindFormControl(node, "valueAsNumber", props.valueAsNumber, "input")
      if (props.value != null) WebInflator.bindFormControl(node, "value", props.value, "input")
    } else if (type === "textarea") {
      if (props.value != null) WebInflator.bindFormControl(node, "value", props.value, "input")
    } else if (type === "select") {
      if (props.value != null) WebInflator.bindFormControl(node, "value", props.value, "change")
    }
  }

  private static bindFormControl(node: Element, key: string, value: unknown, event: string): void {
    const subscription = WebNodeBinding.dualSignalBind(node, key, value, event)
    if (subscription != null) WebInflator.trackSubscription(node, "bind:" + key, subscription)
  }

  private bindContext: { props: {}, key: string, value: unknown, bind: any } | null = null
  protected bindCustomAttributes(props: Record<string, any>, node: Element): void {
    const attributes = this.ownJsxAttributes ?? this.inheritedJsxAttributes
    if (attributes === null || attributes.size === 0) return
    this.applyCustomAttributes(attributes, props, node)
  }

  private applyCustomAttributes(attributes: CustomAttributesMap, props: Record<string, any>, node: Element): void {
    const bind = (key: string, value: unknown) => {
      WebInflator.subscribeProperty(key, value, node)
    }
    const context = this.bindContext ??= { props: {}, key: "", value: null, bind: null }

    for (const [key, attributeSetup] of attributes) {
      if (key in props === false) continue

      context.bind = bind
      context.props = props
      context.key = key
      context.value = props[key]
      attributeSetup(context as never)
    }
  }

  static final: FinalizationRegistry<Disposal> = new FinalizationRegistry<Disposal>(disposal => disposal.abort())

  public inflateComponent(factory: Function, props?: any): Node | InsertionGroup | null {
    if (this.flags.skipAsync) {
      if (factory instanceof AsyncFunction.constructor) return null
      if (factory instanceof AsyncGeneratorFunction.constructor) return null
    }
    // If arrow function, simplify inflation.
    if (factory.prototype == null && factory instanceof AsyncFunction.constructor === false) {
      return this.inflate(factory(props))
    }

    const mounted = WebInflator.mountGuardOf(props)
    const component = this.instantiate(factory, props, mounted)
    if (component === undefined) return new InsertionGroup
    if (component === null) return this.inflate(this.takeDirectView()) as Node | null

    const initial = component.inflate(component.current)
    // The group is the component's stable handle: consumers keep it across view swaps.
    const componentGroup = new InsertionGroup
    WebInflator.mountComponent(component, initial, mounted, componentGroup, null)
    return componentGroup
  }

  /**
   * Inflates a class component straight into `parent`, whose position is final — static JSX children.
   * The view lives in a `ComponentRegion` instead of an `InsertionGroup`: nobody can hold a handle
   * to it, so it skips the custom element, the connect-and-unwrap and the ordered list.
   * @returns false when the component is not eligible — the caller takes the regular path.
   */
  private inflateComponentInto(parent: ParentNode & Node, factory: Function, props?: any): boolean {
    // Arrow components have no handle to save; async ones keep their own path.
    if (factory.prototype == null) return false
    if (factory instanceof AsyncFunction.constructor || factory instanceof AsyncGeneratorFunction.constructor) return false

    const mounted = WebInflator.mountGuardOf(props)
    const component = this.instantiate(factory, props, mounted)
    if (component === undefined) return true
    if (component === null) {
      const child = this.inflate(this.takeDirectView()) as Node | null
      if (child != null) WebInflator.place(parent, child)
      return true
    }

    const initial = component.inflate(component.current)
    WebInflator.mountComponent(component, initial, mounted, null, parent)
    return true
  }

  private directView: unknown = null

  private takeDirectView(): unknown {
    const view = this.directView
    this.directView = null
    return view
  }

  private instantiate(factory: Function, props: any, mounted: unknown): ProtonComponent | null | undefined {
    let component: ProtonComponent | null = null
    try {
      if (mounted === null && usesThis(factory) === false) {
        const view = factory.call(undefined, props)
        if (view != null && typeof view !== "function" && view instanceof Promise === false && view.constructor !== AsyncGeneratorPrototype) {
          this.directView = view
          return null
        }
        component = new ProtonComponent(this, this.component)
        component.init(view)
        return component
      }

      component = new ProtonComponent(this, this.component)
      component.init(factory.call(component, props))
      return component
    } catch (thrown) {
      if (component !== null) component.tree.caught(thrown)
      else this.component?.tree.caught(thrown)
      console.error(thrown)
      return undefined
    }
  }

  private static mountGuardOf(props: any): any {
    return MountGuard.ofMounted(props?.mounted)
  }

  /** Keeps the component's current view in its position — across view swaps and `mounted` changes. */
  private static mountComponent(component: ProtonComponent, initial: unknown, mounted: any, sink: InsertionGroup | ComponentRegion | null, parent: (ParentNode & Node) | null): void {
    const mountState = mounted == null || MountGuard.truthy(mounted) === false
    const direct = mountState && initial instanceof Node && initial instanceof DocumentFragment === false

    component.mounted = mounted
    component.mountState = mountState
    component.shown = initial

    if (sink === null) {
      if (direct && mounted == null && component.hasView === false) {
        component.parentNode = parent
        component.node = initial
        WebInflator.place(parent!, initial as Node)
      } else {
        sink = new ComponentRegion(parent!)
      }
    }
    if (sink !== null) {
      component.sink = sink
      if (direct) sink.appendChild(initial as Node)
      else WebInflator.showView(component, initial)
    }

    if (initial instanceof Node) {
      const first = firstNodeOf(initial) as Node & { $tamaComponent?: ProtonComponent | null }
      component.anchored = first.$tamaComponent ?? null
      first.$tamaComponent = component
    }

    const disposal = component.existingDisposal
    if (disposal !== null) WEB_COMPONENT_HOST.disposalCreated(component, disposal)
    if (component.hasView) WEB_COMPONENT_HOST.viewCreated(component)
    component.host = WEB_COMPONENT_HOST

    // The view can swap at runtime and bind new nodes outside any list record's tracking
    // window — an enclosing record must release through the subtree walk, like a live list.
    noteNestedLiveList()

    if (mounted != null) WebInflator.subscribeMounted(component, mounted)
  }

  private static sinkOf(component: ProtonComponent): InsertionGroup | ComponentRegion {
    let sink = component.sink as InsertionGroup | ComponentRegion | null
    if (sink === null) {
      const region = new ComponentRegion(component.parentNode as ParentNode)
      region.adopt(component.node as Node)
      sink = component.sink = region
    }
    return sink
  }

  private static showView(component: ProtonComponent, view: unknown): void {
    const sink = WebInflator.sinkOf(component)
    if (component.mountState === false) {
      sink.replaceChildren()
      return
    }
    if (view == null) sink.replaceChildren()
    if (view instanceof Node) sink.replaceChildren(view)
  }

  /** @internal */
  static subscribeView(component: ProtonComponent): void {
    const view = component.view
    view.subscribe(next => {
      const inflated = component.inflate(next)
      component.shown = inflated

      const schedule = (component.origin as WebInflator).flags.viewScheduler
      if (schedule == null) {
        WebInflator.showView(component, inflated)
        return
      }

      if (component.scheduled) return
      component.scheduled = true
      schedule(() => {
        component.scheduled = false
        WebInflator.showView(component, component.shown)
      })
    })
  }

  private static subscribeMounted(component: ProtonComponent, mounted: any): void {
    mounted.subscribe(() => {
      const newState = Boolean(mounted.valid(mounted.get?.() ?? mounted.valueOf()))
      if (newState === component.mountState) return
      component.mountState = newState
      WebInflator.showView(component, component.shown)
    })
  }

  protected bindEventListeners(listeners: unknown, element: Element): void {
    if (listeners == null) return

    if (Array.isArray(listeners)) {
      for (let index = 0; index < listeners.length; index++) this.bindEventListeners(listeners[index], element)
      return
    }

    if (isRecord(listeners) === false) return

    for (const event in listeners) WebInflator.bindEventValue(event, listeners[event], element)
  }

  private static bindEventValue(event: string, value: unknown, element: Element): void {
    if (value == null) return

    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index++) WebInflator.bindEventValue(event, value[index], element)
      return
    }

    if (WebInflator.isEventListener(value)) WebInflator.bindEvent(event, value, element)
  }

  private static bindEvent(event: string, handler: EventListenerOrEventListenerObject, element: Element): void {
    if (DELEGATED_EVENTS.has(event)) {
      ensureDelegation(element.ownerDocument)
      let ev = (element as any).$EV
      if (ev == null) {
        ev = {}
        ; (element as any).$EV = ev
      }
      const callback = typeof handler === "function" ? handler : WebInflator.listenerOf(handler)
      const existing: CallbackList<Event> | ((event: Event) => void) | undefined = ev[event]
      if (existing == null) {
        ev[event] = callback
        return
      }
      if (typeof existing === "function") {
        const handlers = new CallbackList<Event>()
        handlers.add(existing)
        handlers.add(callback)
        ev[event] = handlers
        return
      }
      existing.add(callback)
      return
    }

    element.addEventListener(event, handler)
    WebInflator.trackSubscription(element, "on:" + event, WebInflator.listenerRemoval(event, handler, element))
  }

  private static listenerOf(handler: EventListenerObject): (event: Event) => void {
    return event => handler.handleEvent(event)
  }

  private static listenerRemoval(event: string, handler: EventListenerOrEventListenerObject, element: Element): { unsubscribe(): void } {
    return { unsubscribe: () => element.removeEventListener(event, handler) }
  }

  /** Removes every event handler bound from `listeners` on `element` — delegated and native. */
  static unbindEventListeners(listeners: unknown, element: Element): void {
    if (listeners == null) return

    if (Array.isArray(listeners)) {
      for (let index = 0; index < listeners.length; index++) WebInflator.unbindEventListeners(listeners[index], element)
      return
    }

    if (isRecord(listeners) === false) return

    for (const event in listeners) {
      if (WebInflator.hasEventListener(listeners[event]) === false) continue
      if (DELEGATED_EVENTS.has(event)) {
        const ev = (element as any).$EV
        if (ev != null) ev[event] = undefined
      } else {
        WebInflator.unbind(element, "on:" + event)
      }
    }
  }

  private static hasEventListener(value: unknown): boolean {
    if (value == null) return false
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index++) if (WebInflator.hasEventListener(value[index])) return true
      return false
    }
    return WebInflator.isEventListener(value)
  }

  private static isEventListener(value: unknown): value is EventListenerOrEventListenerObject {
    if (typeof value === "function") return true

    if (value instanceof Object && "handleEvent" in value && typeof (value as EventListenerObject).handleEvent === "function") {
      return true
    }

    return false
  }

  private static trackSubscription(target: object, key: PropertyKey, sub: { unsubscribe(): void }) {
    subscriptions.track(target, key, sub)
  }

  /** Releases every subscription bound to `key` on `target` — the next bind of that key starts clean. */
  static unbind(target: object, key: PropertyKey): void {
    subscriptions.release(target, key)
  }

  /** Releases every subscription bound to `target` and forgets it. Call when the node leaves the document for good. */
  static dispose(target: object): void {
    subscriptions.dispose(target)
  }

  /**
   * Binds a property. With `replace`, an existing binding under the same key is released in one step — the patch-path rebind.
   */
  static subscribeProperty(key: keyof never, source: unknown, target: unknown, replace = false): void {
    if (source == null) return
    if (typeof source !== "object" && typeof source !== "function") {
      (target as any)[key] = source
      return
    }
    const reuse = replace ? subscriptions.reusable(target as object, key, BINDING_PROPERTY) : null
    WebInflator.subscribe(source, reuse ?? propertySetter(target, key), target as object, key, replace, BINDING_PROPERTY)
  }

  /**
   * Binds an attribute. With `replace`, an existing binding under the same key is released in one step — the patch-path rebind.
   */
  static subscribeAttribute(target: Element, key: string, value: unknown, replace = false): void {
    if (value == null) return
    if (typeof value !== "object" && typeof value !== "function") {
      target.setAttribute(key, value as string)
      return
    }
    const reuse = replace ? subscriptions.reusable(target, key, BINDING_ATTRIBUTE) : null
    WebInflator.subscribe(value, reuse ?? attributeSetter(target, key), target, key, replace, BINDING_ATTRIBUTE)
  }

  /** @internal */
  protected static subscribe(source: unknown, callback: (value: unknown) => void, target?: object, key?: PropertyKey, replace = false, kind = 0): { unsubscribe(): void } | void {
    if (source == null) return
    if (typeof source !== "object" && typeof source !== "function") {
      callback(source)
      return
    }
    const unsub = State.subscribeImmediate(source, callback)
    if (unsub != null && target != null && key != null) {
      if (replace) subscriptions.replace(target, key, unsub, kind === 0 ? null : callback, kind)
      else subscriptions.track(target, key, unsub, kind === 0 ? null : callback, kind)
    }
    return unsub
  }

  // ---- List reconciliation (implements `ListInflation` for `ListReconciler`) ----

  /** @internal */
  public inflateListItem(item: unknown, archetypes: ListArchetypes, record: ListRecord): boolean {
    // Arrow components are evaluated here, once — their result is what gets inflated and patched.
    const descriptor = unwrapArrowComponents(item)
    const shape = shapeOfDescriptor(descriptor)

    // Same-shape items after the first: clone the inert archetype snapshot and
    // rebind the differences — no element creation, no static-prop walks.
    let archetype: ListArchetype | undefined
    if (shape !== 0) {
      archetype = archetypes.get(shape)
      if (archetype !== undefined) {
        const clone = archetype.node.cloneNode(true)
        // Restored, not reset: a nested list can inflate its own items mid-patch.
        const wasPatchingClone = this.patchingClone
        this.patchingClone = true
        try {
          if (this.patchNestedNode(clone, archetype.descriptor, descriptor)) {
            record.node = clone
            record.descriptor = descriptor
            return true
          }
        } finally {
          this.patchingClone = wasPatchingClone
        }
      }
    }

    const node = this.inflateUncached(descriptor)
    if (node == null) return false

    // The archetype is an inert detached snapshot of the first item of its shape:
    // cloned for structure, never bound, never displayed.
    if (shape !== 0 && archetype === undefined) {
      archetypes.set(shape, { descriptor, node: node.cloneNode(true) })
    }

    record.node = node
    record.descriptor = descriptor
    return true
  }

  /** @internal */
  public patchListItem(record: ListRecord, item: unknown): boolean {
    const node = record.node
    if (node == null) return false

    const old = record.descriptor
    const descriptor = unwrapArrowComponents(item)

    if (patchable(old, descriptor) && this.patchNestedNode(node, old, descriptor)) {
      record.descriptor = descriptor
      return true
    }
    return false
  }

  /**
   * Set while a fresh archetype clone is patched. `cloneNode` copies attributes but no bindings
   * (subscriptions, listeners, properties), so a value equal to the archetype's is only
   * "already there" when it is a primitive the snapshot carries — see `unchanged`.
   */
  private patchingClone = false

  /**
   * Whether patching can skip `value` because the node already reflects `oldValue`.
   * Live nodes: identity. Fresh clones: only primitives (and nullish) — plus, with `asProperty`,
   * not even those, since property-bound primitives are not part of the cloned snapshot.
   */
  private unchanged(value: unknown, oldValue: unknown, asProperty: boolean = false): boolean {
    if (value !== oldValue) return false
    if (this.patchingClone === false || value == null) return true
    if (asProperty) return false
    return typeof value !== "object" && typeof value !== "function"
  }

  private release(target: object, key: PropertyKey): void {
    if (this.patchingClone === false) subscriptions.release(target, key)
  }

  /** Inflates with the JSX cache disabled — list items must never share cached nodes across positions. */
  private inflateUncached(item: unknown): Node | null {
    const cacheWasDisabled = this.flags.disableJSXCache
    this.flags.disableJSXCache = true
    try {
      return this.inflate(item) as Node | null
    } finally {
      this.flags.disableJSXCache = cacheWasDisabled
    }
  }

  /**
   * Patches `node` — rendered from `oldItem` — in place against an already
   * unwrapped `newDescriptor`. Returns false when the position must be rebuilt.
   */
  private patchNestedNode(node: Node, oldItem: unknown, newDescriptor: unknown): boolean {
    if (this.unchanged(newDescriptor, oldItem)) return true
    if (newDescriptor == null || oldItem == null) return false

    if (isJSX(newDescriptor)) {
      if (typeof newDescriptor.type !== "string") return false

      // Patch only a known old intrinsic of the same tag. Any other old item rendered a node this
      // row does not own — a user's raw node, or one an observable replaces on its own — rebuild.
      if (isJSX(oldItem) === false) return false
      if (typeof (oldItem as JSX.Element).type !== "string" || (oldItem as JSX.Element).type !== newDescriptor.type) return false
      return this.patchIntrinsic(node as Element, oldItem as JSX.Element, newDescriptor)
    }

    if (node instanceof Text === false || isJSX(oldItem)) return false
    return this.patchTextNode(node, oldItem, newDescriptor)
  }

  /** Patches a text node from a primitive or observable source. */
  private patchTextNode(node: Text, oldItem: unknown, newItem: unknown): boolean {
    if (typeof newItem !== "object" && typeof newItem !== "function") {
      if (typeof oldItem === "object" || typeof oldItem === "function") this.release(node, "nodeValue")
      node.nodeValue = newItem as string
      return true
    }

    if (this.unchanged(newItem, oldItem) === false) {
      WebInflator.subscribe(newItem, value => { node.nodeValue = String(value ?? "") }, node, "nodeValue", this.patchingClone === false)
    }
    return true
  }

  /**
   * Patches an existing element against a same-type intrinsic descriptor:
   * only changed props are rebound, children are reconciled recursively.
   */
  private patchIntrinsic(element: Element, oldJsx: JSX.Element, newJsx: JSX.Element): boolean {
    const type = newJsx.type as string
    const oldProps = (oldJsx.props ?? {}) as Record<string, any>
    const newProps = (newJsx.props ?? {}) as Record<string, any>

    // Mount guards and form controls carry state that cannot be patched in place.
    if ("mounted" in newProps || "mounted" in oldProps) return false
    if (type === "input" || type === "textarea" || type === "select") {
      if (oldProps.value !== newProps.value || oldProps.type !== newProps.type
        || oldProps.valueAsDate !== newProps.valueAsDate || oldProps.valueAsNumber !== newProps.valueAsNumber) return false
    }

    const isSVG = NAMESPACE_SVG.has(type)

    for (const key in newProps) {
      if (key === "children" || key === "ns") continue
      const value = newProps[key]
      const oldValue = oldProps[key]
      const name = normalizeAttributeName(key, isSVG)

      if (MountGuard.is(value) || MountGuard.is(oldValue)) return false

      if (name === "ref") {
        if (value != null && this.unchanged(value, oldValue) === false) ProtonRef.resolve(value, element)
        continue
      }
      if (name === "className" || name === "class") {
        if (this.unchanged(value, oldValue) === false) {
          this.release(element, name)
          if (value != null) this.bindClassName(value, element, isSVG)
        }
        continue
      }
      if (name === "style") {
        if (this.unchanged(value, oldValue) === false) {
          if (this.patchingClone === false) this.unbindStyle(element, oldValue)
          if (value != null) this.bindStyle(value, element.style, element)
        }
        continue
      }
      if (name === "on") {
        if (this.unchanged(value, oldValue) === false) {
          if (this.patchingClone === false) WebInflator.unbindEventListeners(oldValue, element)
          this.bindEventListeners(value, element)
        }
        continue
      }
      if (name === "aria") {
        if (this.unchanged(value, oldValue) === false) {
          if (isRecord(oldValue)) for (const ariaKey in oldValue) this.release(element, ariaKey)
          if (isRecord(value)) this.bindNodeAria(value, element)
        }
        continue
      }

      if (this.unchanged(value, oldValue, bindsAsAttribute(name, isSVG) === false)) continue

      // Unknown props — bind as attribute or property, mirroring `bindIntrinsicProps`.
      // Observable binds replace the prior entry under the same key in one step.
      if (typeof value !== "object" && typeof value !== "function" && value != null) {
        this.release(element, name)
        if (bindsAsAttribute(name, isSVG)) element.setAttribute(name, value as string)
        else (element as any)[name] = value
      } else if (value != null) {
        if (bindsAsAttribute(name, isSVG)) WebInflator.subscribeAttribute(element, name, value, this.patchingClone === false)
        else WebInflator.subscribeProperty(name, value, element, this.patchingClone === false)
      } else {
        this.clearProp(element, name, isSVG)
      }
    }

    // Props that were present before but are gone now — release their bindings.
    for (const key in oldProps) {
      if (key === "children" || key === "ns") continue
      const oldValue = oldProps[key]
      if (key in newProps) continue
      const name = normalizeAttributeName(key, isSVG)
      if (hasNormalizedKey(newProps, name, isSVG)) continue

      if (name === "ref") continue
      if (name === "className" || name === "class") {
        this.release(element, name)
        element.removeAttribute("class")
        continue
      }
      if (name === "style") {
        if (this.patchingClone === false) this.unbindStyle(element, oldValue)
        element.removeAttribute("style")
        continue
      }
      if (name === "on") {
        if (this.patchingClone === false) WebInflator.unbindEventListeners(oldValue, element)
        continue
      }
      if (name === "aria") {
        if (isRecord(oldValue)) for (const ariaKey in oldValue) this.release(element, ariaKey)
        continue
      }

      this.clearProp(element, name, isSVG)
    }

    return this.patchChildren(element, oldJsx, newJsx)
  }

  /** Drops a plain prop that is gone or nullish now — its binding and what it left on the element. */
  private clearProp(element: Element, name: string, isSVG: boolean): void {
    this.release(element, name)
    if (bindsAsAttribute(name, isSVG)) {
      element.removeAttribute(name)
      return
    }
    // A property bind reflects back into an attribute (`disabled`, `checked`, …), and
    // a cloned archetype node is snapshotted with the first item's attributes. Dropping
    // the binding alone leaves both behind, so a sibling that never declared the prop —
    // patched onto the same clone — would keep the archetype's stale value.
    try {
      element.removeAttribute(attributeNameForProperty(name, isSVG))
      delete (element as any)[name]
    } catch { /* ignore invalid or non-configurable keys */ }
  }

  /** Releases the style bindings a previous `style` prop value created. */
  private unbindStyle(element: Element, oldValue: unknown): void {
    if (isRecord(oldValue)) {
      for (const property in oldValue) {
        WebInflator.unbind(element, styleKey(property))
      }
      return
    }
    WebInflator.unbind(element, "style")
  }

  /** Reconciles the children of an element being patched in place. */
  private patchChildren(element: Element, oldJsx: JSX.Element, newJsx: JSX.Element): boolean {
    const oldType = oldJsx.childrenType ?? ChildrenType.None
    const newType = newJsx.childrenType ?? ChildrenType.None

    if (oldType !== newType) {
      const bothText = (oldType === ChildrenType.Primitive || oldType === ChildrenType.ObservableText)
        && (newType === ChildrenType.Primitive || newType === ChildrenType.ObservableText)
      if (bothText === false) return false
    }

    switch (newType) {
      case ChildrenType.None:
        return oldType === ChildrenType.None

      case ChildrenType.Primitive:
      case ChildrenType.ObservableText: {
        const text = newJsx.props?.children
        if (this.unchanged(text, oldJsx.props?.children)) return true

        if (typeof text !== "object" && typeof text !== "function") this.release(element, "textContent")
        this.bindSoleChild(element, text, this.patchingClone === false)
        return true
      }

      case ChildrenType.ArrayStatic:
      case ChildrenType.ArrayReactive:
        return this.patchChildrenArray(element, oldJsx, newJsx)

      case ChildrenType.ObservableIterable:
        // An inner subscribable list keeps its own reconciler and its rows; a changed source is followed in place.
        return newJsx.props!.children === oldJsx.props!.children || this.relist(element, newJsx.props!.children)

      case ChildrenType.VNode: {
        const newChild = newJsx.props?.children
        const oldChild = oldJsx.props?.children
        if (this.unchanged(newChild, oldChild)) return true

        const childNode = element.firstChild
        if (childNode == null) return false

        return this.patchNestedNode(childNode, oldChild, unwrapArrowComponents(newChild))
      }
    }
  }

  /** Reconciles array children positionally — the record algorithm, one level down. */
  private patchChildrenArray(element: Element, oldJsx: JSX.Element, newJsx: JSX.Element): boolean {
    const newChildren = newJsx.props!.children as unknown[]
    const oldChildren = oldJsx.props!.children as unknown[]

    if (this.unchanged(newChildren, oldChildren)) return true
    if (Array.isArray(newChildren) === false || Array.isArray(oldChildren) === false) {
      return Array.isArray(newChildren) === false && Array.isArray(oldChildren) === false && this.relist(element, newChildren)
    }

    // Nullish children inflate to nothing, breaking child-node alignment — rebuild instead.
    for (let index = 0; index < oldChildren.length; index++) if (oldChildren[index] == null) return false
    for (let index = 0; index < newChildren.length; index++) if (newChildren[index] == null) return false

    if (liveListIndex(newChildren) !== NO_LIVE_LIST) return this.patchAroundLiveList(element, oldChildren, newChildren)

    const common = Math.min(oldChildren.length, newChildren.length)

    let child = element.firstChild
    for (let index = 0; index < common; index++) {
      if (child == null) return false

      const next = index + 1 < oldChildren.length ? child.nextSibling : null
      const descriptor = unwrapArrowComponents(newChildren[index])
      if (this.patchNestedNode(child, oldChildren[index], descriptor) === false) return false
      child = next
    }

    // Shed the extra old children.
    for (let index = common; index < oldChildren.length && child != null; index++) {
      const next = child.nextSibling
      ListReconciler.destroyNode(child)
      child = next
    }

    // Append the extra new children.
    if (newChildren.length > common) {
      for (let index = common; index < newChildren.length; index++) {
        const node = this.inflateUncached(unwrapArrowComponents(newChildren[index]))
        if (node != null) WebInflator.place(element, node)
      }
    }

    return true
  }
  /**
   * Patches children around the one live list among them: the children before it map to nodes from
   * the start, the ones after it from the end, and the list owns whatever lies in between. The list
   * itself stays as it is, or follows a new source in place. `patchable` guarantees the same layout.
   */
  private patchAroundLiveList(element: Element, oldChildren: unknown[], newChildren: unknown[]): boolean {
    const at = liveListIndex(newChildren)
    if (at < 0 || newChildren.length !== oldChildren.length || liveListIndex(oldChildren) !== at) return false

    let child = element.firstChild
    for (let index = 0; index < at; index++) {
      if (child == null) return false
      const next = child.nextSibling
      if (this.patchNestedNode(child, oldChildren[index], unwrapArrowComponents(newChildren[index])) === false) return false
      child = next
    }

    child = element.lastChild
    for (let index = newChildren.length - 1; index > at; index--) {
      if (child == null) return false
      const previous = child.previousSibling
      if (this.patchNestedNode(child, oldChildren[index], unwrapArrowComponents(newChildren[index])) === false) return false
      child = previous
    }

    return newChildren[at] === oldChildren[at] || this.relist(element, newChildren[at])
  }


}

class ShapeNode {
  readonly id: number = ++shapeCount
  next: Map<string | number, ShapeNode> | null = null
}

let shapeCount = 0
const SHAPE_ROOT = new ShapeNode
const SHAPE_TEXT = new ShapeNode().id
const SHAPE_END = -1

function shapeStep(node: ShapeNode, key: string | number): ShapeNode {
  let next = node.next?.get(key)
  if (next === undefined) {
    next = new ShapeNode
    ; (node.next ??= new Map).set(key, next)
  }
  return next
}

/**
 * Structural shape of a list-item descriptor — the tag, children shape and
 * child shapes, ignoring prop values — as the id of a node in a global trie.
 * Two descriptors with the same shape are clone-compatible: an archetype of one
 * can be cloned and rebound for the other. Non-intrinsic roots, fragments, and
 * live inner lists (subscribable children sources) have shape 0 — they are never cloned.
 */
function shapeOfDescriptor(descriptor: unknown): number {
  if (isJSX(descriptor) === false) return typeof descriptor === "object" || typeof descriptor === "function" ? 0 : SHAPE_TEXT
  const jsx = descriptor as JSX.Element

  if (typeof jsx.type !== "string") return 0

  const childrenType = jsx.childrenType ?? ChildrenType.None
  let node = shapeStep(shapeStep(SHAPE_ROOT, jsx.type), childrenType)

  switch (childrenType) {
    case ChildrenType.None:
    case ChildrenType.Primitive:
    case ChildrenType.ObservableText:
      return node.id
    case ChildrenType.VNode: {
      const child = shapeOfDescriptor(jsx.props?.children)
      return child === 0 ? 0 : shapeStep(node, child).id
    }
    case ChildrenType.ArrayStatic:
    case ChildrenType.ArrayReactive: {
      const children = jsx.props?.children as unknown[]
      if (Array.isArray(children) === false) return 0
      for (let index = 0; index < children.length; index++) {
        const child = shapeOfDescriptor(children[index])
        if (child === 0) return 0
        node = shapeStep(node, child)
      }
      return shapeStep(node, SHAPE_END).id
    }
    case ChildrenType.ObservableIterable:
      return 0
  }
  return 0
}

const NO_PROPS: Record<string, any> = {}

function patchable(oldItem: unknown, next: unknown): boolean {
  if (next === oldItem) return true
  if (next == null || oldItem == null) return false
  if (isJSX(next) === false) return isJSX(oldItem) === false

  const newJsx = next as JSX.Element
  if (typeof newJsx.type !== "string") return false
  if (isJSX(oldItem) === false) return false

  const oldJsx = oldItem as JSX.Element
  if (oldJsx.type !== newJsx.type) return false

  const oldProps = (oldJsx.props ?? NO_PROPS) as Record<string, any>
  const newProps = (newJsx.props ?? NO_PROPS) as Record<string, any>
  if ("mounted" in newProps || "mounted" in oldProps) return false

  const oldType = oldJsx.childrenType ?? ChildrenType.None
  const newType = newJsx.childrenType ?? ChildrenType.None
  if (oldType !== newType) {
    return (oldType === ChildrenType.Primitive || oldType === ChildrenType.ObservableText)
      && (newType === ChildrenType.Primitive || newType === ChildrenType.ObservableText)
  }

  const oldChildren = oldProps.children
  const newChildren = newProps.children
  switch (newType) {
    case ChildrenType.ObservableIterable:
      return true
    case ChildrenType.VNode:
      if (newChildren === oldChildren || isComponentElement(newChildren)) return true
      return patchable(oldChildren, newChildren)
    case ChildrenType.ArrayStatic:
    case ChildrenType.ArrayReactive: {
      if (newChildren === oldChildren) return true
      if (Array.isArray(newChildren) === false || Array.isArray(oldChildren) === false) return Array.isArray(newChildren) === Array.isArray(oldChildren)
      // Positional patching maps one child to one node. A live list spans any number of them, so it is
      // patchable only as the single list, at the same index among the same number of children.
      const listAt = liveListIndex(newChildren)
      if (listAt !== NO_LIVE_LIST) {
        if (listAt === MANY_LIVE_LISTS || newChildren.length !== oldChildren.length || liveListIndex(oldChildren) !== listAt) return false
      }
      const common = Math.min(oldChildren.length, newChildren.length)
      for (let index = 0; index < common; index++) {
        const child = newChildren[index]
        if (index === listAt || isComponentElement(child)) continue
        if (patchable(oldChildren[index], child) === false) return false
      }
      return true
    }
  }
  return true
}

const NO_LIVE_LIST = -1
const MANY_LIVE_LISTS = -2

/** Index of the only live list among `children`, `NO_LIVE_LIST`, or `MANY_LIVE_LISTS`. */
function liveListIndex(children: readonly unknown[]): number {
  let found = NO_LIVE_LIST
  for (let index = 0; index < children.length; index++) {
    if (isLiveList(children[index]) === false) continue
    if (found !== NO_LIVE_LIST) return MANY_LIVE_LISTS
    found = index
  }
  return found
}

/** An observable whose value is a collection — rendered as a reconciled list of nodes. */
function isLiveList(value: unknown): boolean {
  if (value == null || typeof value !== "object" || typeof (value as { subscribe?: unknown }).subscribe !== "function") return false
  const get = (value as { get?: () => unknown }).get
  return isIterable(typeof get === "function" ? get.call(value) : value)
}

function isComponentElement(value: unknown): boolean {
  return isJSX(value) && typeof (value as JSX.Element).type === "function"
}

const BINDING_PROPERTY = 1
const BINDING_ATTRIBUTE = 2

function propertySetter(target: unknown, key: keyof never): (value: unknown) => void {
  return value => { (target as any)[key] = value }
}

function attributeSetter(target: Element, key: string): (value: unknown) => void {
  return value => {
    if (value != null) target.setAttribute(key, value as string)
    else target.removeAttribute(key)
  }
}

const LIST_BINDING = "$list"

class ListBinding {
  private subscription: { unsubscribe?(): void } | null = null
  private readonly update: (source: IteratorObject<unknown>) => void

  constructor(inflator: WebInflator, private readonly reconciler: ListReconciler, owner: ProtonComponent | undefined) {
    this.update = source => {
      const outer = inflator.component
      inflator.component = owner
      try {
        reconciler.reconcile(toItems(source))
      } finally {
        inflator.component = outer
      }
    }
  }

  follow(source: Observable<IteratorObject<unknown>>): void {
    const previous = this.subscription
    if (previous !== null) {
      this.subscription = null
      previous.unsubscribe?.()
      this.update(iterableOf(source))
    }
    this.subscription = source.subscribe(this.update) as { unsubscribe?(): void } | undefined ?? null
  }

  unsubscribe(): void {
    this.subscription?.unsubscribe?.()
    this.subscription = null
    this.reconciler.release()
  }
}

function hasNormalizedKey(props: Record<string, any>, name: string, isSVG: boolean): boolean {
  for (const key in props) if (normalizeAttributeName(key, isSVG) === name) return true
  return false
}

const WEB_COMPONENT_HOST: ComponentHost = {
  viewCreated: component => WebInflator.subscribeView(component),
  disposalCreated(component, disposal) {
    const target = (component.sink ?? component.node) as object | null
    if (target !== null) WebInflator.final.register(target, disposal) // Last-resort safety net.

    // Deterministic disposal: tie the abort to a node the release walk visits when the component leaves —
    // its group handle, or else the final parent element its view lives in.
    const sink = component.sink
    const owner = sink instanceof InsertionGroup ? sink : sink instanceof ComponentRegion ? sink.parent : component.parentNode
    if (owner != null) subscriptions.track(owner as object, COMPONENT_DISPOSAL, { unsubscribe: () => disposal.abort() })
  },
}

const COMPONENT_DISPOSAL = "$component"

const USES_THIS = "$tamaThis"
const THIS_PATTERN = /\bthis\b/

function usesThis(factory: Function): boolean {
  const known = (factory as { [USES_THIS]?: boolean })[USES_THIS]
  if (known !== undefined) return known
  const uses = THIS_PATTERN.test(Function.prototype.toString.call(factory))
  ; (factory as { [USES_THIS]?: boolean })[USES_THIS] = uses
  return uses
}

const STYLE_KEYS = new Map<string, string>()

function styleKey(property: string): string {
  let key = STYLE_KEYS.get(property)
  if (key === undefined) {
    key = "style:" + property
    STYLE_KEYS.set(property, key)
  }
  return key
}

const FORM_CONTROLS = new Set(["input", "textarea", "select"])
const FORM_VALUE_PROPS = new Set(["value", "valueAsNumber", "valueAsDate"])

function toItems<T>(source: IteratorObject<T>): readonly unknown[] {
  if (Array.isArray(source)) return source
  const get = (source as { get?: unknown }).get
  if (typeof get === "function") {
    const value = get.call(source)
    if (Array.isArray(value)) return value
  }
  return Array.from(source as Iterable<unknown>)
}

/** Evaluates a chain of arrow-function components down to the descriptor they render. */
/** Arrow functions have no `prototype` — but neither do `async function`s, which are components with `this`. */
function isArrow(factory: Function): boolean {
  return factory.prototype == null && factory instanceof AsyncFunction.constructor === false
}

function unwrapArrowComponents(value: unknown): unknown {
  let descriptor = value
  while (isJSX(descriptor) && typeof descriptor.type === "function" && isArrow(descriptor.type as Function)) {
    descriptor = (descriptor.type as Function)((descriptor as JSX.Element).props)
  }
  return descriptor
}

const DELEGATED_EVENTS = new Set([
  "click", "dblclick", "keydown", "keyup", "keypress",
  "mousedown", "mousemove", "mouseup",
  "focusin", "focusout",
  "touchstart", "touchend", "touchmove",
])

/**
 * Walks from the event's origin up to the document, calling delegated handlers like native listeners would:
 * `this` and `currentTarget` are the bound element, `stopPropagation()` stops at the current element, and
 * `stopImmediatePropagation()` also skips its remaining handlers. Events from an open shadow root start at
 * their real origin and continue through the host.
 */
function handleDelegatedEvent(nativeEvent: Event) {
  const origin = nativeEvent.target as Node | null
  let target: Node | null = (origin as Element | null)?.shadowRoot != null ? nativeEvent.composedPath()[0] as Node : origin
  let dispatching: DelegatedDispatch | null = null
  try {
    while (target) {
      const handlers = (target as any).$EV?.[nativeEvent.type]
      if (handlers != null) {
        dispatching ??= new DelegatedDispatch(nativeEvent)
        Object.defineProperty(nativeEvent, "currentTarget", { configurable: true, value: target })
        if (typeof handlers === "function") handlers.call(target, nativeEvent)
        else handlers.dispatchWhile(target, nativeEvent, dispatching.proceed)
        if (dispatching.stopped) break
      }
      if (nativeEvent.cancelBubble) break
      target = target.parentElement ?? ((target.parentNode as ShadowRoot | null)?.host ?? null)
    }
  } finally {
    dispatching?.restore()
  }
}

/** Per-event state of a delegated dispatch — created only once a handler is found. */
class DelegatedDispatch {
  stopped = false
  readonly proceed = (): boolean => this.stopped === false

  constructor(private readonly event: Event) {
    const native = event.stopImmediatePropagation
    const dispatch = this
    // An own property shadows the prototype method for the rest of this dispatch only.
    event.stopImmediatePropagation = function (this: Event) {
      dispatch.stopped = true
      native.call(this)
    }
  }

  restore(): void {
    delete (this.event as { currentTarget?: unknown }).currentTarget
    delete (this.event as { stopImmediatePropagation?: unknown }).stopImmediatePropagation
  }
}

/** Installs event delegation on `document` once, on the first delegated binding — not at import. */
function ensureDelegation(document: Document): void {
  if ((document as { __tama_delegation?: boolean }).__tama_delegation === true) return
  ; (document as { __tama_delegation?: boolean }).__tama_delegation = true

  // Same shape for every node: `$EV` lookups stay monomorphic.
  if (!("$EV" in Node.prototype)) (Node.prototype as any).$EV = undefined
  for (const event of DELEGATED_EVENTS) document.addEventListener(event, handleDelegatedEvent)
}

export default WebInflator
