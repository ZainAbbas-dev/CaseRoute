import { apiBase } from "./api";

let started = false;

/**
 * The API host sleeps after a period without traffic and takes up to a minute
 * to start again. Ask it to wake as soon as any page opens, so it is usually
 * ready by the time someone submits a form. Once per page load; failures are
 * ignored because the real request reports its own errors.
 */
export function wakeBackend() {
  if (started || typeof window === "undefined") return;
  started = true;
  fetch(`${apiBase}/healthz`, { mode: "no-cors", cache: "no-store" }).catch(() => {});
}
