"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Old single-page anchors (for example /#about) now have their own pages.
const targets = {
  "#about": "/about", "#how-it-works": "/how-it-works", "#how": "/how-it-works",
  "#practice-areas": "/practice-areas", "#areas": "/practice-areas",
  "#find-a-lawyer": "/find-a-lawyer", "#lawyers": "/find-a-lawyer",
};

export default function HashRedirect() {
  const router = useRouter();
  useEffect(() => {
    const target = targets[window.location.hash.toLowerCase()];
    if (target) router.replace(target);
  }, [router]);
  return null;
}
