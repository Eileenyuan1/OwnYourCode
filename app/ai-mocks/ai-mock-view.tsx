import { CitationLinks } from '@/app/citation-links'
import { MockNav } from '@/app/mock-nav'
import type { Verdict } from '@/lib/rules/ai-mock'
import type { AiMockReport, AiMockView, ReportTurn } from '@/lib/services/ai-mock'
import { AnswerForm } from './answer-form'

const VERDICT_LABELS: Record<Verdict, string> = {
  consistent: 'Consistent',
  unclear: 'Unclear',
  contradicts: 'Contradicts code',
}

const VERDICT_STYLES: Record<Verdict, string> = {
  consistent: 'text-green-700 dark:text-green-400',
  unclear: 'text-amber-700 dark:text-amber-400',
  contradicts: 'text-red-700 dark:text-red-400',
}

function Heading({ repo, title }: { repo: AiMockView['repo']; title: string }) {
  return (
    <h1 className="text-2xl font-semibold">
      {title} on <span className="font-mono">{`${repo.owner}/${repo.name}`}</span>
    </h1>
  )
}

/**
 * The interview in progress: the current question with an answer box, and the answers so
 * far. Verdicts wait for the report. Questions are model output, so they render as text.
 */
export function AiMockSessionView({ view }: { view: AiMockView }) {
  const { turn } = view
  const current = turn && view.asked.find((question) => question.id === turn.questionId)
  const history = view.asked.filter((question) => question.answer !== null)

  return (
    <div className="flex flex-col gap-6">
      <MockNav repo={view.repo} />
      <Heading repo={view.repo} title="AI mock interview" />

      {turn && current && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 uppercase">
            {turn.stage === 'follow_up'
              ? `Follow-up on question ${current.number} of ${view.total}`
              : `Question ${current.number} of ${view.total}`}
          </p>
          <p className="text-xs text-zinc-500">{current.topicTitle}</p>
          <h2 className="font-medium">{turn.prompt}</h2>
          <AnswerForm key={`${turn.questionId}-${turn.stage}`} sessionId={view.id} turn={turn} />
        </section>
      )}

      {view.total === 0 && (
        <p role="status" className="text-zinc-600 dark:text-zinc-400">
          The questions of this interview were removed when the repo&apos;s knowledge map was
          rebuilt. Start a new AI mock from the repo page.
        </p>
      )}

      {history.length > 0 && (
        <section aria-labelledby="answers" className="flex flex-col gap-3">
          <h2 id="answers" className="text-lg font-semibold">
            Your answers so far
          </h2>
          <ol className="flex flex-col gap-3">
            {history.map((question) => (
              <li key={question.id} className="flex flex-col gap-1 text-sm">
                <p className="font-medium">
                  {question.number}. {question.prompt}
                </p>
                <p className="whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
                  {question.answer}
                </p>
                {question.followUp?.answer && (
                  <>
                    <p className="font-medium">Follow-up: {question.followUp.prompt}</p>
                    <p className="whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
                      {question.followUp.answer}
                    </p>
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

function TurnResult({
  repo,
  label,
  turn,
}: {
  repo: AiMockReport['repo']
  label: string
  turn: ReportTurn & { prompt: string }
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">
        {label}
        {turn.prompt}
      </h3>
      <p className="text-sm whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">
        <span className="font-medium">Your answer: </span>
        {turn.answer}
      </p>
      <p className={`text-sm font-medium ${VERDICT_STYLES[turn.verdict]}`}>
        {VERDICT_LABELS[turn.verdict]}
      </p>
      <p className="text-sm">{turn.feedback}</p>
      <CitationLinks
        owner={repo.owner}
        name={repo.name}
        commitSha={repo.commitSha}
        citations={[turn.citation]}
      />
    </div>
  )
}

/** §5.2 points with a sign: +10, +3, or −10 (a true minus sign). */
function formatPoints(points: number): string {
  return points < 0 ? `−${Math.abs(points)}` : `+${points}`
}

/**
 * PRD F5 final report: each question with its verdict and cited lines, the contradictions,
 * and weak topics. All model text renders as plain text, never as HTML.
 */
export function AiMockReportView({ report }: { report: AiMockReport }) {
  const { repo } = report
  return (
    <div className="flex flex-col gap-8">
      <MockNav repo={repo} />
      <div className="flex flex-col gap-2">
        <Heading repo={repo} title="AI mock report" />
        <p className="text-zinc-600 dark:text-zinc-400">
          Completed. Each question scores its final verdict once (§5.2), and each verdict links to
          the code it was checked against.
        </p>
      </div>

      <section aria-labelledby="contradictions" className="flex flex-col gap-3">
        <h2 id="contradictions" className="text-xl font-semibold">
          Contradictions
        </h2>
        {report.contradictions.length === 0 ? (
          <p className="text-zinc-600 dark:text-zinc-400">No answer contradicted the code.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {report.contradictions.map((item, i) => (
              <li key={i} className="flex flex-col gap-1 text-sm">
                <p className="font-medium">
                  Question {item.number}: {item.prompt}
                </p>
                <p>{item.feedback}</p>
                <CitationLinks
                  owner={repo.owner}
                  name={repo.name}
                  commitSha={repo.commitSha}
                  citations={[item.citation]}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="weak" className="flex flex-col gap-3">
        <h2 id="weak" className="text-xl font-semibold">
          Weak topics
        </h2>
        {report.weakTopics.length === 0 ? (
          <p className="text-zinc-600 dark:text-zinc-400">No weak topics right now.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {report.weakTopics.map((topic) => (
              <li key={topic.title} className="flex gap-3 text-sm">
                <span>{topic.title}</span>
                <span className="text-zinc-600 dark:text-zinc-400">{`${topic.score} / 100`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="questions" className="flex flex-col gap-3">
        <h2 id="questions" className="text-xl font-semibold">
          Questions
        </h2>
        <ol className="flex flex-col gap-4">
          {report.questions.map((question) => (
            <li
              key={question.number}
              aria-label={`Question ${question.number}`}
              className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs text-zinc-500 uppercase">{question.topicTitle}</p>
                <p className={`text-sm font-semibold ${VERDICT_STYLES[question.score.verdict]}`}>
                  {`Score: ${formatPoints(question.score.points)} (${VERDICT_LABELS[question.score.verdict]})`}
                </p>
              </div>
              <TurnResult repo={repo} label={`${question.number}. `} turn={question} />
              {question.followUp && (
                <TurnResult repo={repo} label="Follow-up: " turn={question.followUp} />
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
