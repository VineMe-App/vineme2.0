import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn:
    process.env.NEXT_PUBLIC_SENTRY_DSN ??
    "https://d819332e48db965423ac35c0513647e8@o4512441027264512.ingest.de.sentry.io/4512441095356496",
  // Vercel sets this to production, preview or a custom environment such as
  // staging, so staging errors (real data, issue #551) aren't filed as production.
  environment: process.env.NEXT_PUBLIC_VERCEL_TARGET_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
  integrations: [Sentry.replayIntegration()],
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
