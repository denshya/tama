import { mkdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { Chrome, formatCpu, formatGarbage, measureGarbage, measureTime, profileCpu, serve, type GarbageReport, type Owner } from "optimization/probe"

const here = import.meta.dir
const root = resolve(here, "../..")
const out = resolve(here, "out")

const EXTERNAL = ["@denshya/tama", "@denshya/tama/internal", "@denshya/tama/jsx-runtime", "@denshya/tama/jsx-dev-runtime", "@denshya/reactive", "node-group", "optimization/probe/client"]

const OWNERS: Owner[] = [
  { name: "tama", match: "/tama.js" },
  { name: "reactive", match: "/reactive.js" },
  { name: "group", match: "/node-group.js" },
  { name: "scenario", match: "/scenarios.js" },
  { name: "probe", match: "/probe-client.js" },
]

const PLAN: { name: string, operations: number, floor?: string, page?: string }[] = [
  { name: "mount.static", operations: 200, floor: "mount.static.floor" },
  { name: "mount.bound", operations: 200, floor: "mount.bound.floor" },
  { name: "inflate.component", operations: 200 },
  { name: "inflate.component.this", operations: 200 },
  { name: "inflate.list.static", operations: 20, floor: "inflate.list.floor" },
  { name: "inflate.list", operations: 20, floor: "inflate.list.floor" },
  { name: "inflate.page", operations: 20 },
  { name: "host.clone", operations: 200 },
  { name: "host.clone.walk", operations: 200 },
  { name: "host.clone.walk.elements", operations: 200 },
  { name: "board.inflate", operations: 10, page: "board.html" },
  { name: "board.navigate", operations: 40, page: "board.html" },
  { name: "board.navigate.deferred", operations: 40, page: "board.html?defer=1" },
]

async function bundle(entry: string, external: string[], tsconfig: string = resolve(here, "tsconfig.json")): Promise<string> {
  const build = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    format: "esm",
    external,
    minify: false,
    define: { "process.env.NODE_ENV": "\"production\"" },
    tsconfig,
  })
  if (build.success === false) throw new Error(build.logs.join("\n"))
  return build.outputs[0].text()
}

const REACTIVE_SOURCE = resolve(root, "../flow/src/index.ts")
const REACTIVE_BASELINE = resolve(out, "baseline/reactive.js")

async function site(entry: string, baseline = false): Promise<Record<string, string>> {
  const importmap = `<script type="importmap">${JSON.stringify({
    imports: {
      "@denshya/tama": "/tama.js",
      "@denshya/tama/internal": "/tama.js",
      "@denshya/tama/jsx-runtime": "/tama.js",
      "@denshya/tama/jsx-dev-runtime": "/tama.js",
      "@denshya/reactive": "/reactive.js",
      "node-group": "/node-group.js",
      "optimization/probe/client": "/probe-client.js",
    },
  })}</script>`
  return {
    "/board.js": await bundle(resolve(here, "board.tsx"), EXTERNAL),
    "/board.html": `<!doctype html><meta charset="utf-8"><title>Board</title><style>${await Bun.file(resolve(here, "board.css")).text()}</style>${importmap}<body><script type="module" src="/board.js"></script></body>`,
    "/preview.html": `<!doctype html><meta charset="utf-8">${importmap}<body><script type="module">
import "/scenarios.js"
const params = new URLSearchParams(location.search)
const name = params.get("scenario") ?? "inflate.page"
const count = Number(params.get("count") ?? 1)
performance.mark("prepare")
__probe.prepare(name, count)
performance.mark("inflate")
__probe.exec(name, count)
performance.mark("attach")
for (const result of __probe.results()) if (result instanceof Node) document.body.append(result)
performance.mark("done")
performance.measure("prepare " + name, "prepare", "inflate")
performance.measure("inflate " + name + " x" + count, "inflate", "attach")
performance.measure("attach", "attach", "done")
</script></body>`,
    "/tama.js": await bundle(resolve(here, entry), ["@denshya/reactive", "node-group"]),
    "/reactive.js": baseline && await Bun.file(REACTIVE_BASELINE).exists()
      ? await Bun.file(REACTIVE_BASELINE).text()
      : await bundle(REACTIVE_SOURCE, [], resolve(root, "../flow/tsconfig.json")),
    "/node-group.js": await bundle(resolve(root, "node_modules/node-group/build/index.js"), []),
    "/probe-client.js": await bundle(resolve(root, "../optimization/src/probe/client.ts"), []),
    "/scenarios.js": await bundle(resolve(here, "scenarios.tsx"), EXTERNAL),
    "/index.html": `<!doctype html><meta charset="utf-8">${importmap}<body><script type="module" src="/scenarios.js"></script></body>`,
  }
}

const files = await site("entry.tama.ts")

await mkdir(resolve(out, "bundle"), { recursive: true })
for (const [path, body] of Object.entries(files)) await writeFile(resolve(out, "bundle" + path), body)

const mode = process.argv[2] ?? "gc"

if (mode === "serve") {
  await mkdir(resolve(out, "bundle"), { recursive: true })
  for (const [path, body] of Object.entries(files)) await writeFile(resolve(out, "bundle" + path), body)
  const preview = await serve(files, Number(process.env.PORT ?? 8090))
  console.log(`${preview.url}preview.html?scenario=inflate.page&count=1`)
  console.log(`${preview.url}board.html?boards=4&columns=5&cards=30&tour=0&defer=0`)
  console.log("scenarios: " + PLAN.map(entry => entry.name).join(", "))
  await new Promise(() => { })
}

const filter = process.argv[3]
const plan = PLAN.filter(entry => filter === undefined || entry.name.includes(filter))

await mkdir(out, { recursive: true })
const server = await serve(files)
const STRICT = ["--min-semi-space-size=64", "--max-semi-space-size=64", "--no-turbo-inlining", "--no-maglev-inlining"]
const chrome = await Chrome.launch({ jsFlags: mode === "gc" ? STRICT : [] })
const sections: string[] = []
const summary: string[] = []

function pages(browser: Chrome, base: string) {
  const opened = new Map<string, Promise<Awaited<ReturnType<Chrome["open"]>>>>()
  return (path = "") => {
    let page = opened.get(path)
    if (page === undefined) {
      page = browser.open(base + path).then(async target => {
        await target.until("globalThis.__probe && __probe.ready")
        return target
      })
      opened.set(path, page)
    }
    return page
  }
}

try {
  if (mode === "gc") {
    const open = pages(chrome, server.url)
    const blank = await measureGarbage(await open(), "probe.blank", { operations: 200, owners: OWNERS })
    sections.push(`# Instrument\n\nAn empty measurement window allocates ${blank.allocated} B (${blank.garbage} B garbage). Divide by the operation count of a scenario to get its measurement floor.`)
    const reports: Record<string, unknown> = {}
    for (const entry of plan) {
      const page = await open(entry.page)
      const report = await measureGarbage(page, entry.name, { operations: entry.operations, owners: OWNERS })
      let floor: GarbageReport | undefined
      if (entry.floor !== undefined) floor = await measureGarbage(page, entry.floor, { operations: entry.operations, owners: OWNERS })
      sections.push(formatGarbage(report, 14, floor))
      reports[entry.name] = { report, floor }
      const own = report.owners.tama?.garbage ?? 0
      summary.push([
        entry.name.padEnd(26),
        (report.allocated / report.operations).toFixed(0).padStart(9),
        (report.retained / report.operations).toFixed(0).padStart(9),
        (report.garbage / report.operations).toFixed(0).padStart(9),
        (own / report.operations).toFixed(0).padStart(9),
        (floor === undefined ? "-" : (floor.garbage / floor.operations).toFixed(0)).padStart(9),
      ].join(""))
    }
    await writeFile(resolve(out, "garbage.json"), JSON.stringify(reports, null, 1))
    sections.unshift("# Garbage, bytes for each operation\n\n" + "scenario".padEnd(26) + "allocated".padStart(9) + " retained".padStart(9) + "  garbage".padStart(9) + "  by tama".padStart(9) + "    floor".padStart(9) + "\n" + summary.join("\n"))
  }

  if (mode === "cpu") {
    const open = pages(chrome, server.url)
    sections.push("# CPU profile")
    for (const entry of plan) {
      const page = await open(entry.page)
      const report = await profileCpu(page, entry.name, { operations: entry.operations, owners: OWNERS, rounds: 30 })
      await writeFile(resolve(out, entry.name + ".cpuprofile"), JSON.stringify(report.profile))
      sections.push(formatCpu(report, 16))
    }
  }

  if (mode === "time") {
    const baseline = await serve(await site("entry.baseline.ts", true))
    const best = new Map<string, number>()
    const sweep = async (label: string, url: string) => {
      const browser = await Chrome.launch()
      try {
        const open = pages(browser, url)
        for (const entry of plan) {
          const page = await open(entry.page)
          for (const name of entry.floor === undefined ? [entry.name] : [entry.name, entry.floor]) {
            await measureTime(page, name, entry.operations, 5)
            const time = await measureTime(page, name, entry.operations, 15)
            const key = label + ":" + name
            best.set(key, Math.min(best.get(key) ?? Infinity, time))
          }
        }
      } finally {
        await browser.close()
      }
    }
    for (let round = 0; round < 3; round++) {
      await sweep("build", baseline.url)
      await sweep("source", server.url)
    }
    const lines = ["# Time, microseconds for each operation (best median of 3 browser runs, 15 rounds each)", "", "scenario".padEnd(26) + "build".padStart(10) + "source".padStart(10) + "change".padStart(9) + "floor".padStart(10)]
    for (const entry of plan) {
      const before = best.get("build:" + entry.name)!
      const after = best.get("source:" + entry.name)!
      const floor = entry.floor === undefined ? undefined : best.get("source:" + entry.floor)
      lines.push(entry.name.padEnd(26) + (before * 1000).toFixed(1).padStart(10) + (after * 1000).toFixed(1).padStart(10) + (((after - before) / before * 100).toFixed(0) + "%").padStart(9) + (floor === undefined ? "-" : (floor * 1000).toFixed(1)).padStart(10))
    }
    sections.push(lines.join("\n"))
    baseline.close()
  }
} finally {
  if (chrome.exceptions.length > 0) console.error(chrome.exceptions.join("\n"))
  await chrome.close()
  server.close()
}

const text = sections.join("\n\n") + "\n"
await writeFile(resolve(out, `report.${mode}.txt`), text)
console.log(text)
