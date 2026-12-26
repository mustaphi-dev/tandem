import type { Store } from '../store.ts'
import { linkTools } from './LinkImport'
import { Button } from './ui/button'

export function Tools({ store }: { store: Store }) {
  return (
    <>
      <div className="tool-grid">
        {linkTools.map((tool) => (
          <article className="tool-card" key={tool.id}>
            <span className="tool-logo">{tool.logo}</span>
            <div>
              <h2>{tool.name}</h2>
              <p>{tool.about}</p>
            </div>
            <Button
              variant="outline"
              aria-label={'Attach from ' + tool.name}
              onClick={() => store.openTool(tool.id)}
            >
              Attach
            </Button>
          </article>
        ))}
      </div>
      <p className="tool-note">No account to connect. Tandem reads only the file you link to.</p>
    </>
  )
}
