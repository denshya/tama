import "./demo.scss"

import { DemoStage } from "./DemoStage"

interface DemoPanelProps {
  title: string
  render: () => unknown
}

/**
 * A framed live demo. Use this from MDX:
 *
 * <DemoPanel title="Counter" render={() => <CounterDemo />} />
 */
export const DemoPanel = (props: DemoPanelProps) => {
  return (
    <figure className="demo">
      <figcaption className="demo__bar">
        <span className="demo__title">{props.title}</span>
        <span className="demo__hint">Live</span>
      </figcaption>
      <DemoStage render={props.render} />
    </figure>
  )
}
