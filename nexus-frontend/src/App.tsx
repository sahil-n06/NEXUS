import React, { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppProvider } from "@/providers/AppProvider";
import ErrorBoundary from "@/components/ErrorBoundary";
import UpdateNotification from "@/components/update/UpdateNotification";
import { UpdateBadgeProvider } from "@/components/update/UpdateBadge";
import UserChat from "./pages/UserChat";
import OnboardingPage from "./pages/OnboardingPage";
import ModelManagementPage from "./pages/ModelManagementPage";
import ApiConfigPage from "./pages/ApiConfig";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import Dashboard from "./pages/Dashboard";
import SupportPage from "./pages/Support";
import { initializeApp } from "@/lib/appInit";
import CustomTitleBar from "@/components/CustomTitleBar";
import { useApp } from "@/hooks/useApp";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const AppContent = () => {
  const { appReady } = useApp();

  // Splash screen while app initializes (should be near-instant in nexus mode)
  if (!appReady) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5">
        <div className="text-center space-y-6">
          <div className="relative">
            <div className="absolute inset-0 blur-2xl bg-primary/20 animate-pulse rounded-full"></div>
            <img
              src="./Logos/Nexus-Square.png"
              alt="Nexus"
              className="w-24 h-24 mx-auto relative z-10 animate-spin-slow"
            />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold">Loading Nexus...</h2>
            <p className="text-sm text-muted-foreground">Your private AI workspace</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="flex flex-col w-full h-screen">
        {/* Custom Title Bar for Electron */}
        <CustomTitleBar />

        <main className="flex-1">
          <ErrorBoundary>
            {/* ✅ Always render UserChat to prevent remounting */}
            <div style={{
              display: 'block',
              height: '100%'
            }}>
              <UserChat />
            </div>

            <Routes>
              {/* Root: always redirect to chat — no welcome page */}
              <Route path="/" element={<Navigate to="/chat" replace />} />

              {/* Auth routes: redirect to chat — no login in nexus mode */}
              <Route path="/auth/*" element={<Navigate to="/chat" replace />} />

              {/* Onboarding */}
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/model-management" element={<ModelManagementPage />} />

              {/* Main App Routes */}
              <Route path="/chat" element={<div />} />
              <Route path="/api-config" element={<ApiConfigPage />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/support" element={<SupportPage />} />

              {/* 404 */}
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<Navigate to="/404" replace />} />
            </Routes>
          </ErrorBoundary>
        </main>
      </div>
    </ErrorBoundary>
  );
};

const App = () => {
  // 🎯 Initialization is now managed by AppProvider to ensure a linear sequence
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <AppProvider>
            <UpdateBadgeProvider>
              <TooltipProvider>
                <AppContent />
                {/* Auto-update notification system */}
                <UpdateNotification />
                <Toaster />
                <Sonner />
              </TooltipProvider>
            </UpdateBadgeProvider>
          </AppProvider>
        </HashRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
