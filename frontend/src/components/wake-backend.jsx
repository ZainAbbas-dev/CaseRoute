"use client";

import { useEffect } from "react";
import { wakeBackend } from "../lib/wake-backend.mjs";

export default function WakeBackend() {
  useEffect(wakeBackend, []);
  return null;
}
