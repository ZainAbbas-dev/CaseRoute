export function readStoredUser(storage) {
  try {
    const user = JSON.parse(storage.getItem('user'));
    return user && Number.isInteger(user.id) && user.id > 0 &&
      typeof user.name === 'string' && ['USER', 'LAWYER', 'ADMIN'].includes(user.role) ? user : null;
  } catch {
    return null;
  }
}
