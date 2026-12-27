import axios from 'axios';

// Authentication writes are never retried automatically: an earlier request may
// already have created an account, session or recovery email.
// The API host can take up to a minute to start after a quiet period, so wait
// long enough for that instead of failing while it is still waking up.
export const authClient = axios.create({ timeout: 90000 });

export function authFailureMessage(error, fallback) {
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return 'The sign-in service took too long to respond. Please try again.';
  }
  if (error?.response?.status === 429) {
    return 'The sign-in service is temporarily busy. Please try again shortly.';
  }
  if (!error?.response) {
    return 'Could not reach the sign-in service. Check your connection and try again.';
  }
  const message = error.response.data?.error;
  return typeof message === 'string' && message.trim() ? message : fallback;
}
