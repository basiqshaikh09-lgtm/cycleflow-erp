// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://a42ef815ce815da0256c12cdbd5cb44f@o4511914563796992.ingest.de.sentry.io/4511914567467088",

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  // 5% of requests are timed (was 100%): timing every request used server CPU. Errors are always sent.
  tracesSampleRate: 0.05,

  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: [],
  },
});
