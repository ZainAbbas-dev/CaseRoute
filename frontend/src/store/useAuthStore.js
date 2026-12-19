import { create } from 'zustand';
import { readStoredUser } from '../lib/session.mjs';

const useAuthStore = create((set) => ({
  user: typeof window !== 'undefined' ? readStoredUser(sessionStorage) : null,
  
  login: (userData, token) => {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(userData)); // Stores isVerified: true/false
    // Retire the old shared credentials; never import them into another tab.
    try { localStorage.removeItem('token'); localStorage.removeItem('user'); } catch {}
    set({ user: userData });
  },

  logout: () => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    set({ user: null });
  }
}));

export default useAuthStore;