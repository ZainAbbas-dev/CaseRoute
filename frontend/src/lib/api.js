export const apiBase = (
  process.env.NEXT_PUBLIC_API_URL || "https://caseroute-backend.onrender.com"
).replace(/\/+$/, "");

export function authHeaders() {
  const token = sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
