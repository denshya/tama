import { State } from "@denshya/reactive"

const BARS = [0.42, 0.68, 0.55, 0.9, 0.62, 0.78]
const LABELS = ["A", "B", "C", "D", "E", "F"]

// Trusted static markup. Never build this string from user input.
const FORMULA = `
<math display="block">
  <mrow>
    <mi>x</mi>
    <mo>=</mo>
    <mfrac>
      <mrow>
        <mo>-</mo>
        <mi>b</mi>
        <mo>±</mo>
        <msqrt>
          <mrow>
            <msup><mi>b</mi><mn>2</mn></msup>
            <mo>-</mo>
            <mn>4</mn>
            <mi>a</mi>
            <mi>c</mi>
          </mrow>
        </msqrt>
      </mrow>
      <mrow><mn>2</mn><mi>a</mi></mrow>
    </mfrac>
  </mrow>
</math>
`

const Bar = (props: { index: number, ratio: number, level: State<string> }) => {
  const height = props.level.to(value => Math.round(Number(value) * props.ratio))
  const y = height.to(value => 112 - value)
  const x = 24 + props.index * 34

  return (
    <g>
      <rect x={x} y={y} width="24" height={height} rx="4" fill="var(--accent)" opacity="0.85" />
      <text x={x + 12} y="124" textAnchor="middle" fontSize="9" fill="var(--fg-mute)">{LABELS[props.index]}</text>
    </g>
  )
}

export const SvgMathmlDemo = () => {
  const level = new State("70")

  const bindFormula = (node: HTMLDivElement | null) => {
    if (node == null) return
    node.innerHTML = FORMULA
  }

  return (
    <div className="demo-svg-mathml">
      <section className="demo-svg-mathml__panel">
        <h3>Reactive SVG</h3>

        <label className="demo-field">
          <span>Level</span>
          <input type="range" min="10" max="100" value={level} />
          <output className="demo-svg-mathml__readout">{level}</output>
        </label>

        <svg className="demo-svg-mathml__svg" viewBox="0 0 240 132" role="img">
          <title>Reactive bar chart</title>
          <line x1="16" y1="112" x2="224" y2="112" stroke="var(--border-strong)" strokeWidth="1" />
          {BARS.map((ratio, index) => <Bar index={index} ratio={ratio} level={level} />)}
        </svg>
      </section>

      <section className="demo-svg-mathml__panel">
        <h3>Static MathML</h3>
        <div className="demo-svg-mathml__formula" ref={bindFormula} />
        <p className="demo-svg-mathml__note">
          The formula is a static island. A ref writes trusted markup once, and Tama binds nothing inside it.
        </p>
      </section>
    </div>
  )
}
