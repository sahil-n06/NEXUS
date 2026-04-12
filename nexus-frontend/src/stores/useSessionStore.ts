// src/stores/useSessionStore.ts
// =====================================================
// NEXUS-FIRST SESSION STORE
// =====================================================
// No login required. App always boots as the nexus
// local user. isAuthenticated is always true.
// =====================================================
import { create } from 'zustand';

export interface SessionUser {
    id: string;
    email: string;
    name: string;
    role?: string;
}

export interface SessionData {
    user: SessionUser;
    authentication: {
        accessToken: string;
        refreshToken: string;
        expiresAt: string;
    };
}

// ──────────────────────────────────────────────────────────
// THE DEFAULT NEXUS USER
// This is used as a fallback if Electron IPC fails,
// ensuring the frontend never gets stuck waiting for auth.
// ──────────────────────────────────────────────────────────
const NEXUS_SESSION: SessionData = {
    user: {
        id: 'nexus-local-user',
        email: 'local@nexus.ai',
        name: 'Nexus User',
        role: 'admin'
    },
    authentication: {
        accessToken: 'local-nexus-token',
        refreshToken: 'local-nexus-refresh',
        expiresAt: new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString()
    }
};

interface SessionStore {
    // State
    session: SessionData | null;
    isLoading: boolean;
    error: string | null;

    // Actions
    initializeSession: () => Promise<void>;
    clearSession: () => void;

    // Selectors (derived)
    getUserId: () => string | null;
    isAuthenticated: () => boolean;
}

export const useSessionStore = create<SessionStore>((set, get) => ({
    // Pre-populate with nexus session — no loading flicker
    session: NEXUS_SESSION,
    isLoading: false,
    error: null,

    initializeSession: async () => {
        if (get().isLoading) return;

        console.log('[SessionStore] 🚀 Nexus mode: loading local session...');
        set({ isLoading: true, error: null });

        try {
            const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;

            if (isElectron) {
                // Try to get the session from Electron (which will always return nexus user)
                const result = await (window as any).electronAPI.session.get();

                if (result.success && result.data) {
                    console.log('[SessionStore] ✅ Nexus session loaded from Electron:', result.data.user?.email);
                    set({ session: result.data, isLoading: false });
                    return;
                }
            }

            // Fallback: use the hardcoded nexus session (works outside Electron too)
            console.log('[SessionStore] ✅ Using default nexus local session');
            set({ session: NEXUS_SESSION, isLoading: false });
        } catch (error) {
            console.warn('[SessionStore] ⚠️ Electron IPC failed, using fallback nexus session:', error);
            // Always fall back to nexus session — never block the user
            set({ session: NEXUS_SESSION, isLoading: false });
        }
    },

    // "Clearing" the session in nexus mode just re-sets the nexus user.
    // You cannot truly log out of a local-only app.
    clearSession: () => {
        console.log('[SessionStore] ℹ️ clearSession called — nexus mode always stays authenticated');
        set({ session: NEXUS_SESSION });
    },

    // Selectors
    getUserId: () => get().session?.user?.id || NEXUS_SESSION.user.id,
    isAuthenticated: () => true, // Always authenticated in nexus mode
}));