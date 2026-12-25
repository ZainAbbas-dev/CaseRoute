"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "./api";
import useCaseUpdates from "./use-case-updates";
import { readSnapshot, writeSnapshot } from "./dashboard-snapshots.mjs";

export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  const message = error?.response?.data?.error;
  if (typeof message === "string" && message.trim()) return message;
  if (error && !error.response && error.message === "Network Error") return "Could not reach CaseRoute. Check your connection and try again.";
  return fallback;
}

const inFlight = new Map();

/** GETs `path` once even when several components ask at the same time, and stores the result. */
function fetchResource(path, signal) {
  let request = inFlight.get(path);
  if (!request) {
    request = axios.get(apiBase + path, { headers: authHeaders() })
      .then(({ data }) => { writeSnapshot(path, data); return data; })
      .finally(() => inFlight.delete(path));
    inFlight.set(path, request);
  }
  if (!signal) return request;
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(Object.assign(new Error("Aborted"), { name: "AbortError" })), { once: true });
    request.then(resolve, reject);
  });
}

/**
 * Loads data a page is likely to need next, so it opens without a loading state.
 * Skips paths fetched in the last 30 seconds. Failures are ignored: the page
 * itself will load and report errors.
 */
export function prefetchResource(path) {
  if (!path || typeof window === "undefined" || readSnapshot(path, 30000) !== null) return Promise.resolve();
  return fetchResource(path).catch(() => {});
}

/**
 * Loads `path` from the API and reloads it when a live case update arrives.
 * Pass `null` to skip loading. Shows the last snapshot of `path` straight away
 * (memory only, current session) and refreshes it in the background.
 */
export default function useResource(path, { fallback = "Could not load this information.", caseId, refreshOnFocus = false, live = true } = {}) {
  const revision = useCaseUpdates(caseId);
  const liveRevision = live ? revision : 0;
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState(() => (path ? { key: path, data: readSnapshot(path) ?? undefined } : {}));

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const load = () => fetchResource(path, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ key: path, data }); })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ key: path, data: previous.key === path ? previous.data : readSnapshot(path) ?? undefined, error: errorMessage(error, fallback) }));
      });
    load();
    if (refreshOnFocus) window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [path, liveRevision, retry, fallback, refreshOnFocus]);

  // When the path changes (for example once the user is known), use its snapshot until the request returns.
  const current = state.key === path ? state : path ? { data: readSnapshot(path) ?? undefined } : {};
  const reload = useCallback(() => setRetry((value) => value + 1), []);
  const mutate = useCallback((update) => setState((previous) => {
    const data = typeof update === "function" ? update(previous.data) : update;
    if (previous.key) writeSnapshot(previous.key, data);
    return { ...previous, data };
  }), []);
  return { data: current.data, error: current.data === undefined ? current.error : undefined, staleError: current.data !== undefined ? current.error : undefined, loading: !!path && current.data === undefined && !current.error, reload, mutate };
}

/** Runs one mutation at a time and keeps its error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useCallback(async (action, fallback) => {
    setBusy(true);
    setError("");
    try {
      return { ok: true, value: await action({ headers: authHeaders() }) };
    } catch (failure) {
      const message = errorMessage(failure, fallback);
      setError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}

export { apiBase };
