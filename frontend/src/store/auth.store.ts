/**
 * Authentication Store
 * Manages authentication state (simplified - most logic in useAuth hook)
 */

import { create } from 'zustand';
import type { User } from '../types/api';

interface AuthState {
  user: User | null;
  setUser: (user: User) => void;
  clearUser: () => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  setUser: (user: User) => set({ user }),
  clearUser: () => set({ user: null }),
  logout: () => set({ user: null }),
}));
