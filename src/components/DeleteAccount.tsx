import { useRef, useState } from 'react'
import { signOut } from '../account.ts'
import { request } from '../openrouter.ts'
import type { Store } from '../store.ts'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

const phrase = 'delete my account'

export function DeleteForm({
  store,
  close,
}: {
  store: Pick<Store, 'backup' | 'runs'>
  close: () => void
}) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    // A reply still arriving would be counted after the account is gone.
    if (store.runs.size) return setError('A model is still replying. Stop it or wait, then try again.')
    setBusy(true)
    setError('')
    try {
      await request('account', { confirm: phrase }, AbortSignal.timeout(40000), 'DELETE')
    } catch (reason) {
      setBusy(false)
      return setError(
        reason instanceof Error ? reason.message : 'Couldn’t delete your account. Try again.',
      )
    }
    sessionStorage.clear()
    for (const key of Object.keys(localStorage))
      if (key.startsWith('tandem.')) localStorage.removeItem(key)
    // The sign-in is already gone, so signing out can fail. This only clears the browser.
    await signOut().catch(() => {})
    location.replace('/')
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (typed.trim().toLowerCase() === phrase && !busy) void remove()
      }}
    >
      <div className="modal-body delete-account">
        <p>This can’t be undone. It deletes your sign-in, settings, files and every session you own.</p>
        <ul>
          <li>People you shared sessions with lose them, and your public pages come down.</li>
          <li>
            Messages you sent in other people’s sessions stay, shown as from “Former member”. What you
            wrote may still identify you.
          </li>
          <li>Copies stay in our backups for up to 1 day.</li>
          <li>
            We may keep a small record for 12 months to stop repeat use of the free allowance. It doesn’t
            contain your email.
          </li>
          <li>
            If you connected OpenRouter, its key still works there until you delete it at{' '}
            <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
              openrouter.ai/keys
            </a>
            . API keys you added keep working too, until you delete them where you made them.
          </li>
        </ul>
        <Button variant="outline" type="button" onClick={store.backup}>
          Download workspace first
        </Button>
        <label>
          Type “{phrase}” to confirm
          <input value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="modal-footer">
        <Button variant="outline" type="button" onClick={close}>
          Cancel
        </Button>
        <Button
          className="danger-confirm"
          type="submit"
          disabled={busy || typed.trim().toLowerCase() !== phrase}
        >
          {busy ? 'Deleting…' : 'Delete account'}
        </Button>
      </footer>
    </form>
  )
}

export function DeleteAccount({ store }: { store: Store }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  return (
    <>
      <Button ref={trigger} variant="outline" className="delete-open" onClick={() => setOpen(true)}>
        Delete…
      </Button>
      {open && (
        <Dialog title="Delete your account?" close={close}>
          <DeleteForm store={store} close={close} />
        </Dialog>
      )}
    </>
  )
}
