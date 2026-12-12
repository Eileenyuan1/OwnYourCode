'use client'

import { useActionState } from 'react'
import { createInviteAction, revokeInterviewerAction } from './actions'
import { InviteLink } from './invite-link'
import { initialInviteState, initialPeerActionState } from './peer-state'

const BUTTON =
  'rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700'

/** The candidate's invite and revoke buttons. */
export function CandidateControls({
  sessionId,
  hasInterviewer,
}: {
  sessionId: string
  hasInterviewer: boolean
}) {
  const [invite, inviteAction, invitePending] = useActionState(
    () => createInviteAction(sessionId),
    initialInviteState,
  )
  const [revoke, revokeAction, revokePending] = useActionState(
    () => revokeInterviewerAction(sessionId),
    initialPeerActionState,
  )

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex gap-2">
        <form action={inviteAction}>
          <button type="submit" disabled={invitePending} className={BUTTON}>
            New invite link
          </button>
        </form>
        {hasInterviewer && (
          <form action={revokeAction}>
            <button type="submit" disabled={revokePending} className={BUTTON}>
              Revoke interviewer
            </button>
          </form>
        )}
      </div>
      {invite.status === 'created' && <InviteLink invitePath={invite.invitePath} />}
      {invite.status === 'error' && (
        <p className="text-red-600 dark:text-red-400">{invite.error}</p>
      )}
      {revoke.status === 'error' && (
        <p className="text-red-600 dark:text-red-400">{revoke.error}</p>
      )}
    </div>
  )
}
