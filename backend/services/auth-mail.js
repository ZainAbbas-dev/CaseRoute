const { Resend } = require('resend');

function authMailConfig(env = process.env) {
  const isCaseRouteRender = env.RENDER_EXTERNAL_HOSTNAME === 'caseroute-backend.onrender.com' ||
    env.RENDER_SERVICE_ID === 'srv-d7ra9agsfn5c73caank0';
  const provider = env.AUTH_EMAIL_PROVIDER?.trim().toLowerCase() || (isCaseRouteRender ? 'brevo' : 'resend');
  const invalid = [];
  let apiKey;
  let from;
  if (provider === 'brevo' || provider === 'resend') {
    const prefix = provider.toUpperCase();
    apiKey = env[`${prefix}_API_KEY`]?.trim();
    from = env[`${prefix}_FROM_EMAIL`]?.trim();
    if (!apiKey) invalid.push(`${prefix}_API_KEY`);
    if (!from || (provider === 'brevo' && !/^[^@<>\s]+@[^@<>\s]+\.[^@<>\s]+$/.test(from))) {
      invalid.push(`${prefix}_FROM_EMAIL`);
    }
  } else {
    invalid.push('AUTH_EMAIL_PROVIDER');
  }
  let origin;
  try {
    const url = new URL(env.FRONTEND_URL);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) origin = url.origin;
  } catch {
    // The settings reported below identify an absent or invalid URL.
  }
  if (!origin && isCaseRouteRender) {
    origin = 'https://case-route.vercel.app';
  }
  if (!origin) invalid.push('FRONTEND_URL');
  return { provider, apiKey, from, origin, invalid };
}

async function sendAuthMail({ provider, apiKey, from }, { to, subject, text, html }) {
  if (provider === 'resend') {
    const { error } = await new Resend(apiKey).emails.send({ from, to, subject, text, html });
    if (error) throw error;
    return;
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'CaseRoute', email: from },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = typeof body?.message === 'string' ? body.message.toLowerCase() : '';
    let reason = 'provider_rejected';
    if (/ip address|ip restriction|authori[sz]ed ip/.test(message)) reason = 'ip_restriction';
    else if (/activat|verif|suspend|disabled|validat/.test(message) &&
             /account|transactional|smtp/.test(message)) reason = 'transactional_account_restricted';
    else if (/sender|sending domain/.test(message)) reason = 'sender_restricted';
    else if (/api key|api token/.test(message)) reason = 'api_key_restricted';
    else if (body?.code === 'not_enough_credits') reason = 'insufficient_credits';
    else if (body?.code === 'permission_denied' || body?.code === 'unauthorized') reason = body.code;
    throw Object.assign(new Error('Brevo rejected the email request.'), { statusCode: response.status, reason });
  }
  await response.body?.cancel().catch(() => {});
}

module.exports = { authMailConfig, sendAuthMail };
