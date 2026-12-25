// The part of Sentry that records the screen when an error happens. It is big, so it is
// loaded a few seconds after the page is ready, and never slows down opening a page.
import { getClient, replayIntegration } from "@sentry/nextjs";

export function startReplay(): void {
  getClient()?.addIntegration(replayIntegration());
}
