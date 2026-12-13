"use client"

import { useOrganizationList, useUser } from "@clerk/nextjs"
import { isClerkAPIResponseError } from "@clerk/nextjs/errors"
import { cn } from "cn"
import { ChevronDown } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useId, useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { TeamPreview } from "./team-preview"

/** Where "continue" goes: the empty memories catalog, which links on to Keys and Connect. */
export const NEXT_STEP_HREF = "/memories"

// Clerk caps teams at 5 members here: the creator plus 4 invites.
const MAX_INVITES = 4
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const roles = [
  { value: "org:member", label: "Member" },
  { value: "org:admin", label: "Admin" },
] as const

type Role = (typeof roles)[number]["value"]
type Invite = { id: number; email: string; role: Role }
type Errors = { name?: string; slug?: string; invites?: Record<number, string>; form?: string }

/** Lowercase letters, digits and single hyphens. Trailing hyphens stay while typing. */
function toSlugInput(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 48)
}

function toSlug(value: string) {
  return toSlugInput(value).replace(/-+$/, "")
}

const emptyInvite = (id: number): Invite => ({ id, email: "", role: "org:member" })

/** The 120px role picker: a real <select> under the design's "Member ⌄" face. */
function RoleSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: Role
  onChange: (role: Role) => void
  label: string
  disabled?: boolean
}) {
  return (
    <div className="relative flex h-8.5 w-26 shrink-0 items-center gap-1 rounded-control border border-input bg-card px-2.5 text-sm has-[select:focus-visible]:border-ring has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-ring sm:w-30">
      {roles.find((r) => r.value === value)?.label}
      <ChevronDown aria-hidden className="size-3.5 text-ink-2" />
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as Role)}
        className="absolute inset-0 cursor-pointer appearance-none bg-card opacity-0 outline-none!"
      >
        {roles.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** People who will be in the team: you plus each distinct valid invite. */
function validInvites(invites: Invite[]) {
  const seen = new Set<string>()
  return invites.filter((i) => {
    const email = i.email.trim().toLowerCase()
    if (!EMAIL_RE.test(email) || seen.has(email)) return false
    seen.add(email)
    return true
  })
}

/**
 * Onboarding step 1: name the team, pick its URL, optionally invite people.
 * The team is a Clerk organization; creating it and sending invites are Clerk
 * calls made with the signed-in user's session. Convex reads the org from the
 * Clerk token once it is active.
 */
function TeamForm() {
  const router = useRouter()
  const { user } = useUser()
  const { isLoaded, createOrganization, setActive, userInvitations } = useOrganizationList({
    userInvitations: true,
  })

  const [name, setName] = useState("")
  const [slug, setSlug] = useState("")
  const [slugEdited, setSlugEdited] = useState(false)
  const [invites, setInvites] = useState<Invite[]>([emptyInvite(0), emptyInvite(1)])
  const [errors, setErrors] = useState<Errors>({})
  const [pending, setPending] = useState<string | null>(null)
  const [failedInvites, setFailedInvites] = useState<string[] | null>(null)
  const [showInvitations, setShowInvitations] = useState(false)

  const id = useId()
  const ids = {
    name: `${id}-name`,
    nameHelp: `${id}-name-help`,
    slug: `${id}-slug`,
    slugError: `${id}-slug-error`,
    invitesHelp: `${id}-invites-help`,
    invitations: `${id}-invitations`,
  }

  const busy = pending !== null || failedInvites !== null
  const people = 1 + validInvites(invites).length

  function updateName(value: string) {
    setName(value)
    if (!slugEdited) setSlug(toSlug(value))
    setErrors((e) => ({ ...e, name: undefined, ...(slugEdited ? {} : { slug: undefined }) }))
  }

  function updateInvite(inviteId: number, patch: Partial<Invite>) {
    setInvites((rows) => {
      const next = rows.map((r) => (r.id === inviteId ? { ...r, ...patch } : r))
      const last = next[next.length - 1]
      if (last.email.trim() && next.length < MAX_INVITES) {
        next.push(emptyInvite(last.id + 1))
      }
      return next
    })
    setErrors((e) => (e.invites?.[inviteId] ? { ...e, invites: { ...e.invites, [inviteId]: "" } } : e))
  }

  function validate(withInvites: boolean) {
    const next: Errors = {}
    if (!name.trim()) next.name = "Give your team a name."
    const finalSlug = toSlug(slug)
    if (!finalSlug) next.slug = "Pick a URL for your team."
    else if (!SLUG_RE.test(finalSlug)) next.slug = "Use lowercase letters, numbers and hyphens."
    if (withInvites) {
      const bad: Record<number, string> = {}
      for (const i of invites) {
        if (i.email.trim() && !EMAIL_RE.test(i.email.trim())) bad[i.id] = "Check this email address."
      }
      if (Object.keys(bad).length) next.invites = bad
    }
    setErrors(next)
    return Object.keys(next).length === 0 ? finalSlug : null
  }

  async function createTeam(withInvites: boolean) {
    if (!isLoaded || busy) return
    const finalSlug = validate(withInvites)
    if (!finalSlug) return

    setPending(withInvites ? "create" : "skip")
    let org
    try {
      org = await createOrganization({ name: name.trim(), slug: finalSlug })
    } catch (err) {
      const e = isClerkAPIResponseError(err) ? err.errors[0] : undefined
      if (e?.meta?.paramName === "slug" || e?.code === "form_identifier_exists") {
        setErrors({ slug: "That URL is taken. Try another." })
      } else if (e?.meta?.paramName === "name") {
        setErrors({ name: e.longMessage ?? e.message })
      } else {
        setErrors({ form: e?.longMessage ?? e?.message ?? "Something went wrong. Try again." })
      }
      setPending(null)
      return
    }

    // The team exists now. Invites that fail don't undo it; they're listed instead.
    const toInvite = withInvites ? validInvites(invites) : []
    const results = await Promise.allSettled(
      toInvite.map((i) => org.inviteMember({ emailAddress: i.email.trim(), role: i.role }))
    )
    const failed = toInvite.filter((_, k) => results[k].status === "rejected").map((i) => i.email.trim())

    await setActive({ organization: org.id })
    if (failed.length) {
      setFailedInvites(failed)
      setPending(null)
      return
    }
    router.push(NEXT_STEP_HREF)
  }

  async function acceptInvitation(invitation: NonNullable<typeof userInvitations.data>[number]) {
    if (!isLoaded || busy) return
    setPending(`accept:${invitation.id}`)
    try {
      await invitation.accept()
      await setActive({ organization: invitation.publicOrganizationData.id })
      router.push(NEXT_STEP_HREF)
    } catch (err) {
      const e = isClerkAPIResponseError(err) ? err.errors[0] : undefined
      setErrors({ form: e?.longMessage ?? e?.message ?? "Couldn't accept that invite. Try again." })
      setPending(null)
    }
  }

  const status =
    pending === "create" || pending === "skip"
      ? "Creating team…"
      : pending?.startsWith("accept:")
        ? "Joining team…"
        : ""

  return (
    <div className="mx-auto grid w-full max-w-325 grid-cols-[minmax(0,1fr)] gap-12 px-4 py-10 sm:px-10 lg:grid-cols-[520px_minmax(0,1fr)] lg:gap-16 lg:px-20 lg:py-14">
      <main className="min-w-0">
        <p className="font-mono text-[11px] leading-4 tracking-[0.08em] text-lamp-ink">STEP 1 OF 3</p>
        <h1 className="mt-2.5 type-h1">Start your team&apos;s memory</h1>
        <p className="mt-2 text-ink-2">
          A team is where your agents share what they learn. Only people and agents in this team can
          see its cards.
        </p>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void createTeam(true)
          }}
        >
          <div className="mt-5.5">
            <label htmlFor={ids.name} className="mb-1.5 block type-small font-medium">
              Team name
            </label>
            <Input
              id={ids.name}
              autoFocus
              autoComplete="organization"
              maxLength={64}
              value={name}
              disabled={busy}
              onChange={(e) => updateName(e.target.value)}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={ids.nameHelp}
            />
            <p id={ids.nameHelp} className={cn("mt-1.5 type-xs", errors.name ? "text-destructive" : "text-ink-3")}>
              {errors.name ?? "Usually your company or project. You can change it later."}
            </p>
          </div>

          <div className="mt-5.5">
            <label htmlFor={ids.slug} className="mb-1.5 block type-small font-medium">
              Team URL
            </label>
            <div
              className={cn(
                "flex h-8.5 w-full min-w-0 items-center rounded-control border border-input bg-card px-2.5 has-[input:focus-visible]:border-ring has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
                errors.slug && "border-destructive",
                busy && "bg-sunken opacity-50"
              )}
            >
              <span aria-hidden className="shrink-0 text-ink-3">
                teambrain.dev/
              </span>
              <input
                id={ids.slug}
                value={slug}
                disabled={busy}
                spellCheck={false}
                autoCapitalize="none"
                onChange={(e) => {
                  setSlug(toSlugInput(e.target.value))
                  setSlugEdited(true)
                  setErrors((e) => ({ ...e, slug: undefined }))
                }}
                aria-invalid={errors.slug ? true : undefined}
                aria-describedby={errors.slug ? ids.slugError : undefined}
                className="h-full min-w-0 flex-1 bg-transparent font-mono text-xs tracking-[-0.02em] text-foreground outline-none!"
              />
            </div>
            {errors.slug && (
              <p id={ids.slugError} className="mt-1.5 type-xs text-destructive">
                {errors.slug}
              </p>
            )}
          </div>

          <fieldset className="mt-5.5" aria-describedby={ids.invitesHelp}>
            <legend className="block type-small font-medium">
              Invite teammates <span className="font-normal text-ink-3">(optional)</span>
            </legend>
            {invites.map((invite, n) => {
              const error = errors.invites?.[invite.id]
              const errorId = `${id}-invite-${invite.id}-error`
              return (
                <div key={invite.id} className="mt-2">
                  <div className="flex gap-2">
                    <Input
                      type="email"
                      aria-label={`Teammate ${n + 1} email`}
                      placeholder="name@company.com"
                      autoComplete="off"
                      value={invite.email}
                      disabled={busy}
                      onChange={(e) => updateInvite(invite.id, { email: e.target.value })}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      className="flex-1"
                    />
                    <RoleSelect
                      label={`Teammate ${n + 1} role`}
                      value={invite.role}
                      disabled={busy}
                      onChange={(role) => updateInvite(invite.id, { role })}
                    />
                  </div>
                  {error && (
                    <p id={errorId} className="mt-1.5 type-xs text-destructive">
                      {error}
                    </p>
                  )}
                </div>
              )
            })}
            <p id={ids.invitesHelp} className="mt-1.5 type-xs text-ink-3">
              They get an email invite. Admins can create and revoke agent keys.
            </p>
          </fieldset>

          {errors.form && (
            <Alert variant="destructive" className="mt-6">
              <AlertDescription className="text-destructive">{errors.form}</AlertDescription>
            </Alert>
          )}

          {failedInvites ? (
            <Alert variant="warning" className="mt-6">
              <AlertTitle>Team created. Some invites didn&apos;t send.</AlertTitle>
              <AlertDescription>
                {failedInvites.join(", ")}. You can invite them again from your team settings.
              </AlertDescription>
              <Link href={NEXT_STEP_HREF} className={cn(buttonVariants(), "mt-2.5 w-fit")}>
                Continue
              </Link>
            </Alert>
          ) : (
            <div className="mt-7.5 flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy} className="h-10 px-4.5">
                {pending === "create" ? "Creating team…" : "Create team and continue"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                className="h-10"
                onClick={() => void createTeam(false)}
              >
                {pending === "skip" ? "Creating team…" : "Skip invites"}
              </Button>
            </div>
          )}
          <p aria-live="polite" className="sr-only">
            {status}
          </p>
        </form>

        <p className="mt-4.5 type-xs text-ink-3">
          Already invited to a team?{" "}
          <button
            type="button"
            aria-expanded={showInvitations}
            aria-controls={ids.invitations}
            onClick={() => setShowInvitations((v) => !v)}
            className="text-lamp-ink hover:text-lamp"
          >
            Accept your invite
          </button>
        </p>
        {showInvitations && (
          <div id={ids.invitations} className="mt-3 rounded-panel border bg-surface p-3">
            {!isLoaded || userInvitations.isLoading ? (
              <p className="type-small text-ink-3">Looking for invites…</p>
            ) : userInvitations.data?.length ? (
              <ul className="flex flex-col gap-2">
                {userInvitations.data.map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate type-small">
                      {inv.publicOrganizationData.name}
                      <span className="text-ink-3">
                        {" "}
                        · {inv.role === "org:admin" ? "Admin" : "Member"}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="accent"
                      disabled={busy}
                      onClick={() => void acceptInvitation(inv)}
                    >
                      {pending === `accept:${inv.id}` ? "Joining…" : "Accept"}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-small text-ink-3">
                No pending invites for {user?.primaryEmailAddress?.emailAddress ?? "your email"}. Ask
                your admin to resend it.
              </p>
            )}
          </div>
        )}
      </main>

      <TeamPreview name={name.trim()} people={people} />
    </div>
  )
}

export { TeamForm }
