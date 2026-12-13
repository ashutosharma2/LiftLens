import { Download } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { PASSWORD_RULES } from '../auth/amplify'
import { authErrorMessage } from '../auth/errors'
import { account } from '../auth/session'
import { useSession } from '../auth/sessionContext'
import { download, toCsv, toJson } from '../history/exportData'
import { Button, Field, Notice, Rule } from '../ui/kit'
import { motionSettingOn, setMotionSetting, systemReducesMotion } from '../ui/motion'

type Result = { tone: 'info' | 'error'; text: string } | null

/** Profile, password, motion, privacy, data, signing out and credits. */
export function Settings() {
  return (
    <>
      <title>Settings | LiftLens</title>
      <h1 className="py-10 text-title leading-tight lg:pt-14">Settings</h1>
      <Section title="Profile" text="Your name is only used to greet you. It's kept with your account, not with your check-ins.">
        <ProfileForm />
      </Section>
      <Section title="Password" text="You stay signed in on this device.">
        <PasswordForm />
      </Section>
      <Section title="Motion" text="Scanning, rolling numbers and page transitions.">
        <MotionSwitch />
      </Section>
      <Section title="Privacy" text="What LiftLens keeps, and what never leaves this device.">
        <Privacy />
      </Section>
      <Section title="Your data" text="Everything the app holds about your check-ins, as a file.">
        <Data />
      </Section>
      <Section title="Sign out" text="Sign out everywhere if you've used LiftLens on a device you no longer have.">
        <SignOut />
      </Section>
      <Section title="Credits" text="Other people's work in LiftLens.">
        <Credits />
      </Section>
    </>
  )
}

function Section({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section>
      <Rule />
      <div className="grid gap-6 py-10 lg:grid-cols-[18rem_1fr] lg:gap-16">
        <div>
          <h2 className="text-lg">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-faint">{text}</p>
        </div>
        <div className="max-w-lg">{children}</div>
      </div>
    </section>
  )
}

function ProfileForm() {
  const { profile, setProfile } = useSession()
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const name = draft ?? profile.name
  const changed = name.trim() !== profile.name

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await account.saveName(name.trim())
      setProfile({ ...profile, name: name.trim() })
      setDraft(null)
      setResult({ tone: 'info', text: name.trim() ? 'Name saved.' : 'Name removed.' })
    } catch (err) {
      setResult({ tone: 'error', text: authErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Name" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setDraft(e.target.value)} />
      <Field label="Email" type="email" value={profile.email} disabled readOnly />
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <Button type="submit" variant="secondary" disabled={busy || !changed}>
        {busy ? 'Saving…' : 'Save name'}
      </Button>
    </form>
  )
}

function PasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await account.changePassword(current, next)
      setCurrent('')
      setNext('')
      setResult({ tone: 'info', text: 'Password changed.' })
    } catch (err) {
      const wrong = err instanceof Error && err.name === 'NotAuthorizedException'
      setResult({ tone: 'error', text: wrong ? 'Your current password is incorrect.' : authErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        required
        hint={PASSWORD_RULES}
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <Button type="submit" variant="secondary" disabled={busy || !current || !next}>
        {busy ? 'Changing…' : 'Change password'}
      </Button>
    </form>
  )
}

function MotionSwitch() {
  const [on, setOn] = useState(motionSettingOn)

  return (
    <>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-6">
        <span>Animations</span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => {
            setMotionSetting(e.target.checked)
            setOn(e.target.checked)
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="relative h-7 w-12 rounded-full bg-line transition-colors duration-200 peer-checked:bg-deep peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-ink after:transition-transform after:duration-300 after:ease-settle peer-checked:after:translate-x-5"
        />
      </label>
      {on && systemReducesMotion() && (
        <p className="mt-2 text-sm leading-relaxed text-faint">Your device asks for less motion, so animations stay off here too.</p>
      )}
    </>
  )
}

function Privacy() {
  const facts = [
    { title: 'Your photos stay here', text: 'They are measured in this browser, held in memory while you check in, then dropped. They are never uploaded or saved.' },
    {
      title: 'What is saved',
      text: 'For each check-in: when it happened, the widths and arm angle from its three photos, and the ratio worked out from them.',
    },
    { title: 'Who can see it', text: 'Only your account can load your check-ins. The server takes your identity from your sign-in, never from what the page sends.' },
  ]
  return (
    <dl className="space-y-5">
      {facts.map(({ title, text }) => (
        <div key={title}>
          <dt className="font-medium">{title}</dt>
          <dd className="mt-0.5 leading-relaxed text-muted">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

function Data() {
  const { history } = useSession()
  const count = history?.measurements.length ?? 0
  const save = (extension: 'csv' | 'json', type: string, text: string) =>
    download(`liftlens-${new Date().toISOString().slice(0, 10)}.${extension}`, type, text)

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={count === 0}
          onClick={() => save('csv', 'text/csv', toCsv(history!))}
        >
          <Download aria-hidden className="size-4" /> Download CSV
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={count === 0}
          onClick={() => save('json', 'application/json', toJson(history!))}
        >
          <Download aria-hidden className="size-4" /> Download JSON
        </Button>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-faint">
        {history && count === 0 ? "There's nothing to download until your first check-in. " : ''}
        Deleting check-ins isn't possible in the app yet.
      </p>
    </>
  )
}

function SignOut() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onSignOut(everywhere: boolean) {
    setBusy(true)
    setError('')
    try {
      await account.signOut(everywhere)
      navigate('/signin', { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onSignOut(false)}>
          Sign out
        </Button>
        <Button type="button" variant="quiet" disabled={busy} onClick={() => onSignOut(true)}>
          Sign out everywhere
        </Button>
      </div>
      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
    </>
  )
}

/** The figure's licence (CC BY 4.0) asks for this credit wherever it's used. */
function Credits() {
  const link = 'text-ink underline decoration-deep underline-offset-4 transition-colors hover:decoration-accent'
  return (
    <p className="leading-relaxed text-muted">
      The muscles on the body map are adapted from{' '}
      <a href="https://github.com/robin38n/human-muscle-rig" className={link}>
        human-muscle-rig
      </a>{' '}
      © 2026 Robin Neubauer, licensed under{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/" className={link}>
        CC BY 4.0
      </a>
      . That work is adapted from{' '}
      <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" className={link}>
        BodyParts3D
      </a>
      , © The Database Center for Life Science, licensed under CC Attribution 4.0 International. For LiftLens they were reposed, reshaped and
      resculpted. The head was made with MakeHuman (CC0).
    </p>
  )
}
