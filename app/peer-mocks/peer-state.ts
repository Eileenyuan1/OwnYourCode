// Lives outside actions.ts because a 'use server' file may only export async functions.
export type PeerActionState = { status: 'idle' } | { status: 'error'; error: string }

/** `invitePath` holds the raw invite token, so it is shown once and never saved. */
export type InviteState =
  PeerActionState | { status: 'created'; sessionId: string; invitePath: string }

export const initialPeerActionState: PeerActionState = { status: 'idle' }

export const initialInviteState: InviteState = { status: 'idle' }
