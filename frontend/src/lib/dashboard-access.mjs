export function dashboardDestination(user, path) {
  const home = { ADMIN: '/dashboard/admin', LAWYER: '/dashboard/lawyer', USER: '/dashboard/user' }[user?.role];
  if (!home) return '/login';
  if (!user.emailVerifiedAt) return '/verify-email';
  const shared = path === '/dashboard/account' || path === '/dashboard/analytics' ||
    (user.role !== 'ADMIN' && (path === '/dashboard/messages' || path.startsWith('/dashboard/chat/')));
  return shared || path === home || path.startsWith(home + '/') ? null : home;
}
