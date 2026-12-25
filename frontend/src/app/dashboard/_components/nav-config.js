import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText, FolderOpen, Inbox, LayoutDashboard,
  MessageSquare, UserCheck, ShieldCheck, UserRound, Users, Briefcase,
} from "lucide-react";

// Sidebar navigation per role. `match` lists other paths that belong to an item.
export const navigation = {
  USER: {
    home: "/dashboard/user",
    label: "Client workspace",
    primary: { href: "/dashboard/user/new-case", label: "New case" },
    groups: [
      [
        { href: "/dashboard/user", label: "Dashboard", icon: LayoutDashboard, exact: true },
        { href: "/dashboard/user/cases", label: "My cases", icon: FolderOpen, match: ["/dashboard/user/case/"] },
        { href: "/dashboard/messages", label: "Messages", icon: MessageSquare, match: ["/dashboard/chat/"], badge: "unread" },
        { href: "/dashboard/user/documents", label: "Documents", icon: FileText },
        { href: "/dashboard/user/schedule", label: "Hearings & deadlines", icon: CalendarDays },
      ],
      [
        { href: "/dashboard/user/assistant", label: "Legal assistant", icon: BookOpen },
        { href: "/dashboard/analytics", label: "Reports", icon: BarChart3 },
      ],
    ],
  },
  LAWYER: {
    home: "/dashboard/lawyer",
    label: "Lawyer workspace",
    groups: [
      [
        { href: "/dashboard/lawyer", label: "Dashboard", icon: LayoutDashboard, exact: true },
        { href: "/dashboard/lawyer/requests", label: "Case requests", icon: Inbox, badge: "requests" },
        { href: "/dashboard/lawyer/cases", label: "Cases", icon: FolderOpen, match: ["/dashboard/lawyer/case/"] },
        { href: "/dashboard/lawyer/clients", label: "Clients", icon: Users },
        { href: "/dashboard/lawyer/calendar", label: "Calendar", icon: CalendarDays },
        { href: "/dashboard/messages", label: "Messages", icon: MessageSquare, match: ["/dashboard/chat/"], badge: "unread" },
      ],
      [
        { href: "/dashboard/lawyer/profile", label: "Professional profile", icon: Briefcase },
        { href: "/dashboard/analytics", label: "Reports", icon: BarChart3 },
      ],
    ],
  },
  ADMIN: {
    home: "/dashboard/admin",
    label: "Administration",
    groups: [
      [
        { href: "/dashboard/admin", label: "Overview", icon: LayoutDashboard, exact: true },
        { href: "/dashboard/admin/verification", label: "Verification", icon: ShieldCheck, badge: "verification" },
        { href: "/dashboard/admin/cases", label: "Case oversight", icon: ClipboardCheck },
        { href: "/dashboard/admin/lawyers", label: "Lawyers", icon: UserCheck },
        { href: "/dashboard/admin/accounts", label: "Accounts", icon: Users },
      ],
      [{ href: "/dashboard/analytics", label: "Reports", icon: BarChart3 }],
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
