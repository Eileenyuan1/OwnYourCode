'use server'

import type { InviteState, PeerActionState } from './peer-state'

/** PRD F7: the repo owner creates a Peer Mock session and gets its invite link once. */
export async function createPeerMockAction(repoId: string): Promise<InviteState> {
  void repoId
  throw new Error('not implemented')
}

/** Replaces the invite link of the candidate's session, for example after a revoke. */
export async function createInviteAction(sessionId: string): Promise<InviteState> {
  void sessionId
  throw new Error('not implemented')
}

export async function revokeInterviewerAction(sessionId: string): Promise<PeerActionState> {
  void sessionId
  throw new Error('not implemented')
}

/** Joins as the interviewer and opens the session. */
export async function joinPeerMockAction(token: string): Promise<PeerActionState> {
  void token
  throw new Error('not implemented')
}

export async function rateAnswerAction(
  sessionId: string,
  questionId: string,
  _state: PeerActionState,
  formData: FormData,
): Promise<PeerActionState> {
  void sessionId
  void questionId
  void formData
  throw new Error('not implemented')
}

export async function completePeerMockAction(sessionId: string): Promise<PeerActionState> {
  void sessionId
  throw new Error('not implemented')
}
