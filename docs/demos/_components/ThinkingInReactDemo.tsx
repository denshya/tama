import { State } from "@denshya/reactive"

interface Product {
  readonly category: string
  readonly name: string
  readonly price: number
  readonly stocked: boolean
}

const PRODUCTS: readonly Product[] = [
  { category: "Fruits", name: "Apple", price: 1.0, stocked: true },
  { category: "Fruits", name: "Dragonfruit", price: 3.5, stocked: false },
  { category: "Fruits", name: "Orange", price: 1.4, stocked: true },
  { category: "Vegetables", name: "Spinach", price: 1.2, stocked: true },
  { category: "Vegetables", name: "Broccoli", price: 1.8, stocked: false },
  { category: "Grains", name: "Rice", price: 2.4, stocked: true },
  { category: "Grains", name: "Oats", price: 1.6, stocked: true },
  { category: "Grains", name: "Quinoa", price: 4.2, stocked: false },
]

const CATEGORIES = Array.from(new Set(PRODUCTS.map(product => product.category)))

const SearchBar = (props: { query: State<string>, inStockOnly: State<boolean> }) => {
  return (
    <div className="demo-thinking-in-react__controls">
      <label className="demo-field">
        <span>Search</span>
        <input value={props.query} placeholder="Search products" />
      </label>

      <label className="demo-thinking-in-react__check">
        <input
          type="checkbox"
          checked={props.inStockOnly}
          on={{ change: event => props.inStockOnly.set((event.target as HTMLInputElement).checked) }}
        />
        Only show products in stock
      </label>
    </div>
  )
}

const ProductRow = (props: { product: Product, visible: State<Product[]> }) => {
  const hidden = props.visible.to(rows => rows.includes(props.product) === false)

  return (
    <tr hidden={hidden}>
      <td className={props.product.stocked ? "demo-thinking-in-react__name" : "demo-thinking-in-react__name is-out"}>
        {props.product.name}
      </td>
      <td className="demo-thinking-in-react__price">${props.product.price.toFixed(2)}</td>
    </tr>
  )
}

const ProductCategoryRow = (props: { category: string, visible: State<Product[]> }) => {
  const hidden = props.visible.to(rows => rows.some(row => row.category === props.category) === false)

  return (
    <tr className="demo-thinking-in-react__category" hidden={hidden}>
      <th colSpan={2}>{props.category}</th>
    </tr>
  )
}

const ProductTable = (props: { visible: State<Product[]> }) => {
  const rows = CATEGORIES.flatMap(category => [
    <ProductCategoryRow category={category} visible={props.visible} />,
    ...PRODUCTS.filter(product => product.category === category).map(product => (
      <ProductRow product={product} visible={props.visible} />
    )),
  ])

  return (
    <table className="demo-thinking-in-react__table">
      <thead>
        <tr>
          <th>Name</th>
          <th className="demo-thinking-in-react__price">Price</th>
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
  )
}

export const ThinkingInReactDemo = () => {
  const query = new State("")
  const inStockOnly = new State(false)

  const visible = State.combine([query, inStockOnly], (query, inStockOnly) => {
    const needle = query.trim().toLowerCase()

    return PRODUCTS.filter(product => {
      if (inStockOnly && product.stocked === false) return false
      return needle === "" || product.name.toLowerCase().includes(needle)
    })
  })

  return (
    <div className="demo-thinking-in-react">
      <SearchBar query={query} inStockOnly={inStockOnly} />
      <ProductTable visible={visible} />
      <p className="demo-thinking-in-react__empty" mounted={visible.to(rows => rows.length === 0)}>
        No products match these filters.
      </p>
    </div>
  )
}
