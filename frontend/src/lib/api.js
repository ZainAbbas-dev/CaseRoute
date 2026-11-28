export const apiBase = (
  process.env.NEXT_PUBLIC_API_URL || "https://caseroute-backend.onrender.com"
).replace(/\/+$/, "");
