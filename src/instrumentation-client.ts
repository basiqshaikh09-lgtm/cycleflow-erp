// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://a42ef815ce815da0256c12cdbd5cb44f@o4511914563796992.ingest.de.sentry.io/4511914567467088",


  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  // 5% of requests are timed (was 100%): timing every request used server CPU. Errors are always sent.
  tracesSampleRate: 0.05,

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: 0, // screen recordings only when an error happens

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: 1.0,

  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: [],
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

// The error recorder is big: load it after the page is ready, so it never slows down opening a page.
function loadReplay() {
  setTimeout(() => {
    import("./sentry-replay").then((m) => m.startReplay()).catch(() => {});
  }, 4000);
}
if (typeof window !== "undefined") {
  if (document.readyState === "complete") loadReplay();
  else window.addEventListener("load", loadReplay, { once: true });
}
