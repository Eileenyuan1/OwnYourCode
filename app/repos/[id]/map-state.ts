// Lives outside actions.ts because a 'use server' file may only export async functions.
export type MapState = { status: 'idle' } | { status: 'error'; error: string }

export const initialMapState: MapState = { status: 'idle' }
