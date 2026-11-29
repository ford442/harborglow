// =============================================================================
// MINI DOM — just enough of the DOM for react-dom/client to mount plain HTML
// elements in the node test environment (the repo has no jsdom/happy-dom).
//
// Supports element/text creation, tree mutation, attributes, inline styles,
// <select>/<option> value + selected, and inert event listeners. <canvas>.getContext returns null, so feed loops
// early-out. Not a general DOM: use it for mount/unmount bookkeeping tests.
// =============================================================================

type Listener = (event: unknown) => void

class MiniEventTarget {
  private listeners = new Map<string, Set<Listener>>()
  addEventListener(type: string, fn: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Listener): void {
    this.listeners.get(type)?.delete(fn)
  }
  dispatchEvent(): boolean {
    return true
  }
}

class MiniNode extends MiniEventTarget {
  childNodes: MiniNode[] = []
  parentNode: MiniNode | null = null
  ownerDocument: MiniDocument | null = null
  constructor(public nodeType: number, public nodeName: string) {
    super()
  }
  get firstChild(): MiniNode | null { return this.childNodes[0] ?? null }
  get lastChild(): MiniNode | null { return this.childNodes[this.childNodes.length - 1] ?? null }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null
    const siblings = this.parentNode.childNodes
    return siblings[siblings.indexOf(this) + 1] ?? null
  }
  appendChild<T extends MiniNode>(child: T): T {
    child.parentNode?.removeChild(child)
    child.parentNode = this
    this.childNodes.push(child)
    return child
  }
  insertBefore<T extends MiniNode>(child: T, ref: MiniNode | null): T {
    if (!ref) return this.appendChild(child)
    child.parentNode?.removeChild(child)
    child.parentNode = this
    this.childNodes.splice(this.childNodes.indexOf(ref), 0, child)
    return child
  }
  removeChild<T extends MiniNode>(child: T): T {
    const i = this.childNodes.indexOf(child)
    if (i !== -1) this.childNodes.splice(i, 1)
    child.parentNode = null
    return child
  }
  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join('')
  }
  set textContent(value: string) {
    for (const c of this.childNodes) c.parentNode = null
    this.childNodes = []
    if (value) {
      const t = new MiniText(String(value))
      t.ownerDocument = this.ownerDocument
      this.appendChild(t)
    }
  }
}

class MiniText extends MiniNode {
  constructor(public nodeValue: string) {
    super(3, '#text')
  }
  override get textContent(): string { return this.nodeValue }
  override set textContent(v: string) { this.nodeValue = v }
  get data(): string { return this.nodeValue }
  set data(v: string) { this.nodeValue = v }
}

class MiniStyle {
  [key: string]: unknown
  setProperty(name: string, value: string): void { this[name] = value }
  removeProperty(name: string): void { delete this[name] }
}

class MiniElement extends MiniNode {
  attributes = new Map<string, string>()
  style = new MiniStyle()
  namespaceURI = 'http://www.w3.org/1999/xhtml'
  tagName: string
  constructor(tag: string) {
    super(1, tag.toUpperCase())
    this.tagName = tag.toUpperCase()
  }
  setAttribute(name: string, value: string): void { this.attributes.set(name, String(value)) }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null }
  removeAttribute(name: string): void { this.attributes.delete(name) }
  hasAttribute(name: string): boolean { return this.attributes.has(name) }
  getContext(): null { return null }
  /** Form value: an explicit `.value` write wins over the `value` attribute. */
  private _value: string | null = null
  private _selected = false
  get selected(): boolean { return this._selected }
  /** Like a single <select>: selecting an option deselects its siblings. */
  set selected(v: boolean) {
    if (v) {
      let sel: MiniNode | null = this.parentNode
      while (sel && !(sel instanceof MiniElement && sel.tagName === 'SELECT')) sel = sel.parentNode
      if (sel instanceof MiniElement) for (const o of sel.options) o._selected = false
    }
    this._selected = v
  }
  get value(): string { return this._value ?? this.attributes.get('value') ?? '' }
  set value(v: string) { this._value = String(v) }
  /** <select>.options: descendant <option> elements (react-dom sets `selected` on them). */
  get options(): MiniElement[] {
    const out: MiniElement[] = []
    const walk = (n: MiniNode) => {
      if (n instanceof MiniElement && n.tagName === 'OPTION') out.push(n)
      n.childNodes.forEach(walk)
    }
    walk(this)
    return out
  }
  focus(): void {}
  blur(): void {}
  /** Depth-first search by attribute, for assertions. */
  queryAllByAttribute(name: string): MiniElement[] {
    const out: MiniElement[] = []
    const walk = (n: MiniNode) => {
      if (n instanceof MiniElement && n.attributes.has(name)) out.push(n)
      n.childNodes.forEach(walk)
    }
    walk(this)
    return out
  }
}

class MiniDocument extends MiniNode {
  body: MiniElement
  documentElement: MiniElement
  activeElement: MiniElement | null = null
  defaultView: unknown = null
  constructor() {
    super(9, '#document')
    this.ownerDocument = null
    this.documentElement = this.createElement('html')
    this.body = this.createElement('body')
    this.appendChild(this.documentElement)
    this.documentElement.appendChild(this.body)
  }
  createElement(tag: string): MiniElement {
    const el = new MiniElement(tag)
    el.ownerDocument = this
    return el
  }
  createElementNS(_ns: string, tag: string): MiniElement {
    return this.createElement(tag)
  }
  createTextNode(text: string): MiniText {
    const t = new MiniText(text)
    t.ownerDocument = this
    return t
  }
  createComment(text: string): MiniText {
    const c = new MiniText(text)
    c.nodeType = 8
    c.ownerDocument = this
    return c
  }
}


export interface MiniDomHandle {
  document: MiniDocument
  container: MiniElement
  uninstall: () => void
}

/** Installs `window` / `document` globals; `uninstall` restores the previous ones. */
export function installMiniDom(): MiniDomHandle {
  const g = globalThis as Record<string, unknown>
  const saved = new Map<string, unknown>()
  const keys = ['window', 'document', 'HTMLIFrameElement', 'HTMLElement', 'Node', 'navigator', 'IS_REACT_ACT_ENVIRONMENT']
  for (const k of keys) saved.set(k, Object.getOwnPropertyDescriptor(g, k))

  const document = new MiniDocument()
  const windowTarget = new MiniEventTarget()
  const win = Object.assign(windowTarget, {
    document,
    HTMLIFrameElement: class {},
    HTMLElement: MiniElement,
    Node: MiniNode,
    event: undefined,
    location: { href: 'http://localhost/' },
    navigator: { userAgent: 'node' },
    getComputedStyle: () => new MiniStyle(),
  })
  document.defaultView = win

  const define = (k: string, v: unknown) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true })
  define('window', win)
  define('document', document)
  define('HTMLIFrameElement', win.HTMLIFrameElement)
  define('HTMLElement', MiniElement)
  define('Node', MiniNode)
  if (!g.navigator) define('navigator', win.navigator)
  define('IS_REACT_ACT_ENVIRONMENT', true)

  const container = document.createElement('div')
  document.body.appendChild(container)

  return {
    document,
    container,
    uninstall: () => {
      for (const [k, desc] of saved) {
        if (desc) Object.defineProperty(g, k, desc as PropertyDescriptor)
        else delete g[k]
      }
    },
  }
}
