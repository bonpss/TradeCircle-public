import { logServerError } from "@/lib/log-error";

/**
 * Next.js-native hook: called for every unhandled error in Server
 * Components, Route Handlers and Server Actions — no manual try/catch
 * wrapping needed across the app. See src/lib/log-error.ts.
 */
export async function onRequestError(
  error: unknown,
  request: { path: string },
) {
  await logServerError({
    source: "server",
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : null,
    path: request.path,
  });
}
