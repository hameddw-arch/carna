// P1-15: index.html carries a default <title> and description so the page has
// them before JS runs (and the Pages Functions rewrite them for /car and
// /workshop). React 19 hoists each page's own <title>/<meta> into <head>
// without removing those, which left two of each. This keeps exactly one:
// the default is taken out while a page provides its own, and put back when
// a page provides none.
const SELECTORS = ['title', 'meta[name="description"]']

export function keepSingleHeadDefaults(): void {
  const head = document.head
  const defaults = SELECTORS.map(sel => ({
    sel,
    el: head.querySelector<HTMLElement>(`${sel}[data-default]`),
  }))

  const sync = () => {
    for (const { sel, el } of defaults) {
      if (!el) continue
      const others = [...head.querySelectorAll(sel)].filter(n => n !== el)
      if (others.length && el.isConnected) el.remove()
      else if (!others.length && !el.isConnected) head.appendChild(el)
    }
  }

  sync()
  new MutationObserver(sync).observe(head, { childList: true })
}
