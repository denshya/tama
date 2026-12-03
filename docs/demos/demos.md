# Demos

Each demo is a complete example. Every page uses the same structure: what it shows, a live panel, the full source, a breakdown, and exercises.

## Start here

- [Counter](./counter.mdx) - `State`, events, and derived text.
- [Temperature Converter](./temperature-converter.mdx) - two inputs, validation, explicit updates.
- [Todo](./todo.mdx) - `StateArray`, per-item state, filters.

## Forms and state

- [Two-way form](./two-way-form.mdx) - every common control bound to state.
- [Form binding lab](./form-binding-lab.mdx) - one-way and two-way binding edge cases.
- [Form validation](./form-validation.mdx) - field errors and async submit.
- [Wizard](./wizard.mdx) - multi-step form, validation, draft.
- [Clock timer](./clock-timer.mdx) - intervals, elapsed time, cleanup.
- [Color mixer](./color-mixer.mdx) - derived color values and CSS variables.
- [Raw observable](./raw-observable.mdx) - a hand-written observable with no state library.
- [State derivation lab](./state-derivation-lab.mdx) - `.to`, `combine`, `$`, `is`.
- [FSM lab](./fsm-lab.mdx) - four small state machines.
- [Guards lab](./guards-lab.mdx) - `mounted`, `Mount.If`, custom guards.
- [Context lab](./context-lab.mdx) - nested providers, overrides, missing context.
- [Theme context](./theme-context.mdx) - tree context and system theme.

## Lists and data

- [List lab](./list-lab.mdx) - reorder, swap, clear, refill, nullish rows.
- [List CRUD](./list-crud.mdx) - filter, sort, select, edit, delete.
- [Table](./table.mdx) - sort, filter, paginate.
- [Search debounce](./search-debounce.mdx) - debounce, cancel, empty state.
- [File upload](./file-upload.mdx) - drag and drop, previews, progress.
- [Virtual list](./virtual-list.mdx) - 10,000 rows with windowing.
- [Reconciler lab](./reconciler-lab.mdx) - 1,000 rows, identity and custom equality.
- [Fine-grained tiles](./fine-grained-tiles.mdx) - one state write, one small patch.
- [Bench playground](./bench-playground.mdx) - benchmark style list operations.
- [DB monitor](./dbmon.mdx) - 500 live rows with granular updates.

## Layout and interaction

- [Tabs](./tabs.mdx) - conditional mount, roving focus, ARIA.
- [Accordion](./accordion.mdx) - disclosure, keyboard, conditional mount.
- [Modal](./modal.mdx) - portal, focus trap, Escape.
- [Toast bus](./toast-bus.mdx) - portal host, timers, pause on hover.
- [Dropdown](./dropdown.mdx) - outside click, keyboard, menu roles.
- [Portal lab](./portal-lab.mdx) - modal, toast, tooltip, dropdown.
- [Fetch states](./fetch-states.mdx) - idle, loading, success, error.
- [Lazy view](./lazy-view.mdx) - loading fallback and retry.
- [Async generator](./async-generator.mdx) - a view that yields loading then data.
- [Switch lab](./switch-lab.mdx) - text, element, fragment, undefined.
- [Dynamic lab](./dynamic-lab.mdx) - swappable widgets and cache keys.
- [Refs lab](./refs-lab.mdx) - focus, scroll, measure, dialog.
- [Undo redo](./undo-redo.mdx) - history stack and coalescing.
- [Inline style lab](./inline-style-lab.mdx) - style objects and CSS variables.
- [SVG and MathML](./svg-mathml.mdx) - reactive SVG and a MathML island.
- [View transitions](./view-transitions.mdx) - list reorder and modal transitions.
- [Event lab](./event-lab.mdx) - delegation, targets, and propagation.

## Differentiators

- [Rootless widgets](./rootless-widgets.mdx) - three independent apps on one page.
- [Run once proof](./run-once-proof.mdx) - render count and DOM mutation count.
- [Any observable](./any-observable.mdx) - `State`, stores, streams, plain objects.
- [SSR island](./ssr-island.mdx) - server HTML plus a targeted client mount.
- [SSR page](./ssr-page.mdx) - serialize a whole page and mount it fresh.
- [SSR lab](./ssr-lab.mdx) - sync, async, escaping, attributes, iterables.
- [Pre-inflate lab](./pre-inflate-lab.mdx) - build views ahead of the swap.
- [Embed static](./embed-static.mdx) - enhance hand-written static HTML.
- [Custom element](./custom-element.mdx) - a shadow DOM host for a Tama view.
- [Web component host](./web-component-host.mdx) - attributes in, events out.
- [Micro frontend](./micro-frontend.mdx) - Tama, plain DOM, and a tiny store.
- [Adapter lab](./adapter-lab.mdx) - canvas, editor, map, 3D scene.
- [Custom adapter](./custom-adapter.mdx) - inflate a plain controller class.
- [Custom attributes lab](./custom-attributes-lab.mdx) - `classMods`, `styleVars`, `label`.
- [Custom JSX attribute](./custom-jsx-attribute.mdx) - `icon` and BEM modifiers.

## Failure and memory

- [Error isolation](./error-isolation.mdx) - sync, async, and subscriber failures.
- [Error boundary](./error-boundary.mdx) - catch a child and show a fallback.
- [Async error lab](./async-error-lab.mdx) - rejected async component and generator.
- [Subscriber error lab](./subscriber-error-lab.mdx) - a throwing subscriber.
- [Disposal lab](./disposal-lab.mdx) - timers, listeners, frames, sockets.
- [Memory leak lab](./memory-leak-lab.mdx) - mount and unmount cycles.

## Canonical apps

- [TodoMVC](./todomvc.mdx) - the full TodoMVC flow.
- [TodoMVC undo](./todomvc-undo.mdx) - history around list mutations.
- [TodoMVC drafts](./todomvc-drafts.mdx) - autosave and recovery.
- [Thinking in React](./thinking-in-react.mdx) - filterable product table.
- [Hacker News](./hacker-news.mdx) - fake async list, detail, comments.

## 7GUIs

- [Flight booker](./7guis-flight-booker.mdx) - date constraints across widgets.
- [Timer](./7guis-timer.mdx) - duration, elapsed time, reset.
- [CRUD](./7guis-crud.mdx) - filter, create, update, delete.
- [Circle drawer](./7guis-circle-drawer.mdx) - canvas, hit testing, undo.
- [Cells](./7guis-cells.mdx) - formula graph and change propagation.

## External playgrounds

- [Circles](https://stackblitz.com/edit/tama-circles)
- [View transitions](https://stackblitz.com/edit/tama-elements-range)

## Older demos

- [View transitions walkthrough](./view-transitions-demo.md)
- [Starter template](https://github.com/denshya/tama/tree/main/demos/new)
