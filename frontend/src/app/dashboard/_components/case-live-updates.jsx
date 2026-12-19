"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { apiBase } from "../../../lib/api";
import { clearSnapshots } from "../../../lib/dashboard-snapshots.mjs";
import { CASE_CHANGED } from "../../../lib/use-case-updates";

export default function CaseLiveUpdates({ token }) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const socket = io(apiBase, { auth: { token } });
    const refresh = detail => {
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
  return <p role="status" className="px-6 pt-3 text-sm">
    {connected ? "Live case updates connected" : "Connecting live updates… Updates will retry automatically."}
  </p>;
}
