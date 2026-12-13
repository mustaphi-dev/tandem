import { useLayoutEffect, useRef, useState } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  ChevronDown,
  Ellipsis,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Link2,
  List,
  ListOrdered,
  PanelTop,
  Pilcrow,
  Quote,
  Redo2,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { undo, redo, undoDepth, redoDepth } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'
import { format, type Format } from '../format.ts'

type Action = Format | 'image' | 'cover' | 'undo' | 'redo'
type Item = [Action, string, LucideIcon]
const styles: Item[] = [
  ['paragraph', 'Paragraph', Pilcrow],
  ['h1', 'Heading 1', Heading1],
  ['h2', 'Heading 2', Heading2],
  ['h3', 'Heading 3', Heading3],
]
const formatting: Item[] = [
  ['bold', 'Bold', Bold],
  ['italic', 'Italic', Italic],
  ['strike', 'Strikethrough', Strikethrough],
  ['code', 'Inline code', Code],
  ['list', 'Bulleted list', List],
  ['numbered', 'Numbered list', ListOrdered],
  ['quote', 'Block quote', Quote],
  ['link', 'Insert link', Link2],
]
const history: Item[] = [
  ['undo', 'Undo', Undo2],
  ['redo', 'Redo', Redo2],
]
type Props = {
  view: EditorView
  hasCover: boolean
  choose: (cover: boolean) => void
  busy: boolean
}

export function DraftToolbar({ view, hasCover, choose, busy }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(bar.current!)
    return () => observer.disconnect()
  }, [])
  const compact = width < 550
  const main = formatting.filter(([id]) => {
    if (!compact) return true
    if (id === 'link') return width >= 348
    if (id === 'numbered') return width >= 314
    if (id === 'list') return width >= 280
    return id === 'bold' || id === 'italic'
  })
  const more = formatting.filter((item) => !main.includes(item)).concat(history)
  function apply(action: Action) {
    if (action === 'cover' || action === 'image') return choose(action === 'cover')
    if (action === 'undo') undo(view)
    else if (action === 'redo') redo(view)
    else view.dispatch(format(view.state, action))
    view.focus()
  }
  function disabled(id: Action) {
    if (id === 'undo') return !undoDepth(view.state)
    if (id === 'redo') return !redoDepth(view.state)
    return busy && (id === 'image' || id === 'cover')
  }
  function button([id, label, Icon]: Item) {
    return (
      <button
        type="button"
        key={id}
        disabled={disabled(id)}
        aria-label={label}
        title={label}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => apply(id)}
      >
        <Icon />
      </button>
    )
  }
  function menu(label: string, items: Item[], style = false) {
    return (
      <Menu.Root modal={false}>
        <Menu.Trigger title={label} aria-label={label} className={style ? 'style-picker' : ''}>
          {style ? (
            <>
              Aa
              <ChevronDown />
            </>
          ) : (
            <Ellipsis />
          )}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align={style ? 'start' : 'end'}
            sideOffset={6}
            collisionPadding={8}
            className="action-menu format-menu"
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              view.focus()
            }}
          >
            {items.map(([id, name, Icon]) => (
              <Menu.Item key={id} disabled={disabled(id)} onSelect={() => apply(id)}>
                <Icon />
                {name}
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    )
  }
  return (
    <div className="format-bar" ref={bar} role="group" aria-label="Formatting">
      {menu('Text style', styles, true)}
      <span />
      {main.map(button)}
      <span />
      {button(['image', 'Insert image', ImagePlus])}
      {button(['cover', hasCover ? 'Change cover' : 'Add cover', PanelTop])}
      {compact ? (
        menu('More formatting', more)
      ) : (
        <>
          <span />
          {history.map(button)}
        </>
      )}
    </div>
  )
}
