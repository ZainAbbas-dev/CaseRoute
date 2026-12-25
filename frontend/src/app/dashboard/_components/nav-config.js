import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText, FolderOpen, Inbox, LayoutDashboard,
  MessageSquare, UserCheck, ShieldCheck, UserRound, Users, Briefcase,
} from "lucide-react";
import { readSnapshot } from "../../../lib/dashboard-snapshots.mjs";

// Sidebar navigation per role. `match` lists other paths that belong to an item.
// `data` lists the API paths the page loads, so they can be fetched before it opens.
export const navigation = {
  USER: {
    home: "/dashboard/user",
    label: "Client workspace",
    primary: { href: "/dashboard/user/new-case", label: "New case" },
    groups: [
      [
        { href: "/dashboard/user", label: "Dashboard", icon: LayoutDashboard, exact: true, data: (u) => [`/api/cases/user/${u.id}`, "/api/messages/unread", "/api/analytics?days=365"] },
        { href: "/dashboard/user/cases", label: "My cases", icon: FolderOpen, match: ["/dashboard/user/case/"], data: (u) => [`/api/cases/user/${u.id}`] },
        { href: "/dashboard/messages", label: "Messages", icon: MessageSquare, match: ["/dashboard/chat/"], badge: "unread", data: () => ["/api/messages/conversations"] },
        { href: "/dashboard/user/documents", label: "Documents", icon: FileText, data: (u) => [`/api/cases/user/${u.id}`, ...(readSnapshot(`/api/cases/user/${u.id}`) ?? []).map((item) => `/api/documents/case/${item.id}`)] },
        { href: "/dashboard/user/schedule", label: "Hearings & deadlines", icon: CalendarDays, data: () => ["/api/analytics?days=365"] },
      ],
      [
        { href: "/dashboard/user/assistant", label: "Legal assistant", icon: BookOpen, data: () => ["/api/assistant"] },
        { href: "/dashboard/analytics", label: "Reports", icon: BarChart3, data: () => ["/api/analytics?days=90"] },
      ],
    ],
  },
  LAWYER: {
    home: "/dashboard/lawyer",
    label: "Lawyer workspace",
    groups: [
      [
        { href: "/dashboard/lawyer", label: "Dashboard", icon: LayoutDashboard, exact: true, data: (u) => [`/api/cases/single/lawyer/${u.id}`, "/api/workflow/requests/incoming", "/api/lawyer/verification", "/api/analytics?days=365"] },
        { href: "/dashboard/lawyer/requests", label: "Case requests", icon: Inbox, badge: "requests", data: () => ["/api/workflow/requests/incoming", "/api/lawyer/verification"] },
        { href: "/dashboard/lawyer/cases", label: "Cases", icon: FolderOpen, match: ["/dashboard/lawyer/case/"], data: (u) => [`/api/cases/single/lawyer/${u.id}`] },
        { href: "/dashboard/lawyer/clients", label: "Clients", icon: Users, data: (u) => [`/api/cases/single/lawyer/${u.id}`] },
        { href: "/dashboard/lawyer/calendar", label: "Calendar", icon: CalendarDays, data: () => ["/api/analytics?days=365"] },
        { href: "/dashboard/messages", label: "Messages", icon: MessageSquare, match: ["/dashboard/chat/"], badge: "unread", data: () => ["/api/messages/conversations"] },
      ],
      [
        { href: "/dashboard/lawyer/profile", label: "Professional profile", icon: Briefcase, data: (u) => ["/api/lawyer/verification", `/api/lawyer/profile/${u.id}`] },
        { href: "/dashboard/analytics", label: "Reports", icon: BarChart3, data: () => ["/api/analytics?days=90"] },
      ],
    ],
  },
  ADMIN: {
    home: "/dashboard/admin",
    label: "Administration",
    groups: [
      [
        { href: "/dashboard/admin", label: "Overview", icon: LayoutDashboard, exact: true, data: () => ["/api/admin/stats", "/api/admin/verification-queue", "/api/admin/case-oversight"] },
        { href: "/dashboard/admin/verification", label: "Verification", icon: ShieldCheck, badge: "verification", data: () => ["/api/admin/verification-queue"] },
        { href: "/dashboard/admin/cases", label: "Case oversight", icon: ClipboardCheck, data: () => ["/api/admin/case-oversight", "/api/admin/assignment-lawyers"] },
        { href: "/dashboard/admin/lawyers", label: "Lawyers", icon: UserCheck, data: () => ["/api/admin/stats"] },
        { href: "/dashboard/admin/accounts", label: "Accounts", icon: Users, data: () => ["/api/admin/accounts"] },
      ],
      [{ href: "/dashboard/analytics", label: "Reports", icon: BarChart3, data: () => ["/api/analytics?days=90"] }],
    ],
  },
};

export const settingsItem = { href: "/dashboard/account", label: "Profile and settings", icon: UserRound };

export function isActive(item, path) {
  if (path === item.href) return true;
  if (item.exact) return false;
  return path.startsWith(item.href + "/") || !!item.match?.some((prefix) => path.startsWith(prefix));
}

const extraTitles = [
  [/^\/dashboard\/user\/new-case$/, "New case"],
  [/^\/dashboard\/(user|lawyer)\/case\/[^/]+$/, "Case details"],
  [/^\/dashboard\/chat\/[^/]+$/, "Conversation"],
  [/^\/dashboard\/account$/, "Profile and settings"],
];

/** Title shown in the top bar and the browser tab. */
export function pageTitle(role, path) {
  for (const [pattern, title] of extraTitles) if (pattern.test(path)) return title;
  const items = navigation[role]?.groups.flat() ?? [];
  return items.find((item) => path === item.href)?.label ?? items.find((item) => isActive(item, path))?.label ?? "Workspace";
}

/** API paths for every page in a role's sidebar, for loading in the background. */
export function navigationData(user) {
  const items = navigation[user.role]?.groups.flat() ?? [];
  return [...new Set(items.flatMap((item) => item.data?.(user) ?? []))];
}
