import { State } from "@denshya/reactive"

function hslToHex(hue: number, saturation: number, lightness: number) {
  const s = saturation / 100
  const l = lightness / 100
  const a = s * Math.min(l, 1 - l)

  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, "0")
  }

  return `#${channel(0)}${channel(8)}${channel(4)}`
}

const staticStyle = {
  background: "var(--bg)",
  borderStyle: "dashed",
  transform: "rotate(-2deg)",
}

export const InlineStyleLabDemo = () => {
  const hue = new State("220")
  const radius = new State("18")
  const scale = new State("100")

  const hueNumber = hue.to(Number)
  const radiusNumber = radius.to(Number)
  const scaleNumber = scale.to(Number)
  const accent = hueNumber.to(value => hslToHex(value, 70, 52))

  const cardStyle = {
    background: hueNumber.to(value => `linear-gradient(135deg, hsl(${value}, 72%, 56%), hsl(${value + 45}, 72%, 46%))`),
    borderRadius: radiusNumber.to(value => `${value}px`),
    transform: scaleNumber.to(value => `scale(${value / 100})`),
    "--demo-accent": accent,
  }

  const derivedStyle = {
    borderColor: accent,
    boxShadow: State.combine([hueNumber, scaleNumber], (h, s) => `0 ${Math.round(s / 12)}px ${Math.round(s / 4)}px hsla(${h}, 60%, 35%, 0.25)`),
  }

  return (
    <div className="demo-inline-style-lab">
      <div className="demo-inline-style-lab__controls">
        <label className="demo-field">
          <span>Hue</span>
          <input type="range" min="0" max="360" value={hue} />
          <output className="demo-inline-style-lab__readout">{hue}</output>
        </label>

        <label className="demo-field">
          <span>Radius</span>
          <input type="range" min="0" max="36" value={radius} />
          <output className="demo-inline-style-lab__readout">{radius} px</output>
        </label>

        <label className="demo-field">
          <span>Scale</span>
          <input type="range" min="85" max="115" value={scale} />
          <output className="demo-inline-style-lab__readout">{scale}%</output>
        </label>
      </div>

      <div className="demo-inline-style-lab__preview">
        <div className="demo-inline-style-lab__card" style={cardStyle}>
          <p className="demo-inline-style-lab__eyebrow">Reactive style object</p>
          <p className="demo-inline-style-lab__title">One record, four live CSS properties.</p>
          <div className="demo-inline-style-lab__swatch" style={{ background: "var(--demo-accent)" }} />
          <code className="demo-inline-style-lab__code">{accent}</code>
        </div>

        <div className="demo-inline-style-lab__tiles">
          <div className="demo-inline-style-lab__tile" style={staticStyle}>
            Static style object
          </div>
          <div className="demo-inline-style-lab__tile" style={derivedStyle}>
            Derived style object
          </div>
        </div>
      </div>
    </div>
  )
}
