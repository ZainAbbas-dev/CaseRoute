const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
function validEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  return local.length <= 64 && /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(local) &&
    !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') &&
    domain.includes('.') && domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
    /^[a-z]{2,63}$/i.test(domain.split('.').at(-1));
}
function validName(value) {
  return typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 120 &&
    /\p{L}/u.test(value) && !/[\p{Cc}\p{Cf}<>]/u.test(value);
}
function validPassword(value) {
  return typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72 && !value.includes('\0') && /\S/u.test(value);
}
module.exports = { normalizeEmail, validEmail, validName, validPassword };
