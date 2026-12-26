import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { commandChoices, commandRange, readCommand } from '../workspace.js'
import type { Range } from '../models.ts'
import { BrandMark } from './BrandMark'
import { CommandList, insertCommand, useCapsule } from './Composer'
import { Workshop } from '../space/Workshop'
import { modelMark } from '../marks.ts'

const prompts = [
  'What should we work on together?',
  'Ask one model to draft and another to critique.',
  'Compare two approaches to a product launch.',
  'Turn a conversation into a shared brief.',
]
const hint = 'Type / to choose how models work together'
const motionKey = 'tandem.motion'

type Props = {
  signedOut: boolean
  draft?: { text: string; mode?: string }
  families?: string[]
  enter: (signup?: boolean) => void
  start: (idea: string) => void
}

export function Welcome({
  signedOut,
  draft,
  families = ['GPT', 'DeepSeek', 'Mistral'],
  enter,
  start,
}: Props) {
  const header = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  // A draft kept before slash commands may carry a mode; show it as the slash it means.
  const [idea, setIdea] = useState(() => {
    const text = draft?.text ?? ''
    return draft?.mode && !readCommand(text).command ? '/' + draft.mode + ' ' + text : text
  })
  const [slash, setSlash] = useState<Range | null>(null)
  const [index, setIndex] = useState(0)
  const choices = slash ? commandChoices(slash.query) : []
  const [prompt, setPrompt] = useState(0)
  const [focused, setFocused] = useState(false)
  const [paused, setPaused] = useState(() => {
    try {
      return localStorage.getItem(motionKey) === 'off'
    } catch {
      return false
    }
  })
  const [reduced, setReduced] = useState(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const motion = !paused && !reduced
  useCapsule(input, idea)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    preference.addEventListener('change', () => setReduced(preference.matches), { signal })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (idea || focused || !motion) return
    const timer = setInterval(() => {
      if (!document.hidden) setPrompt((i) => (i + 1) % prompts.length)
    }, 5200)
    return () => clearInterval(timer)
  }, [idea, focused, motion])

  useLayoutEffect(() => {
    if (slash) document.getElementById('suggest-' + index)?.scrollIntoView({ block: 'nearest' })
  }, [index, slash])

  function display(el: HTMLTextAreaElement) {
    setSlash(el.selectionEnd === el.selectionStart ? commandRange(el.value, el.selectionStart) : null)
    setIndex(0)
  }
  function choose(i: number) {
    const choice = choices[i]
    if (!slash || !choice) return
    const { value, caret } = insertCommand(idea, slash, choice.name)
    setSlash(null)
    setIdea(value)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(caret, caret)
    })
  }
  function toggleMotion() {
    setPaused(!paused)
    try {
      localStorage.setItem(motionKey, paused ? 'on' : 'off')
    } catch {}
  }
  const motionLabel = paused ? 'Play animation' : 'Pause animation'

  return (
    <div className="welcome-inner">
      <header className="welcome-nav" ref={header}>
        <div className="wordmark">
          <BrandMark />
          Tandem
        </div>
        {signedOut && (
          <button type="button" className="welcome-login" onClick={() => enter()}>
            Sign in
          </button>
        )}
        <button type="button" id="resume" onClick={() => enter(signedOut)}>
          {signedOut ? 'Sign up' : 'Open workspace'}
        </button>
      </header>
      <div className="welcome-copy" ref={copy}>
        <h1 id="greeting">
          Think in <em>Tandem.</em>
        </h1>
        <form
          className="idea-box"
          onSubmit={(event) => {
            event.preventDefault()
            start(idea.trim())
          }}
        >
          {slash && !!choices.length && <CommandList items={choices} index={index} choose={choose} />}
          <div className="idea-entry">
            {!idea && (
              <span key={focused ? 'hint' : prompt} aria-hidden="true" className="idea-placeholder">
                {focused ? hint : prompts[prompt]}
              </span>
            )}
            <span id="idea-hint" className="sr-only">
              {hint}
            </span>
            <textarea
              ref={input}
              aria-label="Your idea"
              aria-describedby="idea-hint"
              role="combobox"
              aria-controls="mentions"
              aria-autocomplete="list"
              aria-expanded={!!slash && !!choices.length}
              aria-activedescendant={slash && choices.length ? 'suggest-' + index : undefined}
              rows={1}
              maxLength={25000}
              value={idea}
              onChange={(event) => {
                setIdea(event.target.value)
                display(event.target)
              }}
              onClick={(event) => display(event.currentTarget)}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false)
                setSlash(null)
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (slash && choices.length) {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    setSlash(null)
                    return
                  }
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault()
                    const n = choices.length
                    setIndex((index + n + (event.key === 'ArrowDown' ? 1 : -1)) % n)
                    return
                  }
                  if (
                    (event.key === 'Tab' || event.key === 'Enter') &&
                    !event.shiftKey &&
                    !event.metaKey &&
                    !event.ctrlKey
                  ) {
                    event.preventDefault()
                    choose(index)
                    return
                  }
                }
                if (event.key !== 'Enter' || event.shiftKey) return
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }}
            />
          </div>
          <div className="idea-controls">
            {families.length > 0 && (
              <span className="partners" aria-label="Model families" role="group">
                {families.slice(0, 3).map((family) => (
                  <img
                    key={family}
                    src={modelMark(family)}
                    width={32}
                    height={32}
                    data-family={family}
                    alt={family}
                    title={family}
                  />
                ))}
              </span>
            )}
            <button className="start-session" type="submit">
              <span>Start session</span>
              <ArrowRight size={17} aria-hidden />
            </button>
          </div>
        </form>
      </div>
      <Workshop header={header} copy={copy} motion={motion} />
      {!reduced && (
        <button
          type="button"
          className="motion"
          onClick={toggleMotion}
          title={motionLabel}
          aria-label={motionLabel}
        >
          {paused ? (
            <Play size={15} fill="currentColor" />
          ) : (
            <Pause size={15} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  )
}
