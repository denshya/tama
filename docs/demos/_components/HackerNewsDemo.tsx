import { State, StateArray } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type Status = "loading" | "ready" | "error"

interface Comment {
  readonly id: number
  readonly by: string
  readonly depth: number
  readonly text: string
}

interface Story {
  readonly id: number
  readonly title: string
  readonly by: string
  readonly score: number
  readonly age: string
  readonly comments: Comment[]
}

const STORIES: Story[] = [
  {
    id: 1, title: "A small reactive runtime without a virtual DOM", by: "denshya", score: 312, age: "2 hours ago",
    comments: [
      { id: 11, by: "pixel", depth: 0, text: "The list reconciliation section is the part I wanted to read." },
      { id: 12, by: "denshya", depth: 1, text: "It patches positions and keeps unchanged nodes. No keys are involved." },
      { id: 13, by: "mira", depth: 0, text: "How does it handle a swap of two rows?" },
    ],
  },
  {
    id: 2, title: "Show HN: I built a docs site with zero hydration", by: "kotto", score: 188, age: "4 hours ago",
    comments: [
      { id: 21, by: "ana", depth: 0, text: "The serialized fallback is a smart default for docs." },
      { id: 22, by: "kotto", depth: 1, text: "The live panels mount after the page is inflated." },
    ],
  },
  {
    id: 3, title: "Ask HN: Which state model do you use for lists?", by: "niko", score: 96, age: "6 hours ago",
    comments: [
      { id: 31, by: "ivo", depth: 0, text: "One state object per row. Array replacement is a last resort." },
    ],
  },
  {
    id: 4, title: "A note on timers and component cleanup", by: "mira", score: 74, age: "8 hours ago",
    comments: [],
  },
]

export function HackerNewsDemo(this: Tama.Component) {
  const view = new State<"list" | "detail">("list")
  const selectedId = new State<number | null>(null)
  const stories = new StateArray<Story>([])
  const comments = new StateArray<Comment>([])
  const listStatus = new State<Status>("loading")
  const detailStatus = new State<Status>("loading")
  const listError = new State("")
  const detailError = new State("")
  const failRequests = new State(false)
  const emptyFeed = new State(false)

  const selected = selectedId.to(id => STORIES.find(story => story.id === id) ?? null)
  const listEmpty = State.combine([listStatus, stories], (status, stories) => status === "ready" && stories.length === 0)
  const detailEmpty = State.combine([detailStatus, comments], (status, comments) => status === "ready" && comments.length === 0)

  let timer: ReturnType<typeof setTimeout> | null = null
  let sequence = 0

  const stopRequest = () => {
    sequence++
    if (timer == null) return

    clearTimeout(timer)
    timer = null
  }

  const loadStories = () => {
    stopRequest()
    const request = sequence
    const shouldFail = failRequests.get()
    const feedIsEmpty = emptyFeed.get()
    listStatus.set("loading")
    listError.set("")

    timer = setTimeout(() => {
      timer = null
      if (request !== sequence) return

      if (shouldFail) {
        listStatus.set("error")
        listError.set("The fake feed did not respond. Check the failure switch and refresh.")
        return
      }

      stories.set(feedIsEmpty ? [] : STORIES)
      listStatus.set("ready")
    }, 450)
  }

  const loadComments = (story: Story) => {
    stopRequest()
    const request = sequence
    const shouldFail = failRequests.get()
    detailStatus.set("loading")
    comments.set([])
    detailError.set("")

    timer = setTimeout(() => {
      timer = null
      if (request !== sequence) return

      if (shouldFail) {
        detailStatus.set("error")
        detailError.set("The fake comments request failed. Refresh to try again.")
        return
      }

      comments.set(story.comments)
      detailStatus.set("ready")
    }, 350)
  }

  const openStory = (story: Story) => {
    selectedId.set(story.id)
    loadComments(story)
    view.set("detail")
  }

  const refresh = () => {
    if (view.get() === "list") return loadStories()

    const story = selected.get()
    if (story != null) loadComments(story)
  }

  view.subscribe(next => {
    if (next !== "list") return

    stopRequest()
    selectedId.set(null)
    comments.set([])
  }, { signal: this.disposal.signal })

  this.disposal.add(() => {
    sequence++
    if (timer != null) clearTimeout(timer)
    timer = null
  })

  loadStories()

  return (
    <div className="demo-hacker-news">
      <div className="demo-hacker-news__options">
        <label>
          <input type="checkbox" checked={failRequests} on={{ change: event => failRequests.set((event.target as HTMLInputElement).checked) }} />
          Fail requests
        </label>
        <label mounted={view.to(value => value === "list")}>
          <input type="checkbox" checked={emptyFeed} on={{ change: event => emptyFeed.set((event.target as HTMLInputElement).checked) }} />
          Empty feed
        </label>
      </div>

      <section className="demo-hacker-news__list" mounted={view.to(value => value === "list")}>
        <header className="demo-hacker-news__bar">
          <h3>Top stories</h3>
          <button type="button" disabled={listStatus.to(status => status === "loading")} on={{ click: refresh }}>Refresh</button>
        </header>

        <p className="demo-hacker-news__status" mounted={listStatus.to(status => status === "loading")}>Loading stories...</p>
        <p className="demo-hacker-news__status is-error" role="alert" mounted={listStatus.to(status => status === "error")}>{listError}</p>
        <p className="demo-hacker-news__status" mounted={listEmpty}>No stories yet. Turn off the empty feed and refresh.</p>

        <ol className="demo-hacker-news__stories">
          {stories.map(story => (
            <li>
              <button type="button" className="demo-hacker-news__story" on={{ click: () => openStory(story) }}>
                <span className="demo-hacker-news__title">{story.title}</span>
                <span className="demo-hacker-news__meta">{story.score} points by {story.by} · {story.age}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="demo-hacker-news__detail" mounted={view.to(value => value === "detail")}>
        <header className="demo-hacker-news__bar">
          <button type="button" on={{ click: () => view.set("list") }}>Back</button>
          <button type="button" disabled={detailStatus.to(status => status === "loading")} on={{ click: refresh }}>Refresh</button>
        </header>

        <div>
          <h3>{selected.to(story => story?.title ?? "Story not found")}</h3>
          <p className="demo-hacker-news__meta">
            {selected.to(story => story == null ? "" : `${story.score} points by ${story.by} · ${story.age}`)}
          </p>
        </div>

        <p className="demo-hacker-news__status" mounted={detailStatus.to(status => status === "loading")}>Loading comments...</p>
        <p className="demo-hacker-news__status is-error" role="alert" mounted={detailStatus.to(status => status === "error")}>{detailError}</p>
        <p className="demo-hacker-news__status" mounted={detailEmpty}>No comments on this story yet.</p>

        <ul className="demo-hacker-news__comments">
          {comments.map(comment => (
            <li className="demo-hacker-news__comment" style={{ marginLeft: `${comment.depth * 1.25}rem` }}>
              <span className="demo-hacker-news__comment-by">{comment.by}</span>
              <p>{comment.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
