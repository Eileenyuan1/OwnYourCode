import type { FollowUpAnswer } from '@/lib/rules/learn'

// Lives outside actions.ts because a 'use server' file may only export async functions.

export type LessonState = { status: 'idle' } | { status: 'error'; error: string }

export type FollowUpState =
  | { status: 'idle' }
  | { status: 'answered'; question: string; answer: FollowUpAnswer }
  | { status: 'error'; error: string }

export type QuizState =
  | { status: 'idle' }
  | {
      status: 'graded'
      results: { correct: boolean; answerIndex: number }[]
      /** False for a retake, which does not change mastery. */
      recorded: boolean
    }
  | { status: 'error'; error: string }
