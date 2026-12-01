import { DemoStage } from "./DemoStage"
import "./demo.scss"

interface DemoPanelProps {
  title: string
  render: () => unknown
}

const frameStyle = {
  margin: "1.5rem 0",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  overflow: "hidden",
  background: "var(--bg-soft)",
}

const barStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "1rem",
  padding: "0.5rem 0.875rem",
  borderBottom: "1px solid var(--border)",
  fontSize: "0.8125rem",
  color: "var(--fg-mute)",
}

/**
 * A framed live demo. Use this from MDX:
 *
 * <DemoPanel title="Counter" render={() => <CounterDemo />} />
 */
export const DemoPanel = (props: DemoPanelProps) => {
  return (
    <figure className="demo" style={frameStyle}>
      <figcaption className="demo__bar" style={barStyle}>
        <span className="demo__title" style={{ fontWeight: 600, color: "var(--fg)" }}>{props.title}</span>
        <span className="demo__hint">Live</span>
      </figcaption>
      <DemoStage render={props.render} />
    </figure>
  )
}
