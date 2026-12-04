import { create } from 'zustand';

// access token хранится только в памяти (не localStorage) — защита от кражи через XSS
export const useAuthStore = create((set) => ({
  user: null,
  accessToken: null,
  status: 'loading', // loading | authenticated | guest

  setAuth: ({ user, accessToken }) => set({ user, accessToken, status: 'authenticated' }),
  setUser: (user) => set({ user }),
  clear: () => set({ user: null, accessToken: null, status: 'guest' }),
}));
