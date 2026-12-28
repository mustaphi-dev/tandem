import type { CSSProperties, ReactNode } from 'react'
import { Github, Slack } from 'lucide-react'
import microsoft from '@lobehub/icons-static-svg/icons/microsoft-color.svg'
import { toolGroups, type Tool } from '../tool-catalogue.ts'
import { disconnectTool, toolNames, type ToolId } from '../tools.ts'
import { DriveLogo } from './LinkImport'
import { ConnectButton, useTask, useTools } from './ToolFiles'
import { Button } from './ui/button'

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

const notion = toolGroups.flatMap((g) => g.tools).find((t) => t.id === 'notion')!
export const NotionLogo = () => <Logo tool={notion} />

function Card({ tool, children }: { tool: Tool; children?: ReactNode }) {
  return (
    <article className="tool-card">
      <span className="tool-logo">
        <Logo tool={tool} />
      </span>
      <div>
        <h3>{tool.name}</h3>
        <p>{tool.use}</p>
      </div>
      {children}
    </article>
  )
}

function Connected({ id, name, done }: { id: ToolId; name: string; done: () => void }) {
  const { busy, error, run } = useTask()
  return (
    <>
      <Button
        variant="ghost"
        disabled={!!busy}
        title={name}
        aria-label={'Disconnect ' + toolNames[id] + (name && ', ' + name)}
        onClick={() =>
          void run('disconnect', async () => {
            await disconnectTool(id)
            done()
          })
        }
      >
        Disconnect
      </Button>
      {error && (
        <p className="tool-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

// Tools this site can connect come first. The rest aren't built, so they have no button.
export function Tools({ search }: { search: string }) {
  const { tools: status, reload } = useTools()
  const words = search.toLowerCase().trim()
  const found = toolGroups
    .map(({ title, tools }) => ({
      title,
      tools: tools.filter((t) => [t.name, t.use, title].some((x) => x.toLowerCase().includes(words))),
    }))
    .filter(({ tools }) => tools.length)
  if (!found.length) return <p className="catalog-empty">No matching tools</p>
  if (!status) return <p role="status">Loading…</p>
  const ready = found.flatMap(({ tools }) => tools.filter((t) => t.id && status[t.id]))
  const later = found
    .map(({ title, tools }) => ({ title, tools: tools.filter((t) => !ready.includes(t)) }))
    .filter(({ tools }) => tools.length)
  return (
    <>
      {!!ready.length && (
        <div className="tool-grid tool-ready">
          {ready.map((tool) => {
            const state = status[tool.id!]!
            return (
              <Card tool={state.name ? { ...tool, use: state.name } : tool} key={tool.name}>
                {tool.id === 'drive' ? (
                  // Drive has nothing to connect: its picker opens from the message box.
                  <span className="tool-where">In the + menu</span>
                ) : state.connected ? (
                  <Connected id={tool.id!} name={state.name} done={reload} />
                ) : (
                  <ConnectButton tool={tool.id!} done={reload} />
                )}
              </Card>
            )
          })}
        </div>
      )}
      {!!later.length && (
        <p className="tool-note">
          {ready.length ? 'You can’t connect the rest yet.' : 'You can’t connect these yet.'}
        </p>
      )}
      {later.map(({ title, tools }) => (
        <section className="tool-group" key={title}>
          <h2>{title}</h2>
          <div className="tool-grid">
            {tools.map((tool) => (
              <Card tool={tool} key={tool.name} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
