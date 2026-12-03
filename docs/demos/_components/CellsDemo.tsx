import { State } from "@denshya/reactive"

const SIZE = 4
const CELL_COUNT = SIZE * SIZE
const COLUMNS = ["A", "B", "C", "D"]
const ROWS = Array.from({ length: SIZE }, (_, index) => index)
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/

type Token =
  | { kind: "number"; value: number }
  | { kind: "cell"; value: string }
  | { kind: "operator"; value: string }

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = []
  const pattern = /\s+|(\d+(?:\.\d*)?|\.\d+)|([A-Za-z][1-9][0-9]*)|([+\-*/()])/y
  let index = 0

  while (index < source.length) {
    pattern.lastIndex = index
    const match = pattern.exec(source)
    if (match == null) return null

    index = pattern.lastIndex
    if (match[1] != null) tokens.push({ kind: "number", value: Number(match[1]) })
    else if (match[2] != null) tokens.push({ kind: "cell", value: match[2].toUpperCase() })
    else if (match[3] != null) tokens.push({ kind: "operator", value: match[3] })
  }

  return tokens
}

function apply(left: number | string, right: number | string, operator: string): number | string {
  if (typeof left !== "number") return left
  if (typeof right !== "number") return right

  switch (operator) {
    case "+": return left + right
    case "-": return left - right
    case "*": return left * right
    case "/": return right === 0 ? "#ERR" : left / right
    default: return "#ERR"
  }
}

function evaluateFormula(source: string, resolve: (name: string) => number | string): number | string {
  const parsed = tokenize(source)
  if (parsed == null) return "#ERR"
  const tokens: Token[] = parsed
  let position = 0
  const peek = () => tokens[position]
  function parsePrimary(): number | string {
    const token = tokens[position++]
    if (token == null) return "#ERR"
    if (token.kind === "number") return token.value
    if (token.kind === "cell") return resolve(token.value)
    if (token.value !== "(") return "#ERR"
    const value = parseAdditive()
    return tokens[position++]?.value === ")" ? value : "#ERR"
  }
  function parseUnary(): number | string {
    const token = peek()
    if (token?.kind !== "operator" || (token.value !== "+" && token.value !== "-")) return parsePrimary()
    position++
    const value = parseUnary()
    return typeof value === "number" ? (token.value === "-" ? -value : value) : value
  }
  function parseBinary(next: () => number | string, operators: string[]): number | string {
    let left = next()
    while (true) {
      const token = peek()
      if (token?.kind !== "operator" || operators.includes(token.value) === false) return left
      position++
      left = apply(left, next(), token.value)
    }
  }
  function parseTerm(): number | string {
    return parseBinary(parseUnary, ["*", "/"])
  }
  function parseAdditive(): number | string {
    return parseBinary(parseTerm, ["+", "-"])
  }
  const result = parseAdditive()
  return position === tokens.length ? result : "#ERR"
}

function formatNumber(value: number) {
  if (Number.isFinite(value) === false) return "#ERR"
  return String(Number(value.toFixed(12)))
}

function cellIndex(name: string) {
  const match = /^([A-Z])([1-9][0-9]*)$/.exec(name)
  if (match == null) return null

  const column = match[1].charCodeAt(0) - 65
  const row = Number(match[2]) - 1
  if (column >= SIZE || row >= SIZE) return null

  return row * SIZE + column
}

function evaluateGrid(raw: string[]): string[] {
  const cache = new Map<number, string>()
  const visiting = new Set<number>()

  const evaluate = (index: number): string => {
    const cached = cache.get(index)
    if (cached != null) return cached
    if (visiting.has(index)) return "#CYCLE"

    visiting.add(index)
    const text = (raw[index] ?? "").trim()
    let result = ""

    if (text.startsWith("=")) {
      const value = evaluateFormula(text.slice(1), name => {
        const ref = cellIndex(name)
        if (ref == null) return "#ERR"
        const resolved = evaluate(ref)
        if (resolved === "") return 0

        const numeric = Number(resolved)
        return Number.isFinite(numeric) ? numeric : resolved
      })
      result = typeof value === "number" ? formatNumber(value) : value
    } else if (text !== "") {
      result = PLAIN_NUMBER.test(text) ? formatNumber(Number(text)) : "#ERR"
    }

    visiting.delete(index)
    cache.set(index, result)
    return result
  }

  return raw.map((_, index) => evaluate(index))
}

export const CellsDemo = () => {
  const raw = new State<string[]>(Array(CELL_COUNT).fill(""))
  const editing = new State<number | null>(null)
  const values = raw.to(evaluateGrid)
  const shown = State.combine([raw, values, editing], (texts, results, index) => {
    if (index == null) return results
    return results.map((value, position) => position === index ? texts[position] : value)
  })

  const write = (index: number, event: Event) => {
    const text = (event.target as HTMLInputElement).value
    raw.set(list => list.map((value, position) => position === index ? text : value))
  }

  const keydown = (event: KeyboardEvent) => {
    if (event.key === "Enter") (event.target as HTMLInputElement).blur()
  }

  return (
    <div className="demo-7guis-cells">
      <div className="demo-7guis-cells__grid">
        <div className="demo-7guis-cells__row">
          <span className="demo-7guis-cells__head" />
          {COLUMNS.map(name => <span className="demo-7guis-cells__head">{name}</span>)}
        </div>
        {ROWS.map(row => (
          <div className="demo-7guis-cells__row">
            <span className="demo-7guis-cells__head">{row + 1}</span>
            {COLUMNS.map((_, column) => {
              const index = row * SIZE + column
              return (
                <input
                  className="demo-7guis-cells__input"
                  value={shown.to(list => list[index]).readonly}
                  on={{ focus: () => editing.set(index), blur: () => editing.set(null), input: event => write(index, event), keydown }}
                  ariaLabel={`Cell ${COLUMNS[column]}${row + 1}`}
                />
              )
            })}
          </div>
        ))}
      </div>
      <p className="demo-7guis-cells__hint">Enter a number or a formula such as =A1+B2. Press Enter to commit.</p>
    </div>
  )
}
