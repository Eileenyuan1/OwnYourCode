'use server'

import type { AiMockActionState } from './ai-mock-state'

export async function createAiMockAction(_repoId: string): Promise<AiMockActionState> {
  throw new Error('not implemented')
}

export async function submitAnswerAction(
  _sessionId: string,
  _questionId: string,
  _state: AiMockActionState,
  _formData: FormData,
): Promise<AiMockActionState> {
  throw new Error('not implemented')
}
