import { State } from "@denshya/reactive"

const toHexChannel = (value: number) => {
  const clamped = Math.min(255, Math.max(0, Math.round(value)))
  return clamped.toString(16).padStart(2, "0")
}

const formatHex = (red: number, green: number, blue: number) => {
  return `#${toHexChannel(red)}${toHexChannel(green)}${toHexChannel(blue)}`
}

const formatRgb = (red: number, green: number, blue: number) => {
  return `rgb(${red} ${green} ${blue})`
}

export const ColorMixerDemo = () => {
  const red = new State("220")
  const green = new State("80")
  const blue = new State("120")
  const copyStatus = new State("")

  const hex = State.combine([red, green, blue], (r, g, b) => formatHex(Number(r), Number(g), Number(b)))
  const color = State.combine([red, green, blue], (r, g, b) => formatRgb(Number(r), Number(g), Number(b)))

  const copy = async () => {
    const value = hex.get()

    try {
      await navigator.clipboard.writeText(value)
      copyStatus.set(`Copied ${value}`)
    } catch {
      copyStatus.set("Copy failed. Select the hex value and copy it manually.")
    }
  }

  return (
    <div className="demo-color-mixer">
      <div className="demo-color-mixer__channels">
        <label className="demo-color-mixer__channel">
          <span>R</span>
          <input type="range" min="0" max="255" value={red} />
          <output>{red.to(Number)}</output>
        </label>

        <label className="demo-color-mixer__channel">
          <span>G</span>
          <input type="range" min="0" max="255" value={green} />
          <output>{green.to(Number)}</output>
        </label>

        <label className="demo-color-mixer__channel">
          <span>B</span>
          <input type="range" min="0" max="255" value={blue} />
          <output>{blue.to(Number)}</output>
        </label>
      </div>

      <div className="demo-color-mixer__swatches">
        <div
          className="demo-color-mixer__swatch"
          style={{ background: color }}
          role="img"
          aria-label="Mixed color preview"
        />
        <div
          className="demo-color-mixer__swatch demo-color-mixer__swatch--variable"
          style={{ "--swatch-color": color }}
          role="img"
          aria-label="Mixed color as a custom property"
        />
      </div>

      <div className="demo-color-mixer__hex">
        <code>{hex}</code>
        <button type="button" on={{ click: copy }}>Copy hex</button>
      </div>

      <p className="demo-color-mixer__status" role="status">{copyStatus}</p>
    </div>
  )
}
