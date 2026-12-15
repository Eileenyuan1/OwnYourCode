// Lives outside actions.ts because a 'use server' file may only export async functions.
export type AiMockActionState = { status: 'idle' } | { status: 'error'; error: string }

export const initialAiMockState: AiMockActionState = { status: 'idle' }
