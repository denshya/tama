import { State, StateArray, StateFSM } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type TrafficLight = "red" | "green" | "yellow"
type FetchState = "idle" | "loading" | "success" | "error"
type UploadState = "queued" | "uploading" | "done" | "failed"
type VideoState = "idle" | "playing" | "paused" | "ended"

const TRAFFIC_STATES: readonly TrafficLight[] = ["red", "green", "yellow"]
const FETCH_STATES: readonly FetchState[] = ["idle", "loading", "success", "error"]
const UPLOAD_STATES: readonly UploadState[] = ["queued", "uploading", "done", "failed"]
const VIDEO_STATES: readonly VideoState[] = ["idle", "playing", "paused", "ended"]

export function FsmLabDemo(this: Tama.Component) {
  const disposal = this.disposal

  function createMachine<T extends string>(initial: T, states: readonly T[]) {
    const source = new State<T>(initial)
    const machine = StateFSM.from(source, disposal)
    const log = new StateArray<string>([`start: ${initial}`])

    for (const state of states) {
      disposal.add(machine.when(state).subscribe(() => {
        log.set(entries => [`entered: ${state}`, ...entries].slice(0, 6))
      }))
    }

    return { source, machine, log }
  }

  const traffic = createMachine<TrafficLight>("red", TRAFFIC_STATES)
  const fetch = createMachine<FetchState>("idle", FETCH_STATES)
  const upload = createMachine<UploadState>("queued", UPLOAD_STATES)
  const video = createMachine<VideoState>("idle", VIDEO_STATES)

  const nextLight: Record<TrafficLight, TrafficLight> = {
    red: "green",
    green: "yellow",
    yellow: "red",
  }

  const trafficRed = traffic.machine.to(state => state === "red")
  const fetchLoading = fetch.machine.to(state => state === "loading")
  const fetchNotLoading = fetch.machine.to(state => state !== "loading")
  const fetchIdle = fetch.machine.to(state => state === "idle")
  const uploadNotQueued = upload.machine.to(state => state !== "queued")
  const uploadNotUploading = upload.machine.to(state => state !== "uploading")
  const uploadActive = upload.machine.to(state => state === "queued" || state === "uploading")
  const videoCannotPlay = video.machine.to(state => state === "playing" || state === "ended")
  const videoNotPlaying = video.machine.to(state => state !== "playing")
  const videoCannotEnd = video.machine.to(state => state === "idle" || state === "ended")
  const videoNotEnded = video.machine.to(state => state !== "ended")

  return (
    <div className="demo-fsm-lab">
      <p className="demo-fsm-lab__note">
        Each card follows a writable source. The buttons write the source and the machine logs the states it enters.
      </p>

      <div className="demo-fsm-lab__grid">
        <article className="demo-fsm-lab__card">
          <header className="demo-fsm-lab__head">
            <h3>Traffic light</h3>
            <span className="demo-fsm-lab__state">{traffic.machine}</span>
          </header>
          <div className="demo-fsm-lab__actions">
            <button type="button" on={{ click: () => traffic.source.set(nextLight[traffic.source.get()]) }}>Next</button>
            <button type="button" disabled={trafficRed} on={{ click: () => traffic.source.set("red") }}>Reset</button>
          </div>
          <ol className="demo-fsm-lab__log">
            {traffic.log.map(entry => <li>{entry}</li>)}
          </ol>
        </article>

        <article className="demo-fsm-lab__card">
          <header className="demo-fsm-lab__head">
            <h3>Fetch cycle</h3>
            <span className="demo-fsm-lab__state">{fetch.machine}</span>
          </header>
          <div className="demo-fsm-lab__actions">
            <button type="button" disabled={fetchLoading} on={{ click: () => fetch.source.set("loading") }}>Load</button>
            <button type="button" disabled={fetchNotLoading} on={{ click: () => fetch.source.set("success") }}>Succeed</button>
            <button type="button" disabled={fetchNotLoading} on={{ click: () => fetch.source.set("error") }}>Fail</button>
            <button type="button" disabled={fetchIdle} on={{ click: () => fetch.source.set("idle") }}>Reset</button>
          </div>
          <ol className="demo-fsm-lab__log">
            {fetch.log.map(entry => <li>{entry}</li>)}
          </ol>
        </article>

        <article className="demo-fsm-lab__card">
          <header className="demo-fsm-lab__head">
            <h3>Upload cycle</h3>
            <span className="demo-fsm-lab__state">{upload.machine}</span>
          </header>
          <div className="demo-fsm-lab__actions">
            <button type="button" disabled={uploadNotQueued} on={{ click: () => upload.source.set("uploading") }}>Start</button>
            <button type="button" disabled={uploadNotUploading} on={{ click: () => upload.source.set("done") }}>Complete</button>
            <button type="button" disabled={uploadNotUploading} on={{ click: () => upload.source.set("failed") }}>Fail</button>
            <button type="button" disabled={uploadActive} on={{ click: () => upload.source.set("queued") }}>Reset</button>
          </div>
          <ol className="demo-fsm-lab__log">
            {upload.log.map(entry => <li>{entry}</li>)}
          </ol>
        </article>

        <article className="demo-fsm-lab__card">
          <header className="demo-fsm-lab__head">
            <h3>Video player</h3>
            <span className="demo-fsm-lab__state">{video.machine}</span>
          </header>
          <div className="demo-fsm-lab__actions">
            <button type="button" disabled={videoCannotPlay} on={{ click: () => video.source.set("playing") }}>Play</button>
            <button type="button" disabled={videoNotPlaying} on={{ click: () => video.source.set("paused") }}>Pause</button>
            <button type="button" disabled={videoCannotEnd} on={{ click: () => video.source.set("ended") }}>End</button>
            <button type="button" disabled={videoNotEnded} on={{ click: () => video.source.set("idle") }}>Reset</button>
          </div>
          <ol className="demo-fsm-lab__log">
            {video.log.map(entry => <li>{entry}</li>)}
          </ol>
        </article>
      </div>
    </div>
  )
}
