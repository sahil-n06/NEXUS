// src/providers/AppProvider.tsx
import React, { createContext, useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSessionStore } from "@/stores/useSessionStore";
import { useConversationStore } from "@/stores/useConversationStore";
import { useMessageStore } from "@/stores/useMessageStore";

type Theme = "light" | "dark" | "system";

interface AppContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;

  // Derived from SessionStore
  user: { id: string; email: string; name?: string } | null;
  isAuthenticated: boolean;
  sessionLoading: boolean;

  appReady: boolean;
  profileLoaded: boolean;

  compactMode: boolean;
  setCompactMode: (compact: boolean) => void;
  reducedMotion: boolean;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  betaOpen: boolean;
  setBetaOpen: (open: boolean) => void;

  signout: () => Promise<void>;
}

export const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  // ============================================================
  // 🎯 SESSION STORE (Single Source of Truth)
  // ============================================================
  // Nexus mode: session is always the local user, always authenticated
  const session = useSessionStore(state => state.session);
  const sessionLoading = false; // Never loading in nexus mode
  const initializeSession = useSessionStore(state => state.initializeSession);
  const isAuthenticated = true; // Always authenticated

  const user = session?.user
    ? {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    }
    : null;

  // ============================================================
  // OTHER STORES (kept for interface compatibility)
  // ============================================================
  // ============================================================
  // UI STATE
  // ============================================================
  const [theme, setThemeState] = useState<Theme>(
    (localStorage.getItem("theme") as Theme) || "system"
  );
  const [compactMode, setCompactMode] = useState(
    localStorage.getItem("compactMode") === "true"
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [betaOpen, setBetaOpen] = useState(false);

  const [appReady, setAppReady] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const hasInitialized = React.useRef(false);

  // ============================================================
  // EFFECT 1: Deep Initialization Sequence
  // ============================================================
  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;

    const bootApp = async () => {
      console.log('🚀 [AppProvider] Starting Deep Initialization Sequence...');
      
      try {
        // 1. Initialize session first
        await initializeSession();
        
        // 2. Load heavy data (Conversations, Entitlements, etc)
        // We import it here to avoid top-level circular dependencies if any
        const { initializeApp: runInit } = await import("@/lib/appInit");
        const result = await runInit() as any;
        
        if (result.success) {
          console.log('✅ [AppProvider] App data rehydrated successfully');
        } else {
          console.warn('⚠️ [AppProvider] App data rehydration had errors:', result.errors);
        }
      } catch (error) {
        console.error('❌ [AppProvider] Critical boot failure:', error);
      } finally {
        // 🎯 The app is only "Ready" after all data is loaded
        console.log('🏁 [AppProvider] Initialization complete. Marking app as ready.');
        setAppReady(true);
        setProfileLoaded(true);
      }
    };

    bootApp();
  }, [initializeSession]);

  // ============================================================
  // EFFECT 3: profile:updated listener
  // ============================================================
  useEffect(() => {
    const isElectron =
      typeof window !== "undefined" &&
      (window as any).electronAPI !== undefined;

    if (!isElectron) return;

    // Still listen for profile updates but no cloud fetches
    const unsubscribe = (window as any).electronAPI.profile?.onUpdate?.(
      async () => {
        console.log('[AppProvider] ℹ️ Profile update received (nexus mode)');
      }
    );

    return () => unsubscribe?.();
  }, []);

  // ============================================================
  // EFFECT 4: Nexus routing — always direct to /chat
  // Any auth or welcome route gets redirected to the main app.
  // ============================================================
  useEffect(() => {
    if (!appReady) return;

    const authRoutes = [
      "/",
      "/auth/login",
      "/auth/register",
      "/auth/plans",
      "/auth/payment",
      "/auth/plan-confirmation",
    ];

    const currentPath = location.pathname;

    // If user somehow lands on login/welcome/plans, send them to chat
    if (authRoutes.includes(currentPath)) {
      console.log('[AppProvider] 🚀 Nexus mode: redirecting auth route to /chat');
      navigate("/chat");
    }
  }, [appReady, location.pathname]);

  // ============================================================
  // EFFECT 5: Theme
  // ============================================================
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");

    if (theme === "system") {
      const systemTheme = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches
        ? "dark"
        : "light";
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  }, [theme]);

  // ============================================================
  // EFFECT 6: Reduced motion
  // ============================================================
  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    setReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) =>
      setReducedMotion(e.matches);

    mediaQuery.addEventListener("change", handleChange);
    return () =>
      mediaQuery.removeEventListener("change", handleChange);
  }, []);

  // ============================================================
  // EFFECT 7: Persist UI
  // ============================================================
  useEffect(() => {
    localStorage.setItem("compactMode", compactMode.toString());
  }, [compactMode]);

  // ============================================================
  // SIGNOUT
  // ============================================================
  const signout = async () => {
    // In nexus local mode, there is no real sign-out.
    // We just reset conversation state but keep the user session active.
    console.log('[AppProvider] ℹ️ signout called — nexus mode: resetting app state only');
    try {
      useConversationStore.getState().reset();
      useMessageStore.getState().reset();
      localStorage.removeItem("lastActiveConversationId");
    } catch (_) {}
    // Stay on /chat — no redirect to welcome page in nexus mode
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem("theme", newTheme);
  };

  const value = React.useMemo(() => ({
    theme,
    setTheme,
    user,
    isAuthenticated,
    sessionLoading,
    appReady,
    profileLoaded,
    compactMode,
    setCompactMode,
    reducedMotion,
    sidebarOpen,
    setSidebarOpen,
    betaOpen,
    setBetaOpen,
    signout,
  }), [
    theme, 
    user, 
    isAuthenticated, 
    sessionLoading, 
    appReady, 
    profileLoaded, 
    compactMode, 
    reducedMotion, 
    sidebarOpen, 
    betaOpen
  ]);

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
