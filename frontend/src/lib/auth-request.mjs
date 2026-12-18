import axios from 'axios';

// Authentication writes are never retried automatically: an earlier request may
// already have created an account, session or recovery email.
export const authClient = axios.create({ timeout: 20000 });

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
