import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

const ENHANCE_DELAY = 600

function LivePoll() {
  const tea = new State(3)
  const coffee = new State(5)
  const water = new State(1)
  const total = State.combine([tea, coffee, water], (tea, coffee, water) => tea + coffee + water)

  const option = (label: string, count: State<number>) => (
    <button type="button" className="demo-embed-static__option" on={{ click: () => count.set(value => value + 1) }}>
      <span>{label}</span>
      <strong>{count}</strong>
    </button>
  )

  return (
    <section className="demo-embed-static__card demo-embed-static__card--live">
      <header className="demo-embed-static__head">
        <h3>Drink poll</h3>
        <span className="demo-embed-static__badge demo-embed-static__badge--live">live</span>
      </header>
      <p className="demo-embed-static__copy">Click a drink. The counters update in place.</p>
      <div className="demo-embed-static__options">
        {option("Tea", tea)}
        {option("Coffee", coffee)}
        {option("Water", water)}
      </div>
      <p className="demo-embed-static__total">{total} votes</p>
    </section>
  )
}

export function EmbedStaticDemo(this: Tama.Component) {
  const phase = new State("static")

  const enhance = (node: HTMLDivElement | null) => {
    if (node == null) return

    const timer = setTimeout(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const view = new WebInflator().inflate(<LivePoll />)
      node.replaceChildren(view as Node)
      phase.set("live")

      this.disposal.add(() => {
        if (view instanceof Node) view.remove()
      })
    }, ENHANCE_DELAY)

    this.disposal.add(() => clearTimeout(timer))
  }

  return (
    <div className="demo-embed-static">
      <p className="demo-embed-static__status">
        Enhanced region: <strong>{phase}</strong>
      </p>

      <div className="demo-embed-static__grid">
        <div className="demo-embed-static__slot" ref={enhance}>
          <section className="demo-embed-static__card">
            <header className="demo-embed-static__head">
              <h3>Drink poll</h3>
              <span className="demo-embed-static__badge">static</span>
            </header>
            <p className="demo-embed-static__copy">This is the hand-written markup. The buttons have no listeners.</p>
            <div className="demo-embed-static__options">
              <button type="button" className="demo-embed-static__option"><span>Tea</span><strong>3</strong></button>
              <button type="button" className="demo-embed-static__option"><span>Coffee</span><strong>5</strong></button>
              <button type="button" className="demo-embed-static__option"><span>Water</span><strong>1</strong></button>
            </div>
            <p className="demo-embed-static__total">9 votes</p>
          </section>
        </div>

        <section className="demo-embed-static__card">
          <header className="demo-embed-static__head">
            <h3>Newsletter</h3>
            <span className="demo-embed-static__badge">static</span>
          </header>
          <p className="demo-embed-static__copy">This card has no ref and no client code. It stays static.</p>
          <div className="demo-embed-static__newsletter">
            <input placeholder="Email address" ariaLabel="Email address" />
            <button type="button">Subscribe</button>
          </div>
        </section>
      </div>

      <p className="demo-embed-static__note">
        The left card is replaced after mount. The right card keeps its static badge.
      </p>
    </div>
  )
}
