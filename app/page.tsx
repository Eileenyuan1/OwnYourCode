import { Suspense } from 'react'
import { HomeCta, HomeCtaFallback } from './home-cta'

// `ready: false` features show a "Coming soon" label until they ship.
const features = [
  {
    title: 'Learn mode',
    ready: false,
    body: 'Claude explains each topic of your project using your own files, with a citation for every claim, then quizzes you.',
  },
  {
    title: 'AI mock interview',
    ready: false,
    body: 'Answer questions grounded in your code. Each answer is checked against the repo: consistent, contradicts the code, or unclear.',
  },
  {
    title: 'Peer mock',
    ready: false,
    body: 'Invite a classmate to interview you with AI-prepared questions and reference answers, then see their ratings.',
  },
  {
    title: 'Mastery tracking',
    ready: false,
    body: 'Every answer moves a 0 to 100 score per topic, so you know which parts of your project to review next.',
  },
]

const steps = [
  'Sign in with GitHub and paste a public repo URL.',
  'OwnYourCode reads the real code and maps it into 4 to 8 topics.',
  'Learn each topic, then practice explaining it in a mock interview.',
]

// Next.js requires a default export for pages; the only exception to the named exports rule.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-16 px-6 py-16 sm:py-24">
      <section className="flex flex-col items-start gap-6">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Explain the code you shipped.
        </h1>
        <p className="max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
          Built a project with AI and not sure you could defend it in an interview? OwnYourCode
          reads your GitHub repo and teaches you your own code, then tests you on it.
        </p>
        <Suspense fallback={<HomeCtaFallback />}>
          <HomeCta />
        </Suspense>
      </section>

      <section aria-labelledby="features" className="flex flex-col gap-6">
        <h2 id="features" className="text-xl font-semibold">
          What you can do
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {features.map((feature) => (
            <li
              key={feature.title}
              className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800"
            >
              <h3 className="flex items-center gap-2 font-medium">
                {feature.title}
                {!feature.ready && (
                  <span className="rounded-full border border-zinc-300 px-2 py-0.5 text-xs font-normal text-zinc-500 dark:border-zinc-700">
                    Coming soon
                  </span>
                )}
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{feature.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-6">
        <h2 id="how" className="text-xl font-semibold">
          How it works
        </h2>
        <ol className="flex flex-col gap-3">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-sm dark:border-zinc-700">
                {i + 1}
              </span>
              <span className="pt-0.5 text-zinc-700 dark:text-zinc-300">{step}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}
