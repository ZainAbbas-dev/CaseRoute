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

/**
 * Loads `path` from the API and reloads it when a live case update arrives.
 * Pass `null` to skip loading. Keeps the last data while refreshing, and
 * serves a short-lived in-memory snapshot for instant back navigation.
 */
export default function useResource(path, { fallback = "Could not load this information.", caseId, refreshOnFocus = false, live = true } = {}) {
  const revision = useCaseUpdates(caseId);
  const liveRevision = live ? revision : 0;
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState(() => (path ? { key: path, data: readSnapshot(path) ?? undefined } : {}));

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const load = () => axios.get(apiBase + path, { headers: authHeaders(), signal: controller.signal })
      .then(({ data }) => { writeSnapshot(path, data); setState({ key: path, data }); })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ key: path, data: previous.key === path ? previous.data : undefined, error: errorMessage(error, fallback) }));
      });
    load();
    if (refreshOnFocus) window.addEventListener("focus", load);
    return () => { controller.abort(); window.removeEventListener("focus", load); };
  }, [path, liveRevision, retry, fallback, refreshOnFocus]);

  const current = state.key === path ? state : {};
  const reload = useCallback(() => setRetry((value) => value + 1), []);
  const mutate = useCallback((update) => setState((previous) => ({ ...previous, data: typeof update === "function" ? update(previous.data) : update })), []);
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
