import type { ReactNode } from 'react'
import { Bot, Grain, type Kind } from '../landing/Bot'

/** A page with nothing on it yet: one bot, whose part it is, and what to do first. */
export function Empty({
  kind,
  title,
  track,
  children,
}: {
  kind: Kind
  title: [you: string, them: string]
  track?: boolean
  children: ReactNode
}) {
  return (
    <div className="empty-page">
      <div className="empty-bot tandem">
        <Grain />
        <Bot kind={kind} track={track} />
      </div>
      <h2>
        {title[0]} <span>{title[1]}</span>
      </h2>
      {children}
    </div>
  )
}
