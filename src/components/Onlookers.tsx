import type { CSSProperties } from 'react'
import { Bot, Grain, type Eyes, type Kind } from '../landing/Bot'

const crew: Kind[] = ['hexagon', 'triangle', 'ghost', 'cloud', 'circle']

/** The five bots, looking over the top edge of the card that follows. */
export function Onlookers({ eyes, reading = false }: { eyes: Eyes; reading?: boolean }) {
  return (
    <div className="onlookers" data-eyes={eyes} aria-hidden="true">
      <Grain />
      {crew.map((kind, i) => (
        <i key={kind} style={{ '--i': i } as CSSProperties}>
          <Bot
            kind={kind}
            eyes={eyes}
            look={eyes === 'shut' ? [0, -0.5] : reading ? [(2 - i) * 0.3, 0.7] : undefined}
            track={!reading && eyes !== 'shut'}
          />
        </i>
      ))}
    </div>
  )
}

const toCard = 'M8 40C8 190 250 250 300 150C330 86 236 60 226 130C212 232 400 236 600 150'
/** The thread from you to the card. `sent` is how far your message has gone, from 0 to 1. */
type ThreadProps = { sent: number; cut?: boolean; line?: string; viewBox?: string }
export function Thread({ sent, cut, line = toCard, viewBox = '0 0 600 260' }: ThreadProps) {
  return (
    <svg className="auth-thread" viewBox={viewBox} aria-hidden="true">
      <path d={line} pathLength={1} strokeDasharray={cut ? '0.5 0.16 1' : undefined} />
      <circle r={8} style={{ offsetPath: `path('${line}')`, offsetDistance: sent * 100 + '%' }} />
    </svg>
  )
}
