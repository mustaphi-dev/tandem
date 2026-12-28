import type { CSSProperties } from 'react'
import { Github, Slack } from 'lucide-react'
import microsoft from '@lobehub/icons-static-svg/icons/microsoft-color.svg'
import { toolGroups, type Tool } from '../tool-catalogue.ts'
import { DriveLogo } from './LinkImport'

function Logo({ tool }: { tool: Tool }) {
  if (tool.path)
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={tool.color && 'tinted'}
        style={{ '--brand': tool.color } as CSSProperties}
      >
        <path fill="currentColor" d={tool.path} />
      </svg>
    )
  if (tool.name === 'Google Drive') return <DriveLogo />
  if (tool.name === 'Microsoft 365') return <img src={microsoft} alt="" />
  return tool.name === 'Slack' ? <Slack aria-hidden="true" /> : <Github aria-hidden="true" />
}

// Accounts a person will link here. Linking isn't built, so there is no button that would do nothing.
export function Tools({ search }: { search: string }) {
  const words = search.toLowerCase().trim()
  const found = toolGroups
    .map(({ title, tools }) => ({
      title,
      tools: tools.filter((t) => [t.name, t.use, title].some((x) => x.toLowerCase().includes(words))),
    }))
    .filter(({ tools }) => tools.length)
  if (!found.length) return <p className="catalog-empty">No matching tools</p>
  return (
    <>
      <p className="tool-note">You can’t connect these yet.</p>
      {found.map(({ title, tools }) => (
        <section className="tool-group" key={title}>
          <h2>{title}</h2>
          <div className="tool-grid">
            {tools.map((tool) => (
              <article className="tool-card" key={tool.name}>
                <span className="tool-logo">
                  <Logo tool={tool} />
                </span>
                <div>
                  <h3>{tool.name}</h3>
                  <p>{tool.use}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
