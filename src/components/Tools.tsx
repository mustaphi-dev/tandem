import { linkTools } from './LinkImport'

// Accounts a person will link here. Linking isn't built, so each says so instead of showing a button.
export function Tools({ search }: { search: string }) {
  const found = linkTools.filter((tool) => tool.name.toLowerCase().includes(search.toLowerCase().trim()))
  return (
    <>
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
