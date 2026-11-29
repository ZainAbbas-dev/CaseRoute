function authMailConfig(env = process.env) {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.RESEND_FROM_EMAIL?.trim();
  let origin;
  try {
    const url = new URL(env.FRONTEND_URL);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) origin = url.origin;
  } catch {
    // The settings reported below identify an absent or invalid URL.
  }
  const invalid = [
    !apiKey && 'RESEND_API_KEY',
    !from && 'RESEND_FROM_EMAIL',
    !origin && 'FRONTEND_URL',
  ].filter(Boolean);
  return { apiKey, from, origin, invalid };
}

module.exports = { authMailConfig };
