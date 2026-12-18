import { useEffect, useRef, useState } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  ArrowRight,
  Check,
  ChevronDown,
  GitMerge,
  Pause,
  Play,
  ScanEye,
  Split,
  Workflow,
} from 'lucide-react'
import { modes, readCommand } from '../workspace.js'
import { modelMark } from '../marks.ts'

const icons = { Workflow, Split, ScanEye, GitMerge }
const prompts = [
  'What should we work on together?',
  'Ask one model to draft and another to critique.',
  'Compare two approaches to a product launch.',
  'Turn a conversation into a shared brief.',
]
const motionKey = 'tandem.motion'

function ModeMenu({ mode, choose }: { mode: string; choose: (mode: string) => void }) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="idea-mode" aria-label={'Collaboration mode, ' + mode}>
        {mode}
        <ChevronDown size={15} aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="idea-modes"
          side="bottom"
          align="start"
          sideOffset={10}
          collisionPadding={12}
          aria-label="Collaboration mode"
        >
          <Menu.RadioGroup value={mode} onValueChange={choose}>
            {Object.entries(modes).map(([name, [icon, description]]) => {
              const Icon = icons[icon as keyof typeof icons]
              return (
                <Menu.RadioItem key={name} value={name} className="idea-choice" textValue={name}>
                  <Icon size={18} aria-hidden />
                  <span>
                    {name}
                    <small>{description}</small>
                  </span>
                  <Menu.ItemIndicator>
                    <Check size={16} aria-hidden />
                  </Menu.ItemIndicator>
                </Menu.RadioItem>
              )
            })}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

type Props = {
  signedOut: boolean
  draft?: { text: string; mode?: string }
  defaultMode?: string
  families?: string[]
  enter: (signup?: boolean) => void
  start: (idea: string, mode?: string) => void
}

export function Welcome({
  signedOut,
  draft,
  defaultMode = 'Co-create',
  families = ['GPT', 'DeepSeek', 'Mistral'],
  enter,
  start,
}: Props) {
  const scene = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState(draft?.mode)
  const [idea, setIdea] = useState(draft?.text ?? '')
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
  const [animate, setAnimate] = useState<(play: boolean) => void>()
  const motion = !paused && !reduced
  const command = readCommand(idea, mode ?? defaultMode)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    preference.addEventListener('change', () => setReduced(preference.matches), { signal })
    void import('../space/stage.ts')
      .then(async ({ mountStudio }) => {
        if (signal.aborted) return
        const play = await mountStudio(scene.current!, copy.current!, header.current!, signal)
        if (!signal.aborted) setAnimate(() => play)
      })
      .catch(() => setAnimate(undefined))
    return () => controller.abort()
  }, [])
  useEffect(() => {
    animate?.(motion)
  }, [animate, motion])
  useEffect(() => {
    if (idea || focused || !motion) return
    const timer = setInterval(() => {
      if (!document.hidden) setPrompt((i) => (i + 1) % prompts.length)
    }, 5200)
    return () => clearInterval(timer)
  }, [idea, focused, motion])

  function choose(next: string) {
    if (command.command) setIdea(command.body)
    setMode(next)
    requestAnimationFrame(() => input.current?.focus())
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
          <img src="/assets/mark.svg" width="35" height="35" alt="" />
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
            start(idea.trim(), mode)
          }}
        >
          <div className="idea-entry">
            {!idea && (
              <span key={prompt} aria-hidden="true" className="idea-placeholder">
                {prompts[prompt]}
              </span>
            )}
            <textarea
              ref={input}
              aria-label="Your idea"
              rows={2}
              maxLength={25000}
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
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
            <ModeMenu mode={command.mode} choose={choose} />
            <button className="start-session" type="submit">
              Start session
              <ArrowRight size={17} aria-hidden />
            </button>
          </div>
        </form>
      </div>
      <div className="scene" ref={scene} aria-hidden="true" />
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
