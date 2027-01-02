import { useRef, useState } from 'react'
import { currentUser } from '../account.ts'
import type { Store } from '../store.ts'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Onlookers } from './Onlookers'
import './lock.css'

function Pin({
  label,
  value,
  change,
  input,
  bad,
}: {
  label: string
  value: string
  change: (pin: string) => void
  input?: React.Ref<HTMLInputElement>
  bad?: boolean
}) {
  return (
    <label className="pin">
      {label}
      {/* Not a password field, so browsers don't offer to save the PIN next to the account password. */}
      <input
        ref={input}
        inputMode="numeric"
        autoComplete="off"
        data-1p-ignore=""
        data-lpignore="true"
        maxLength={4}
        aria-invalid={bad || undefined}
        value={value}
        onChange={(e) => change(e.target.value.replace(/\D/g, '').slice(0, 4))}
      />
    </label>
  )
}

/** Creates the PIN with the first locked session, asks for it to open them, or replaces a forgotten one. */
export function LockDialog({ store }: { store: Store }) {
  const [forgot, setForgot] = useState(false)
  const creating = !store.lock.pin
  const [pin, setPin] = useState('')
  const [again, setAgain] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const close = () => {
    store.locking = undefined
    store.show(null)
  }
  async function submit(value = pin) {
    if (busy) return
    if (value.length !== 4) return setError('Enter 4 digits.')
    if (creating && value !== again) return setError('The PINs don’t match.')
    setBusy(true)
    setError('')
    try {
      if (forgot) {
        const email = (await currentUser())?.email || ''
        await store.setPin(value, email, password)
        await store.openLocked(value)
      } else if (creating) {
        const session = store.locking
        await store.setPin(value)
        store.locking = undefined
        store.show(null)
        if (session) await store.lockSession(session)
        return
      } else await store.openLocked(value)
      close()
    } catch (e) {
      setError((e as Error).message)
      if (!forgot) setPin('')
      setBusy(false)
      first.current?.focus()
    }
  }
  return (
    <Dialog
      key={String(forgot)}
      title={creating ? 'Create a PIN' : forgot ? 'Reset your PIN' : 'Enter your PIN'}
      close={close}
      initialFocus={first}
    >
      <form
        className="lock-form"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="lock-crew tandem">
          <Onlookers eyes={pin || again || password ? 'shut' : 'open'} />
        </div>
        <div className="modal-body">
          {creating && <p>You’ll need it to open locked sessions.</p>}
          <Pin
            input={first}
            label={creating || forgot ? 'New PIN' : 'PIN'}
            value={pin}
            bad={!!error}
            change={(value) => {
              setPin(value)
              setError('')
              if (value.length === 4 && !creating && !forgot) void submit(value)
            }}
          />
          {creating && <Pin label="Repeat PIN" value={again} bad={!!error} change={setAgain} />}
          {forgot && (
            <label className="pin">
              Your Tandem password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <p role="alert" className="lock-error">
            {error}
          </p>
        </div>
        <footer className="modal-footer">
          {!creating && !forgot && (
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setForgot(true)
                setError('')
                setPin('')
              }}
            >
              Forgot PIN?
            </Button>
          )}
          <Button type="submit" disabled={busy || (forgot && !password)}>
            {creating ? 'Lock session' : forgot ? 'Reset PIN' : 'Open'}
          </Button>
        </footer>
      </form>
    </Dialog>
  )
}
