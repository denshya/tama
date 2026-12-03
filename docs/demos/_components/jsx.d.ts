declare module "*.scss" {
  const content: string
  export default content
}

export {}

declare global {
  namespace JSX {
    interface IntrinsicAttributes {
      /** Runtime alias for `class`; the docs use it consistently. */
      className?: unknown
      /** Shorthand for `aria-label`; the runtime accepts it. */
      ariaLabel?: unknown
      /** DOM property spelling used by the form demos. */
      autoComplete?: unknown
      /** Form property spelling used by the wizard and validation demos. */
      noValidate?: unknown
    }
  }
}
