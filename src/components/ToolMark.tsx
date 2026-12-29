import type { CSSProperties } from 'react'
import { toolGroups, type Tool } from '../tool-catalogue.ts'

/** A logo that is one colour: the brand's, or the text colour for black ones. */
export const Mark = ({ tool }: { tool: Tool }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" style={{ color: tool.color } as CSSProperties}>
    <path fill="currentColor" d={tool.path} />
  </svg>
)
const byId = (id: Tool['id']) => toolGroups.flatMap((g) => g.tools).find((t) => t.id === id)!
export const NotionLogo = () => <Mark tool={byId('notion')} />
export const GithubLogo = () => <Mark tool={byId('github')} />
