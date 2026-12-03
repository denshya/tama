import { State, StateArray, StateReconciler } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type UploadStatus = "ready" | "uploading" | "done" | "canceled"

class UploadItem {
  readonly progress = new State(0)
  readonly status = new State<UploadStatus>("ready")
  preview: string | null
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(readonly id: number, readonly file: File, preview: string | null) {
    this.preview = preview
  }

  start() {
    this.stop()
    this.progress.set(0)
    this.status.set("uploading")
    this.timer = setInterval(() => {
      const next = Math.min(100, this.progress.get() + 10)
      this.progress.set(next)

      if (next === 100) {
        this.stop()
        this.status.set("done")
      }
    }, 180)
  }

  cancel() {
    this.stop()
    this.status.set("canceled")
  }

  dispose() {
    this.stop()
    if (this.preview == null) return

    URL.revokeObjectURL(this.preview)
    this.preview = null
  }

  private stop() {
    if (this.timer == null) return

    clearInterval(this.timer)
    this.timer = null
  }
}

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

let nextId = 1

export function FileUploadDemo(this: Tama.Component) {
  const uploads = new StateArray<UploadItem>([])
  uploads.reconciler = StateReconciler.IDENTITY
  const dragging = new State(false)

  const addFiles = (files: FileList | null) => {
    if (files == null) return

    const items = Array.from(files, file => {
      const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null
      return new UploadItem(nextId++, file, preview)
    })
    if (items.length === 0) return

    uploads.set([...uploads.get(), ...items])
  }

  const addFromInput = (event: Event) => {
    const input = event.target as HTMLInputElement
    addFiles(input.files)
    input.value = ""
  }

  const onDragOver = (event: DragEvent) => {
    event.preventDefault()
    if (dragging.get() === false) dragging.set(true)
  }

  const onDragLeave = () => {
    if (dragging.get()) dragging.set(false)
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    dragging.set(false)
    addFiles(event.dataTransfer?.files ?? null)
  }

  const remove = (item: UploadItem) => {
    const index = uploads.get().indexOf(item)
    if (index === -1) return

    item.dispose()
    uploads.splice(index, 1)
  }

  this.disposal.add(() => {
    for (const item of uploads.get()) item.dispose()
  })

  return (
    <div className="demo-file-upload">
      <div
        className={dragging.to(active => active ? "demo-file-upload__drop is-active" : "demo-file-upload__drop")}
        on={{ dragover: onDragOver, dragleave: onDragLeave, drop: onDrop }}
      >
        <strong>Drop files here</strong>
        <span>or pick them below. Nothing leaves the browser.</span>
      </div>

      <label className="demo-field demo-file-upload__picker">
        <span>Choose files</span>
        <input type="file" multiple on={{ change: addFromInput }} />
      </label>

      {uploads.to(items => items.length === 0 ? <p className="demo-file-upload__empty">No files selected.</p> : null)}

      <ul className="demo-file-upload__list">
        {uploads.map(item => (
          <li className={item.status.to(status => `demo-file-upload__item is-${status}`)}>
            {item.preview != null
              ? <img className="demo-file-upload__preview" src={item.preview} alt={item.file.name} />
              : <span className="demo-file-upload__placeholder" aria-hidden="true">FILE</span>}

            <span className="demo-file-upload__meta">
              <span className="demo-file-upload__name">{item.file.name}</span>
              <span className="demo-file-upload__detail">{formatSize(item.file.size)} - {item.file.type || "unknown type"}</span>
              <progress className="demo-file-upload__progress" max={100} value={item.progress} ariaLabel={`Upload progress for ${item.file.name}`} />
              <span className="demo-file-upload__detail">{item.status} - {item.progress}%</span>
            </span>

            <div className="demo-file-upload__actions">
              {item.status.to(status => status === "uploading"
                ? <button type="button" on={{ click: () => item.cancel() }}>Cancel</button>
                : <button type="button" on={{ click: () => item.start() }}>{status === "done" ? "Again" : "Upload"}</button>)}
              <button type="button" ariaLabel={`Remove ${item.file.name}`} on={{ click: () => remove(item) }}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
