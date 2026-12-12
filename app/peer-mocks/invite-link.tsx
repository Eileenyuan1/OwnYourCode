'use client'

/** The invite link, shown once: the raw token is never saved, so it cannot be shown again. */
export function InviteLink({ invitePath }: { invitePath: string }) {
  const url = new URL(invitePath, window.location.origin).href
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Send this link to one classmate. It works for 7 days and is shown only once, so copy it now.
      </p>
      <input
        readOnly
        aria-label="Invite link"
        value={url}
        onFocus={(event) => event.currentTarget.select()}
        className="w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm dark:border-zinc-700"
      />
    </div>
  )
}
