// A stand-in for the Anthropic Messages API, for E2E only. The production build reaches it
// through ANTHROPIC_BASE_URL, so the app code under test is unchanged and no real Claude call
// is ever made. It never calls a tool: every reply is a final answer (stop_reason end_turn).
//
// Replies are chosen from the trusted system prompt, which the app writes itself:
// - peer mock questions (the task mentions a reference answer),
// - AI mock questions,
// - AI mock grading: an answer containing "not sure" is unclear and gets a follow-up;
//   a follow-up answer and any other answer are consistent.
import { createServer } from 'node:http'

const port = Number(process.env.FAKE_ANTHROPIC_PORT ?? 3101)

const QUESTION_COUNT = 5

function peerQuestions() {
  return {
    questions: Array.from({ length: QUESTION_COUNT }, (_, i) => ({
      topic: (i % 2) + 1,
      question: `Peer question ${i + 1}?`,
      referenceAnswer: `Reference answer ${i + 1}.`,
      citations: ['src/auth.ts:1-2'],
    })),
  }
}

function aiMockQuestions() {
  return {
    questions: Array.from({ length: QUESTION_COUNT }, (_, i) => ({
      topic: (i % 2) + 1,
      question: `AI question ${i + 1}?`,
      citations: ['src/auth.ts:1-2'],
    })),
  }
}

function grade(prompt) {
  if (prompt.includes('"followUpAnswer"')) {
    return { verdict: 'consistent', citation: 'src/auth.ts:2', feedback: 'Specific now.' }
  }
  if (prompt.includes('not sure')) {
    return {
      verdict: 'unclear',
      citation: 'src/auth.ts:1',
      feedback: 'Too vague to check.',
      followUp: 'Which file signs the token?',
    }
  }
  return { verdict: 'consistent', citation: 'src/auth.ts:1-2', feedback: 'Matches the code.' }
}

function replyFor({ system, messages }) {
  const task = typeof system === 'string' ? system : JSON.stringify(system ?? '')
  const first = messages?.[0]?.content
  const prompt = typeof first === 'string' ? first : JSON.stringify(first ?? '')
  if (task.includes('checking a student')) return grade(prompt)
  if (task.includes('reference answer')) return peerQuestions()
  if (task.includes('interview questions')) return aiMockQuestions()
  return null
}

function message(text) {
  return {
    id: `msg_e2e_${Date.now()}`,
    type: 'message',
    role: 'assistant',
    model: 'claude-e2e-fake',
    content: [{ type: 'text', text }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'req_e2e' })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true })
  if (req.method !== 'POST' || !req.url?.startsWith('/v1/messages')) {
    return send(res, 404, { type: 'error', error: { type: 'not_found_error', message: 'nope' } })
  }
  let raw = ''
  req.on('data', (chunk) => (raw += chunk))
  req.on('end', () => {
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return send(res, 400, { type: 'error', error: { type: 'invalid_request_error' } })
    }
    const reply = replyFor(body)
    if (!reply) {
      return send(res, 400, {
        type: 'error',
        error: {
          type: 'invalid_request_error',
          message: 'The E2E fake has no reply for this task.',
        },
      })
    }
    send(res, 200, message(JSON.stringify(reply)))
  })
}).listen(port, '127.0.0.1', () => console.log(`fake Anthropic API on 127.0.0.1:${port}`))
