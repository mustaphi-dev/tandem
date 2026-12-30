import { useState } from 'react'
import { distinctPages } from '../../core/search.ts'
import type { Source } from '../../core/types.ts'

// The first page of up to three sites, then the rest on request. The names are links because AWS asks
// for the links themselves to be shown (ADR-0041).
export function Sources({ sources }: { sources: Omit<Source, 'snippet'>[] }) {
  const [open, setOpen] = useState(false)
  const pages = distinctPages(sources)
  if (!pages.length) return null
  const sites = pages.filter((p, i) => pages.findIndex((q) => q.site === p.site) === i).slice(0, 3)
  const more = pages.length - sites.length
  const link = (page: (typeof pages)[number], text: string) => (
    <a href={page.url} target="_blank" rel="noreferrer noopener" title={page.title}>
      {text}
    </a>
  )
  return (
    <div className="sources">
      <span>Sources</span>
      {!open && sites.map((page) => <span key={page.url}>{link(page, page.site)}</span>)}
      {more > 0 && (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? 'Show fewer sources' : 'Show all ' + pages.length + ' sources'}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show fewer' : '+' + more}
        </button>
      )}
      {open && (
        <ul>
          {pages.map((page) => (
            <li key={page.url}>
              {link(page, page.title)} {page.title.startsWith(page.site) ? '' : page.site}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
