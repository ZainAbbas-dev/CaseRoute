"use client";

import { apiBase, authHeaders } from "../../../../lib/api";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import useAuthStore from "../../../../store/useAuthStore";
import io from "socket.io-client";
import axios from "axios";
import moment from "moment";
import { Send, ArrowLeft, Loader2, MessageSquare } from "lucide-react";

function mergeMessages(previous, incoming) {
  const byId = new Map([...previous, ...incoming].map((message) => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
}

export default function ChatPage() {
  const { id } = useParams();
  return <Conversation key={id} id={id} />;
}

function Conversation({ id }) {
  const { user } = useAuthStore();
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [caseTitle, setCaseTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [sending, setSending] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [sendError, setSendError] = useState("");
  const socketRef = useRef(null);
  const requestId = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }

    const controller = new AbortController();
    const socket = io(apiBase, {
      auth: { token: localStorage.getItem("token") },
      autoConnect: false,
    });
    socketRef.current = socket;
    let connection = 0;

    socket.on("connect", async () => {
      const current = ++connection;
      try {
        const joined = await socket.timeout(10000).emitWithAck("join_case_room", id);
        if (controller.signal.aborted || current !== connection) return;
        if (!joined.ok) throw new Error(joined.error);
        setConnected(true);

        const options = { headers: authHeaders(), signal: controller.signal };
        const [{ data: history }, { data: caseDetails }] = await Promise.all([
          axios.get(`${apiBase}/api/messages/${id}`, options),
          axios.get(`${apiBase}/api/cases/single/${id}`, options),
        ]);
        if (controller.signal.aborted || current !== connection) return;
        setCaseTitle(caseDetails.title);
        setMessages((previous) => mergeMessages(previous, history));
        setConnectionError("");
      } catch (error) {
        if (!controller.signal.aborted && current === connection) {
          setConnectionError(error.response?.data?.error || error.message || "Could not load this conversation.");
        }
      } finally {
        if (!controller.signal.aborted && current === connection) setLoading(false);
      }
    });

    socket.on("disconnect", () => {
      connection++;
      setConnected(false);
    });
    socket.on("connect_error", () => {
      setConnectionError("Could not connect to chat. Check your connection or sign in again.");
      setLoading(false);
    });
    socket.on("receive_message", (message) => {
      setMessages((previous) => mergeMessages(previous, [message]));
    });
    socket.connect();

    return () => {
      controller.abort();
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id, user, router]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(event) {
    event.preventDefault();
    const socket = socketRef.current;
    const text = newMessage.trim();
    if (!text || !socket?.connected || !connected || sending) return;
    setSending(true);
    setSendError("");
    requestId.current ??= crypto.randomUUID();

    try {
      const result = await socket.timeout(12000).emitWithAck("send_message", {
        caseId: id, text, requestId: requestId.current,
      });
      if (socketRef.current !== socket) return;
      if (!result.message) {
        setSendError(result.error || "Message could not be saved.");
        return;
      }
      setMessages((previous) => mergeMessages(previous, [result.message]));
      requestId.current = null;
      setNewMessage("");
    } catch {
      if (socketRef.current === socket) setSendError("Delivery could not be confirmed. Retry when connected.");
    } finally {
      if (socketRef.current === socket) setSending(false);
    }
  }

  if (!user) return null;

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white p-4 border-b border-slate-200 flex items-center gap-4 shadow-sm">
        <button onClick={() => router.back()} className="p-2 hover:bg-slate-100 rounded-full transition text-slate-600">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="font-bold text-slate-800 line-clamp-1">{caseTitle || "Case Chat"}</h1>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-green-500" : "bg-slate-400"}`} />
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider" role="status">{connected ? "Connected" : "Disconnected"}</p>
          </div>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <Loader2 className="animate-spin mb-2" />
            <p className="text-sm">Loading messages…</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full opacity-40 grayscale">
             <MessageSquare size={48} />
             <p className="mt-2 font-medium">No messages yet. Start the conversation.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.senderId === user.id ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] p-4 rounded-2xl shadow-sm ${
                msg.senderId === user.id 
                  ? "bg-teal-900 text-white rounded-tr-none"
                  : "bg-white text-slate-800 rounded-tl-none border border-slate-200"
              }`}>
                <p className={`text-[10px] font-black mb-1 uppercase tracking-widest opacity-60`}>
                  {msg.senderId === user.id ? "You" : msg.sender?.name}
                </p>
                <p className="text-sm leading-relaxed">{msg.text}</p>
                <p className="text-[9px] mt-2 text-right opacity-50 font-bold">
                  {moment(msg.createdAt).format("h:mm A")}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={scrollRef} />
      </div>

      {connectionError && <p role="alert" className="px-4 py-2 text-sm text-red-700">{connectionError}</p>}
      {sendError && <p role="alert" className="px-4 py-2 text-sm text-red-700">{sendError}</p>}
      {/* Input Area */}
      <form onSubmit={sendMessage} className="p-4 bg-white border-t border-slate-200 flex gap-3 items-center">
        <input
          type="text"
          placeholder="Write your message..."
          // text-slate-900 added below to ensure dark text visibility
          className="flex-1 px-5 py-3 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-2 focus:ring-slate-900 transition text-slate-900 text-sm"
          value={newMessage}
          maxLength={5000}
          readOnly={sending}
          onChange={(event) => {
            requestId.current = null;
            setNewMessage(event.target.value);
            setSendError("");
          }}
        />
        <button type="submit" aria-label="Send message" disabled={!connected || sending || !newMessage.trim()} className="p-4 bg-teal-900 text-white rounded-2xl hover:bg-teal-800 transition shadow-lg active:scale-95">
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
