import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { toolGroups, type Tool } from '../tool-catalogue.ts'
import { disconnectTool, toolNames, type ToolId } from '../tools.ts'
import { Mark } from './ToolMark'
import { ConnectButton, useTask, useTools } from './ToolFiles'
import { Button } from './ui/button'

const logos = import.meta.glob<string>('../tool-logos/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})
const file = (name: string) =>
  logos['../tool-logos/' + name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.svg']

function Card({ tool, on, children }: { tool: Tool; on?: boolean; children?: ReactNode }) {
  return (
    <article className="tool-card">
      <span className="tool-logo">
        {tool.path ? <Mark tool={tool} /> : <img src={file(tool.name)} alt="" />}
        {on && (
          <i className="tool-on">
            <Check aria-hidden="true" strokeWidth={3.5} />
          </i>
        )}
      </span>
      <div>
        <h3>
          {tool.name}
          {on && <span className="sr-only">, connected</span>}
        </h3>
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

const built = toolGroups.flatMap((group) => group.tools).filter((tool) => tool.id)
/** Only tools that work: built, and set up on this site. The rest of the catalogue waits until it is. */
export function Tools() {
  const { tools: status, reload } = useTools()
  const shown = built.filter((tool) => !status || status[tool.id!])
  if (!shown.length) return <p className="catalog-empty">No tools to connect right now</p>
  return (
    <div className="tool-grid">
      {shown.map((tool) => {
        const state = status?.[tool.id!]
        return (
          <Card
            tool={state?.name ? { ...tool, use: state.name } : tool}
            on={state?.connected}
            key={tool.name}
          >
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
  )
}
