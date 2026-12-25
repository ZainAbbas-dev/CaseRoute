"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { apiBase } from "../../../lib/api";
import { clearSnapshots } from "../../../lib/dashboard-snapshots.mjs";
import { CASE_CHANGED } from "../../../lib/use-case-updates";

/** Keeps one Socket.IO connection for live case changes and reports whether it is connected. */
export function useLiveCaseUpdates(token) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const socket = io(apiBase, { auth: { token } });
    const refresh = (detail) => {
      clearSnapshots();
      window.dispatchEvent(new CustomEvent(CASE_CHANGED, { detail }));
    };
    socket.on("connect", () => { setConnected(true); refresh(); });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    socket.on("case_changed", refresh);
    const focus = () => refresh();
    window.addEventListener("focus", focus);
    // Recover changes missed while the network or WebSocket service is down.
    const fallback = setInterval(() => { if (!socket.connected) refresh(); }, 15000);
    const reconcile = setInterval(() => refresh(), 60000);
    return () => {
      socket.disconnect();
      clearInterval(fallback);
      clearInterval(reconcile);
      window.removeEventListener("focus", focus);
    };
  }, [token]);
  return connected;
}
