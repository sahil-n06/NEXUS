import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getStoredUserProfile } from "@/services/unifiedAuth";

/**
 * LegacyRedirect component for root path "/"
 * Redirects users to their organization-based routes
 * For Electron users (desktop app), skip onboarding and redirect directly to chat
 */
const LegacyRedirect: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // Check if we're in Electron environment
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
    
    // Get user's organization slug
    const userProfile = getStoredUserProfile();
    const orgSlug = userProfile?.organization?.slug;
    
    if (orgSlug) {
      navigate(`/${orgSlug}/org-user`, { replace: true });
    } else {
      // For Electron, redirect directly to a default org-user route
      // since we don't rely on server-side organization management
      if (isElectron) {
        const authProfile = localStorage.getItem('authProfile');
        if (authProfile) {
          navigate('/default/org-user', { replace: true });
        } else {
          navigate('/auth/login', { replace: true });
        }
      } else {
        // Fallback if no organization slug found
        navigate('/auth/login', { replace: true });
      }
    }
  }, [navigate]);

  // Show loading state while redirecting
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-muted-foreground">Redirecting...</p>
      </div>
    </div>
  );
};

export default LegacyRedirect;