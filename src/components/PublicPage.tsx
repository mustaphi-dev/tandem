import { useEffect, useState } from 'react'
import { Flag } from 'lucide-react'
import type { PublicPage as Page } from '../../core/types.ts'
import { request } from '../openrouter.ts'
import { tidyMarkdown } from '../draft-markdown.ts'
import { shapeReply } from '../prose.ts'
import { AIBadge } from './AIBadge'
import { Avatar } from './Avatar'
import { BrandMark } from './BrandMark'
import { Picture } from './Picture'
import { Compare } from './Compare'
import { Markdown } from './Markdown.ts'
import { Sources } from './Sources'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import './public-page.css'

const reasons = {
  illegal: 'It’s illegal',
  personal: 'It shares my personal information',
  other: 'Something else',
}
function Report({ token, close }: { token: string; close: () => void }) {
  const [state, setState] = useState('')
  return (
    <Dialog title="Report this page" close={close}>
      {state === 'sent' ? (
        <div className="modal-body">
          <p role="status">Thanks. Your report was sent to the Tandem team.</p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setState('sending')
            request('public/' + token + '/report', Object.fromEntries(new FormData(e.currentTarget)))
              .then(() => setState('sent'))
              .catch(() => setState('failed'))
          }}
        >
          <div className="modal-body report">
            {Object.entries(reasons).map(([value, label], i) => (
              <label key={value}>
                <input type="radio" name="reason" value={value} defaultChecked={!i} />
                {label}
              </label>
            ))}
            <label className="detail">
              Details (optional)
              <textarea name="detail" rows={3} maxLength={1000} />
            </label>
            {state === 'failed' && <p role="alert">Couldn’t send your report. Try again.</p>}
            <Button type="submit" disabled={state === 'sending'}>
              Send report
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** A session its owner made public. Nobody signs in to read it. */
export function PublicPage({ token }: { token: string }) {
  const [page, setPage] = useState<Page | null>(null)
  const [failed, setFailed] = useState(0)
  const [tab, setTab] = useState('Conversation')
  const [reporting, setReporting] = useState(false)
  const load = () => {
    setFailed(0)
    request('public/' + token)
      .then((response) => response.json())
      .then((data: Page) => {
        document.title = data.title + ' · Tandem'
        setPage(data)
      })
      .catch((e) => setFailed(e.status || 500))
  }
  useEffect(load, [token])
  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  const turns = (page?.messages || []).map((m, i) => ({
    ...m,
    id: 'said-' + i,
    author: m.person ? 'You' : m.author,
  }))
  return (
    <div id="workspace" className="public">
      <header>
        <a href="/" className="public-brand">
          <BrandMark />
          Tandem
        </a>
        <a href="/" className="public-try">
          Try Tandem
        </a>
      </header>
      <main>
        {failed ? (
          <div className="public-gone">
            <h1>{failed === 404 ? 'This page isn’t public' : 'Couldn’t load this page'}</h1>
            <p>
              {failed === 404
                ? 'The link is wrong, or its owner turned it off.'
                : 'Check your connection and try again.'}
            </p>
            {failed !== 404 && <Button onClick={load}>Try again</Button>}
          </div>
        ) : !page ? (
          // The same character as index.html shows, so nothing jumps between the two.
          <div className="boot-agent" role="status" aria-label="Opening the page">
            <i aria-hidden="true" />
          </div>
        ) : (
          <>
            {page.document?.cover && (
              <img
                className="cover"
                src={
                  page.document.cover === true
                    ? '/assets/roam.webp'
                    : '/api/public/' + token + '/images/' + page.document.cover
                }
                alt=""
              />
            )}
            {/* A document with its own heading doesn't need the session's name above it. */}
            {!(page.document && /^\s*# /.test(page.synthesis || '')) && <h1>{page.title}</h1>}
            <p className="public-by">
              {page.document ? 'Published' : 'Shared'} by {page.by} ·{' '}
              {new Date(page.created).toLocaleDateString(undefined, {
                dateStyle: 'long',
              })}
              {(!page.document || page.document.ai) && ' · Includes content made with AI'}
            </p>
            {page.document ? (
              <article className="prose document public-doc">
                <Markdown
                  text={tidyMarkdown(page.synthesis || '')}
                  images={'/api/public/' + token + '/images/'}
                />
              </article>
            ) : (
              <>
                {page.synthesis && (
                  <div className="view-switch" role="group" aria-label="View">
                    {['Conversation', 'Synthesis'].map((name) => (
                      <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
                {tab === 'Synthesis' && page.synthesis ? (
                  <article className="prose public-doc">
                    <Markdown text={page.synthesis} images={'/api/public/' + token + '/images/'} />
                  </article>
                ) : (
                  page.messages.map((m, i) => {
                    const said = (
                      <article className={'message ' + (m.person ? 'person' : 'reply')}>
                        <Avatar family={m.person ? 'You' : m.family || m.author} name={m.author} />
                        <div className="message-content">
                          <div className="by">
                            <b>{m.author}</b>
                            {!m.person && <AIBadge />}
                            {m.imported && <span className="public-tag">Imported</span>}
                            {m.simulated && <span className="public-tag">Simulated</span>}
                          </div>
                          {m.text && (
                            <div className="prose">
                              <Markdown text={shapeReply(m.text)} />
                            </div>
                          )}
                          {m.pictures && (
                            <div className="pictures">
                              {m.pictures.map((p) => (
                                <Picture key={p.id} {...p} src={'/api/public/' + token + '/images/' + p.id}>
                                  Made with AI
                                </Picture>
                              ))}
                            </div>
                          )}
                          {!!m.files && (
                            <p className="public-files">
                              {m.files === 1 ? '1 file, not shared' : m.files + ' files, not shared'}
                            </p>
                          )}
                          <Sources sources={m.sources || []} />
                        </div>
                      </article>
                    )
                    return (
                      <div key={i} id={'said-' + i}>
                        {m.earlier ? (
                          <details className="earlier">
                            <summary>{m.author}’s first version, corrected below</summary>
                            {said}
                          </details>
                        ) : (
                          said
                        )}
                        {page.comparisons[i] && (
                          <Compare
                            messages={turns}
                            turn={turns[i]}
                            value={page.comparisons[i]}
                            onJump={jump}
                          />
                        )}
                      </div>
                    )
                  })
                )}
              </>
            )}
            <footer>
              <span>{page.document && !page.document.ai ? '' : 'AI can be wrong.'}</span>
              <button type="button" onClick={() => setReporting(true)}>
                <Flag size={14} /> Report
              </button>
            </footer>
          </>
        )}
      </main>
      {reporting && <Report token={token} close={() => setReporting(false)} />}
    </div>
  )
}
