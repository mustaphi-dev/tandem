import type { CSSProperties, ReactNode } from 'react'
import { Github, Slack } from 'lucide-react'
import microsoft from '@lobehub/icons-static-svg/icons/microsoft-color.svg'
import { toolGroups, type Tool } from '../tool-catalogue.ts'
import type { Store } from '../store.ts'
import { disconnectTool, pickFromDrive, toolNames, type ToolId } from '../tools.ts'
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

/** Drive is not linked: each pick opens Google's window, and the files wait in a new session. */
function DriveButton({ store }: { store: Store }) {
  const { busy, error, run, stop } = useTask()
  return (
    <>
      <Button
        variant="outline"
        aria-label={busy ? 'Cancel choosing files' : 'Choose files from Google Drive'}
        onClick={() =>
          busy
            ? stop()
            : void run('drive', async (signal) => {
                const files = await pickFromDrive(signal)
                if (!signal.aborted) store.startWith(files)
              })
        }
      >
        {busy ? 'Cancel' : 'Choose'}
      </Button>
      {error && (
        <p className="tool-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

// A tool has a button only when this site is set up for it.
export function Tools({ store, search }: { store: Store; search: string }) {
  const { tools: status, reload } = useTools()
  const words = search.toLowerCase().trim()
  const found = toolGroups
    .map(({ title, tools }) => ({
      title,
      tools: tools.filter((t) => [t.name, t.use, title].some((x) => x.toLowerCase().includes(words))),
    }))
    .filter(({ tools }) => tools.length)
  if (!found.length) return <p className="catalog-empty">No matching tools</p>
  return found.map(({ title, tools }) => (
    <section className="tool-group" key={title}>
      <h2>{title}</h2>
      <div className="tool-grid">
        {tools.map((tool) => {
          const state = tool.id && tool.id !== 'drive' && status?.[tool.id]
          return (
            <Card tool={state && state.name ? { ...tool, use: state.name } : tool} key={tool.name}>
              {tool.id === 'drive' && status?.drive && <DriveButton store={store} />}
              {state &&
                (state.connected ? (
                  <Connected id={tool.id!} name={state.name} done={reload} />
                ) : (
                  <ConnectButton tool={tool.id!} done={reload} />
                ))}
            </Card>
          )
        })}
      </div>
    </section>
  ))
}
