import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/providers/AuthProvider";
import { CircleLoader } from "@/components/ui/loader";

/**
 * Protects private routes for user-only desktop application.
 * If user not authenticated and auth loading finished, redirect to /auth/login.
 * Users now control navigation to plans and onboarding pages - no auto-skip.
 */
export const ProtectedRoute: React.FC<{ children: React.ReactElement }> = ({
  children,
}) => {
  const { isAuthenticated, loading, user } = useAuth();
  
  // Show loading while checking auth
  if (loading) {
    return <CircleLoader fullscreen label="Authorizing session..." showLabel />;
  }
  
  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }
  
  // Let user control navigation - no auto-skip logic for plans/onboarding pages
  return children;
};

export default ProtectedRoute;