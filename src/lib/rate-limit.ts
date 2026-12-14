import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();

// If the limiter service is unreachable, let the request through instead of breaking the route.
function safeLimiter(limiter: Ratelimit) {
  return {
    async limit(key: string): Promise<{ success: boolean }> {
      try {
        const result = await limiter.limit(key);
        return { success: result.success };
      } catch (err) {
        console.error("Rate limiter unavailable, allowing request:", err);
        return { success: true };
      }
    },
  };
}

export const teamCreateLimiter = safeLimiter(
  new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, "1 h"), prefix: "ratelimit:team-create" })
);

export const teamRemoveLimiter = safeLimiter(
  new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "1 h"), prefix: "ratelimit:team-remove" })
);

export const orgSwitchLimiter = safeLimiter(
  new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "ratelimit:org-switch" })
);

export const backupLimiter = safeLimiter(
  new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, "1 h"), prefix: "ratelimit:backup" })
);

export const exportLimiter = safeLimiter(
  new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, "1 h"), prefix: "ratelimit:export" })
);
