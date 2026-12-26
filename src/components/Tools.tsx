import { useState } from 'react'
import { Search } from 'lucide-react'
import { linkTools } from './LinkImport'

// Accounts a person will link here. Linking isn't built, so each says so instead of showing a button.
export function Tools() {
  const [search, setSearch] = useState('')
  const found = linkTools.filter((tool) => tool.name.toLowerCase().includes(search.toLowerCase().trim()))
  return (
    <>
      <div className="hub-tools">
        <label className="model-search">
          <Search className="icon" size={17} />
          <input
            type="search"
            aria-label="Search tools"
            placeholder="Search tools"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="tool-grid">
        {found.map((tool) => (
          <article className="tool-card" key={tool.id}>
            <span className="tool-logo">{tool.logo}</span>
            <div>
              <h2>{tool.name}</h2>
              <p>{tool.account}</p>
            </div>
            <small>Not available yet</small>
          </article>
        ))}
      </div>
      {!found.length && <p className="catalog-empty">No matching tools</p>}
    </>
  )
}
