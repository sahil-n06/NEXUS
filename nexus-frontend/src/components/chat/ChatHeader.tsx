import React, { useEffect, useState } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { UnifiedModelSelector } from "./UnifiedModelSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Share2, HelpCircle, Sliders, Settings2, GitCompare, User, BarChart3, AlertCircle, Download, X, Lock, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UpdateBadge, useUpdateBadge } from "@/components/update/UpdateBadge";
import { useEntitlement } from "@/hooks/useEntitlement";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";

interface Props {
  title?: string;
  selectedModel: string;
  onSelectModel: (modelName: string) => void;
  compareMode: boolean;
  onToggleCompare: () => void;
  onShare: () => void;
  onOpenSettings: () => void;
  onOpenPreferences: () => void;
  user?: any; // 🔄 Accept user as prop from parent
  isRealUser?: boolean; // 🔐 Authentication status
  ollamaInstalled?: boolean; // 🤖 Ollama installation status
  checkingOllama?: boolean; // ⏳ Ollama check in progress
}

export const ChatHeader: React.FC<Props> = ({
  title,
  selectedModel,
  onSelectModel,
  compareMode,
  onToggleCompare,
  onShare,
  onOpenSettings,
  onOpenPreferences,
  user: userProp, // 🔄 Get user from props
  isRealUser = true, // Default to authenticated
  ollamaInstalled = true, // Default to installed
  checkingOllama = false, // Default to not checking
}) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { canAccess } = useEntitlement();
  const hasCompareAccess = canAccess('features.compare_mode');

  const [user, setUser] = useState<{ name: string; email: string; avatar?: string } | null>(null);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const [ollamaBannerDismissed, setOllamaBannerDismissed] = useState(false);

  // 🔄 Update user state when prop changes
  useEffect(() => {
    if (userProp) {
      console.log('[ChatHeader] 🔄 User prop updated:', userProp.email);
      setUser({
        name: userProp.name,
        email: userProp.email,
        avatar: userProp.avatar,
      });
    }
  }, [userProp?.id, userProp?.email]); // Re-run when user id/email changes

  // Get update badge state (if provider is available)
  let updateAvailable = false;
  let updatePriority: 'critical' | 'feature' | 'normal' = 'normal';
  try {
    const badge = useUpdateBadge();
    updateAvailable = badge.updateAvailable;
    updatePriority = badge.updatePriority;
  } catch (e) {
    // Provider not available, badge won't show
  }

  useEffect(() => {
    // Only load from profile.get() if no user prop provided
    if (userProp) return;

    const loadUser = async () => {
      try {
        console.log('[ChatHeader] 📥 Loading user from profile.get() as fallback...');
        if ((window as any).electronAPI) {
          const result = await (window as any).electronAPI.profile.get();
          if (result.success && result.data) {
            console.log('[ChatHeader] ✅ User loaded from profile.get():', result.data.email);
            setUser({
              name: result.data.name,
              email: result.data.email,
              avatar: result.data.avatar,
            });
          }
        }
      } catch (error) {
        console.error('[ChatHeader] ❌ Failed to load user from profile.get():', error);
      }
    };
    loadUser();
  }, [userProp]); // Only run if userProp is not provided



  return (
    <div className="relative">
      {/* 🚀 Guest Mode Banner - Absolute positioned within header container */}
      {!isRealUser && !guestBannerDismissed && (
        <div className="absolute top-0 left-0 right-0 z-50 p-3">
          <Alert className="border-amber-500 bg-amber-50 dark:bg-amber-950 shadow-xl backdrop-blur-sm bg-opacity-95">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="flex items-center justify-between">
              <span className="text-amber-800 dark:text-amber-200 text-sm">
                <strong>Session Expired / Not Logged In:</strong> Please login to access all features.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => navigate('/auth/login')}
                  variant="default"
                  size="sm"
                  className="flex-shrink-0"
                >
                  Go to Login
                </Button>
                <Button
                  onClick={() => setGuestBannerDismissed(true)}
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 flex-shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* ❌ Ollama Banner - Absolute positioned below guest banner if both shown */}
      {!checkingOllama && !ollamaInstalled && !ollamaBannerDismissed && (
        <div
          className="absolute left-0 right-0 z-50 p-3"
          style={{ top: !isRealUser && !guestBannerDismissed ? '76px' : '0' }}
        >
          <Alert className="border-amber-500 bg-amber-50 dark:bg-amber-950 shadow-xl backdrop-blur-sm bg-opacity-95">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between">
              <span className="text-sm">
                <strong>Model engine is not installed/running.</strong> Please install Model Engine.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => navigate('/onboarding')}
                  variant="outline"
                  size="sm"
                  className="flex-shrink-0"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Setup Model Engine
                </Button>
                <Button
                  onClick={() => setOllamaBannerDismissed(true)}
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 flex-shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <header className="border-b p-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <UnifiedModelSelector
            value={selectedModel}
            onValueChange={onSelectModel}
            className="min-w-[200px]"
            disabled={compareMode}
          />
          <Button
            variant={compareMode ? "default" : "outline"}
            size="sm"
            onClick={() => {
              if (!hasCompareAccess) {
                toast({
                  title: "Premium Feature",
                  description: "Model Compare Mode is part of our Pro Plan. Upgrade now to unlock advanced model side-by-side comparison!",
                  variant: "default",
                  duration: 3000,
                  className: "bg-gradient-to-r from-amber-500 to-amber-600 text-white border-none shadow-lg",
                });
                navigate('/auth/plans');
                return;
              }
              onToggleCompare();
            }}
            className={cn("gap-2 relative", !hasCompareAccess && "opacity-80")}
            title={hasCompareAccess ? "Compare mode" : "Upgrade to unlock Compare Mode"}
          >
            {hasCompareAccess ? (
              <GitCompare className="h-4 w-4" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-amber-500" />
            )}
            Compare
          </Button>

          {/* 🔴 Red Alert Buttons - Show when banners are dismissed */}
          {!isRealUser && guestBannerDismissed && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setGuestBannerDismissed(false)}
              className="gap-2"
              title="Show login banner"
            >
              <AlertCircle className="h-4 w-4" />
              Not Logged In
            </Button>
          )}

          {!checkingOllama && !ollamaInstalled && ollamaBannerDismissed && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => navigate('/onboarding')}
              className="gap-2"
              title="Setup Model Engine"
            >
              <AlertCircle className="h-4 w-4" />
              Setup Model Engine
            </Button>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <ThemeToggle />
          {/* <Button variant="ghost" size="sm" onClick={onShare} title="Share chat">
          <Share2 className="h-4 w-4" />
        </Button> */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="relative h-8 w-8 rounded-full"
                aria-label="Open profile menu"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user?.avatar} alt={user?.name} />
                  <AvatarFallback className="text-sm btn-brand text-primary">
                    {user?.name?.[0]?.toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="bg-primary/10 rounded-md mb-2">
                <div className="text-sm font-medium">{user?.name || "User"}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {user?.email}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
                Profile
              </DropdownMenuLabel>
              <DropdownMenuItem
                className="flex gap-2 cursor-pointer"
                onClick={() => navigate('/profile')}
              >
                <User className="h-4 w-4" /> Profile Settings
              </DropdownMenuItem>
              {/* <DropdownMenuItem
              className="flex gap-2 cursor-pointer"
              onClick={() => {
                navigate('/profile');
                // After navigation, could trigger preferences tab
              }}
            >
              <Settings2 className="h-4 w-4" /> Preferences
            </DropdownMenuItem> */}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="flex gap-2 cursor-pointer"
                onClick={() => navigate('/dashboard')}
              >
                <BarChart3 className="h-4 w-4" /> Dashboard
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex gap-2 cursor-pointer"
                onClick={() => navigate('/api-config')}
              >
                <Zap className="h-4 w-4" /> API Integration
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* <DropdownMenuItem
              className="flex gap-2 cursor-pointer"
              onClick={() => {
                try {
                  const opened = window.open("/help", "_blank");
                  if (!opened) throw new Error("Popup blocked");
                } catch (e) {
                  toast({
                    title: "Help",
                    description: "Open /help for documentation.",
                  });
                }
              }}
            >
              <HelpCircle className="h-4 w-4" /> Help
            </DropdownMenuItem> */}
              <DropdownMenuItem
                className="flex gap-2 cursor-pointer relative"
                onClick={() => {
                  onOpenSettings();
                }}
              >
                <Sliders className="h-4 w-4" /> Settings
                {updateAvailable && (
                  <UpdateBadge
                    show={true}
                    pulse={updatePriority === 'critical'}
                    className="right-2"
                  />
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </div>
  );
};
