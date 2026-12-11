import { githubUrl } from '@/app/repos/[id]/knowledge-map-view'
import { formatCitation } from '@/lib/rules/citations'
import type { PeerMockView } from '@/lib/services/peer-mock'
import { CandidateControls } from './candidate-controls'
import { CompleteForm } from './complete-form'
import { RateAnswerForm } from './rate-answer-form'

const STATUS: Record<PeerMockView['status'], string> = {
  not_started: 'Waiting for an interviewer',
  in_progress: 'In progress',
  completed: 'Completed',
}

/**
 * One Peer Mock session, for the candidate or the interviewer. The service already left out
 * what this user may not see. Questions and answers are model output, so they render as text.
 */
export function PeerMockSessionView({ view }: { view: PeerMockView }) {
  const isInterviewer = view.role === 'interviewer'
  const canRate = isInterviewer && view.status === 'in_progress'

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">
          Peer mock on <span className="font-mono">{`${view.repo.owner}/${view.repo.name}`}</span>
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {STATUS[view.status]}
          {isInterviewer ? ' · You are the interviewer' : ''}
        </p>
      </div>

      {view.role === 'candidate' && view.status !== 'completed' && (
        <section className="flex flex-col gap-2">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {view.hasInterviewer
              ? 'A classmate has joined. Answer their questions over your own call.'
              : view.inviteExpiresAt
                ? `Invite link valid until ${view.inviteExpiresAt.toUTCString()}.`
                : 'No active invite link.'}{' '}
            Reference answers and ratings appear here once the interviewer completes the session.
          </p>
          <CandidateControls sessionId={view.id} hasInterviewer={view.hasInterviewer} />
        </section>
      )}

      <ol className="flex flex-col gap-4">
        {view.questions.map((question, i) => (
          <li
            key={question.id}
            className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800"
          >
            <p className="text-xs text-zinc-500 uppercase">{question.topicTitle}</p>
            <h2 className="mt-1 font-medium">
              {i + 1}. {question.prompt}
            </h2>
            {question.answer && (
              <div className="mt-3 flex flex-col gap-2">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  <span className="font-medium">Reference answer: </span>
                  {question.answer.referenceAnswer}
                </p>
                <ul className="flex flex-wrap gap-2">
                  {question.answer.citations.map((citation) => (
                    <li key={formatCitation(citation)}>
                      <a
                        href={githubUrl(view.repo.owner, view.repo.name, citation)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-zinc-300 px-2 py-0.5 font-mono text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
                      >
                        {formatCitation(citation)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {canRate ? (
              <RateAnswerForm
                sessionId={view.id}
                questionId={question.id}
                current={question.rating}
              />
            ) : (
              question.rating && (
                <p className="mt-3 text-sm">
                  <span className="font-medium capitalize">{question.rating.rating}</span>
                  {question.rating.note && ` · ${question.rating.note}`}
                </p>
              )
            )}
          </li>
        ))}
      </ol>

      {canRate && <CompleteForm sessionId={view.id} />}
    </div>
  )
}
