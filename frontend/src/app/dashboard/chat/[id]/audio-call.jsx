"use client";

import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "../../../../lib/api";
import { History, Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { formatDateTime } from "../../../../lib/format";
import { humanize } from "../../../../lib/case-status.mjs";
import { Badge, Button, Notice, Panel } from "../../../../components/ui";
import styles from "../../messages/messages.module.css";

const activeStatuses = ["RINGING", "CONNECTED"];

export default function AudioCall({ caseId, userId, socket, writable }) {
  const [call, setCall] = useState(null);
  const [network, setNetwork] = useState("");
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const audio = useRef(null);
  const current = useRef(null);
  const peer = useRef(null);
  const stream = useRef(null);
  const pendingIce = useRef([]);
  const mounted = useRef(false);
  const outboundOffer = useRef(false);

  function setCurrent(value) {
    current.current = value;
    setCall(value);
  }

  function release() {
    peer.current?.close();
    peer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    pendingIce.current = [];
    outboundOffer.current = false;
    if (audio.current) audio.current.srcObject = null;
  }

  async function emit(event, payload) {
    if (!socket?.connected) throw new Error("The chat connection is unavailable.");
    const result = await socket.timeout(8000).emitWithAck(event, { caseId, ...payload });
    if (result.error) throw new Error(result.error);
    return result;
  }

  async function endFailed(message) {
    const existing = current.current;
    release();
    if (existing && activeStatuses.includes(existing.status)) {
      setCurrent({ ...existing, status: "FAILED" });
      await emit("call_action", { callId: existing.id, action: "failed" }).catch(() => {});
    }
    setError(message);
  }

  async function prepare() {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.RTCPeerConnection) throw new Error("Audio calling requires a supported browser and secure connection.");
    const { data } = await axios.get(`${apiBase}/api/call-config`, { headers: authHeaders() });
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    if (!mounted.current) { media.getTracks().forEach((track) => track.stop()); throw new Error("The call screen is closed."); }
    stream.current = media;
    const connection = new RTCPeerConnection({ iceServers: data.iceServers });
    peer.current = connection;
    for (const track of media.getAudioTracks()) connection.addTrack(track, media);
    connection.ontrack = (event) => {
      if (audio.current) {
        audio.current.srcObject = event.streams[0] || new MediaStream([event.track]);
        audio.current.play().catch(() => {});
      }
    };
    connection.onicecandidate = ({ candidate }) => {
      if (!candidate || !current.current) return;
      emit("call_signal", { callId: current.current.id, signal: { type: "candidate", candidate: candidate.toJSON() } }).catch(() => {});
    };
    connection.onconnectionstatechange = () => {
      if (peer.current !== connection) return;
      setNetwork(connection.connectionState);
      if (connection.connectionState === "failed") endFailed("The audio connection failed.");
      if (connection.connectionState === "disconnected") {
        setTimeout(() => {
          if (peer.current === connection && connection.connectionState === "disconnected") endFailed("The audio connection was lost.");
        }, 8000);
      }
    };
    setMuted(false);
    setElapsed(0);
    setNetwork("connecting");
  }

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; release(); };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const sendSignal = (callId, signal) => socket.timeout(8000).emitWithAck("call_signal", { caseId, callId, signal });
    async function onState(value) {
      if (value.caseId !== Number(caseId)) return;
      if (value.status === "RINGING" && value.recipientId === userId && !activeStatuses.includes(current.current?.status)) {
        setCurrent(value);
      } else if (current.current?.id === value.id) {
        if (value.status === "CONNECTED" && value.recipientId === userId && value.recipientSocket !== socket.id) {
          release();
          setCurrent(null);
          return;
        }
        setCurrent(value);
        if (!activeStatuses.includes(value.status)) release();
        if (value.status === "CONNECTED" && value.callerId === userId && peer.current && !outboundOffer.current) {
          outboundOffer.current = true;
          try {
            const offer = await peer.current.createOffer();
            await peer.current.setLocalDescription(offer);
            const result = await sendSignal(value.id, { type: "offer", sdp: offer.sdp });
            if (result.error) throw new Error(result.error);
          } catch { release(); setError("Could not negotiate audio."); }
        }
      }
    }

    async function onSignal({ callId, signal }) {
      const connection = peer.current;
      if (!connection || current.current?.id !== callId) return;
      try {
        if (signal.type === "candidate") {
          if (!connection.remoteDescription) pendingIce.current.push(signal.candidate);
          else await connection.addIceCandidate(signal.candidate);
        } else {
          await connection.setRemoteDescription({ type: signal.type, sdp: signal.sdp });
          for (const candidate of pendingIce.current.splice(0)) await connection.addIceCandidate(candidate);
          if (signal.type === "offer") {
            const answer = await connection.createAnswer();
            await connection.setLocalDescription(answer);
            const result = await sendSignal(callId, { type: "answer", sdp: answer.sdp });
            if (result.error) throw new Error(result.error);
          }
        }
      } catch { release(); setError("Could not establish audio."); }
    }

    function onDisconnect() {
      const value = current.current;
      release();
      if (value && activeStatuses.includes(value.status)) setCurrent({ ...value, status: "FAILED" });
    }

    const interval = setInterval(async () => {
      const value = current.current;
      if (!socket.connected || !value || !activeStatuses.includes(value.status)) return;
      if (value.answeredAt) setElapsed(Math.max(0, Math.floor((Date.now() - new Date(value.answeredAt).getTime()) / 1000)));
      try {
        const result = await socket.timeout(3500).emitWithAck("call_check", { caseId, callId: value.id });
        if (result.error && current.current?.id === value.id) onDisconnect();
      } catch {
        if (current.current?.id === value.id) onDisconnect();
      }
    }, 3500);

    socket.on("call_state", onState);
    socket.on("call_signal", onSignal);
    socket.on("disconnect", onDisconnect);
    return () => {
      clearInterval(interval);
      socket.off("call_state", onState);
      socket.off("call_signal", onSignal);
      socket.off("disconnect", onDisconnect);
    };
  }, [caseId, socket, userId]);

  async function action(name) {
    setError("");
    setBusy(true);
    try {
      if (name === "start") {
        await prepare();
        setCurrent((await emit("call_start", {})).call);
      } else if (name === "accept") {
        await prepare();
        setCurrent((await emit("call_action", { callId: current.current.id, action: name })).call);
      } else {
        await emit("call_action", { callId: current.current.id, action: name });
        release();
      }
    } catch (error) {
      if (name === "start" || name === "accept") release();
      setError(error.name === "NotAllowedError" ? "Microphone permission was denied." : error.message || "Could not complete this call action.");
    } finally { setBusy(false); }
  }

  async function loadHistory() {
    try {
      const { data } = await axios.get(`${apiBase}/api/calls/${caseId}`, { headers: authHeaders() });
      setHistory(data);
    } catch { setError("Could not load call history."); }
  }

  const isActive = activeStatuses.includes(call?.status);
  const incoming = call?.recipientId === userId;
  return (
    <Panel title="Audio call" description="Calls are not recorded. Your browser will ask to use your microphone."
      actions={!isActive && <Button icon={Phone} disabled={!writable || busy} busy={busy && !call} onClick={() => action("start")}>Start audio call</Button>}>
      <audio ref={audio} autoPlay playsInline />
      <div className="grid gap-4">
        {call && (
          <div className={styles.callState}>
            {call.status === "RINGING" && <Badge tone="info">{incoming ? "Incoming audio call" : "Calling…"}</Badge>}
            {call.status === "CONNECTED" && <Badge tone="success">{network === "connected" ? `Audio connected · ${elapsed}s` : "Connecting audio…"}</Badge>}
            {!isActive && <Badge tone="neutral">Call {call.status.toLowerCase()}</Badge>}
          </div>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        {!writable && !isActive && <p className="text-sm text-muted">Calls are available while the conversation is connected and the case is open.</p>}
        <div className="flex flex-wrap gap-2">
          {call?.status === "RINGING" && incoming && <>
            <Button icon={Phone} disabled={busy} onClick={() => action("accept")}>Accept call</Button>
            <Button variant="danger" icon={PhoneOff} disabled={busy} onClick={() => action("decline")}>Decline call</Button>
          </>}
          {call?.status === "RINGING" && !incoming && <Button variant="danger" icon={PhoneOff} disabled={busy} onClick={() => action("cancel")}>Cancel call</Button>}
          {call?.status === "CONNECTED" && <>
            <Button variant="secondary" icon={muted ? Mic : MicOff} aria-pressed={muted} onClick={() => {
              stream.current?.getAudioTracks().forEach((track) => { track.enabled = muted; });
              setMuted(!muted);
            }}>{muted ? "Unmute" : "Mute"}</Button>
            <Button variant="danger" icon={PhoneOff} disabled={busy} onClick={() => action("end")}>End call</Button>
          </>}
          <Button variant="text" icon={History} onClick={loadHistory}>Show call history</Button>
        </div>
        {history && (history.length ? (
          <ul className="grid">
            {history.map((item) => (
              <li className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3 last:border-0" key={item.id}>
                <span><strong>{item.callerId === userId ? "Outgoing" : "Incoming"}</strong> · {humanize(item.status)}</span>
                <time className="text-sm text-muted" dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No calls yet.</p>)}
      </div>
    </Panel>
  );
}
