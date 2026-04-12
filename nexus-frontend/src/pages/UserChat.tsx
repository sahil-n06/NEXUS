// src/pages/UserChat.tsx - FIXED VERSION
import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import BaseChatInterface from "@/components/chat/BaseChatInterface";
import { createChatService } from "@/services/chatService";
import { getAuthToken } from "@/services/smartChat.service";
import { useToast } from "@/hooks/use-toast";
import { useSubscription } from "@/hooks/useSubscription";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertCircle, Download, Loader2, ShieldAlert, Sparkles, Info } from "lucide-react";
import onboardingService from "@/services/onboarding";
import { detectModelEngines } from "@/services/modelSources.service";
import { useApp } from "@/hooks/useApp";
import { useEntitlementStore } from "@/stores/useEntitlementStore";
import { useSubscriptionStore } from "@/stores/useSubscriptionStore";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const UserChat: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { subscription, isLoading: loadingSubscription } = useSubscription();
  const { profileLoaded, isAuthenticated, user, signout } = useApp();
  const loadEntitlements = useEntitlementStore(state => state.loadEntitlements);
  const refreshEntitlements = useEntitlementStore(state => state.refreshEntitlements);
  const isSyncingEntitlements = useEntitlementStore(state => state.isLoading);
  const usageSummary = useEntitlementStore(state => state.usage);
  const location = useLocation();

  // ============================================================
  // 🎯 ALL HOOKS MUST BE AT THE TOP - NO CONDITIONS BEFORE THIS
  // ============================================================
  const [savedPrompts, setSavedPrompts] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isRealUser, setIsRealUser] = useState<boolean>(false);
  const [isLoadingUser, setIsLoadingUser] = useState<boolean>(true);
  const [ollamaInstalled, setOllamaInstalled] = useState<boolean>(true);
  const [checkingOllama, setCheckingOllama] = useState<boolean>(true);
  const [showSelectionDialog, setShowSelectionDialog] = useState(false);
  const [tempSelectedModels, setTempSelectedModels] = useState<string[]>([]);
  const [ollamaStatus, setOllamaStatus] = useState<any>(null);
  const [isSavingModels, setIsSavingModels] = useState(false);
  const [showSetupDialog, setShowSetupDialog] = useState(false);
  const [setupChoice, setSetupChoice] = useState<'engine' | 'none'>('none');
  const [sourceSnapshot, setSourceSnapshot] = useState({
    localModelCount: 0,
    apiModelCount: 0,
    scanned: false
  });

  const chatService = createChatService();

  // ============================================================
  // FORMAT BYTES HELPER
  // ============================================================
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  // ============================================================
  // CHECK MODELS LIMIT
  // ============================================================
  // Quota checking removed for Nexus Unlimited
  const checkModelsLimit = async (userId: string) => {
    return; // No-op
  };

  const handleSaveModelSelection = async () => {
    if (!currentUser?.id || isSavingModels) return;

    setIsSavingModels(true);
    try {
      const result = await (window as any).electronAPI.ollama.setPreferredModels(
        currentUser.id,
        tempSelectedModels
      );

      if (result.success) {
        toast({
          title: "Selection Saved",
          description: `You have successfully enabled ${tempSelectedModels.length} models.`,
        });
        setShowSelectionDialog(false);
        window.location.reload();
      } else {
        throw new Error(result.error || 'Failed to save selection');
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setIsSavingModels(false);
    }
  };

  // ============================================================
  // 🚀 SEQUENTIAL LOADING DATA FETCH
  // ============================================================
  useEffect(() => {
    let isMounted = true;

    const loadAllData = async () => {
      if (!isAuthenticated || !user?.id) {
        if (isMounted) {
          setCurrentUser(null);
          setIsRealUser(false);
          setIsLoadingUser(false);
        }
        return;
      }

      // Set loading true immediately at start of sequence
      setIsLoadingUser(true);
      
      try {
        const isFromOnboarding = location.state?.fromOnboarding === true;
        console.log(`🚀 [UserChat] Initializing data load. fromOnboarding: ${isFromOnboarding}`);

        // STEP 1: Check Ollama
        console.log('🔍 [STEP 1] Check Ollama...');
        let ollamaStatus = { installed: false, running: false };
        try {
          ollamaStatus = await onboardingService.checkOllama();
          if (isMounted) setOllamaInstalled(ollamaStatus.installed && ollamaStatus.running);
        } catch (error) {
          console.error('❌ [STEP 1] Ollama check failed:', error);
          if (isMounted) setOllamaInstalled(false);
        }
        if (isMounted) setCheckingOllama(false);

        // STEP 2: Load Session
        const sessionResult = await (window as any).electronAPI.session.get();

        if (!isMounted) return;

        if (!sessionResult?.success || !sessionResult.data?.user) {
          setCurrentUser(null);
          setIsRealUser(false);
          setIsLoadingUser(false);
          navigate('/');
          return;
        }

        const sessionUser = sessionResult.data.user;

        // STEP 3: Check user_profile
        let profileData = null;
        let isValidProfile = false;

        const profileResult = await (window as any).electronAPI.profile.get();
        if (profileResult?.success && profileResult.data) {
          profileData = profileResult.data;
          isValidProfile = true;
          await loadEntitlements(profileData.id);
          if (sessionResult.data?.authentication?.accessToken) {
            refreshEntitlements(profileData.id, sessionResult.data.authentication.accessToken);
          }
        }

        // STEP 4: Decision
        if (isMounted) {
          if (isValidProfile && profileData) {
            setCurrentUser({
              id: profileData.id,
              name: profileData.name,
              email: profileData.email,
              role: sessionUser.role || 'user',
              bio: profileData.bio || '',
              profile_image_url: profileData.avatar || '/default-avatar.png',
              preferences: profileData.preferences || {},
            });
            setIsRealUser(true);
          } else {
            setCurrentUser(null);
            setIsRealUser(false);
            navigate('/');
          }
          setIsLoadingUser(false);
        }
      } catch (err) {
        console.error('Data load error:', err);
        if (isMounted) setIsLoadingUser(false);
      }
    };

    loadAllData();

    // 🔄 REFRESH ON FOCUS / VISIBILITY CHANGE
    let lastFocusTime = 0;
    const FOCUS_DEBOUNCE_MS = 5000; // 5 seconds

    const handleFocus = () => {
      const now = Date.now();
      if (now - lastFocusTime < FOCUS_DEBOUNCE_MS) {
        return;
      }
      lastFocusTime = now;

      // Only refresh if user is logged in
      if (user?.id) {
        const token = getAuthToken();
        if (token) {
          refreshEntitlements?.(user.id, token);
        }
        window.dispatchEvent(new CustomEvent('refresh-models'));
      }
    };

    window.addEventListener('focus', handleFocus);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') handleFocus();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, user?.id, location.pathname, toast, loadEntitlements, refreshEntitlements]);

  // Log subscription data when loaded
  useEffect(() => {
    if (subscription && !loadingSubscription) {
      console.log('📊 [UserChat] Subscription loaded:', {
        status: subscription.status,
        plan_name: subscription.plan_name,
        isPaid: subscription.price > 0,
      });
    }
  }, [subscription, loadingSubscription]);

  // Load saved prompts
  useEffect(() => {
    console.log('[UserChat] 🔍 Prompts useEffect triggered:', {
      isRealUser,
      currentUser: currentUser?.id,
      userId: currentUser?.id,
      isDesktopUser: currentUser?.id === 'desktop-user'
    });

    if (!isRealUser || !currentUser || !currentUser.id || currentUser.id === 'desktop-user') {
      console.log('[UserChat] ⏭️ Skipping prompts - isRealUser:', isRealUser, 'currentUser:', currentUser?.id);
      setSavedPrompts([]);
      return;
    }

    const loadPrompts = async () => {
      try {
        console.log('[UserChat] 📚 Loading saved prompts for user:', currentUser.id);

        if (!(window as any).electronAPI?.savedPrompt?.list) {
          console.warn('[UserChat] ⚠️ Prompts API not available');
          setSavedPrompts([]);
          return;
        }

        const result = await (window as any).electronAPI.savedPrompt.list(currentUser.id, 100);
        console.log('[UserChat] 📡 API Result:', result);

        if (result.success && Array.isArray(result.data)) {
          console.log('[UserChat] ✅ Loaded prompts:', result.data.length, result.data);
          setSavedPrompts(result.data);
        } else {
          console.error('[UserChat] ❌ Failed to load prompts - success:', result.success, 'error:', result.error);
          setSavedPrompts([]);
        }
      } catch (error) {
        console.error('[UserChat] ❌ Error loading prompts:', error);
        setSavedPrompts([]);
      }
    };

    loadPrompts();
  }, [isRealUser, currentUser?.id]);

  // Check model quota
  useEffect(() => {
    const shouldCheckQuota =
      location.pathname === '/chat' &&
      !isLoadingUser &&
      currentUser?.id &&
      usageSummary &&
      Object.keys(usageSummary).length > 0 &&
      !isSyncingEntitlements &&
      false; // 🛡️ DISABLED: Nexus Unlimited mode doesn't need quota checks 🛡️

    if (shouldCheckQuota) {
      console.log('🛡️ [Quota] Triggering check for user:', currentUser.id);
      checkModelsLimit(currentUser.id);
    } else if (isSyncingEntitlements) {
      console.log('⏳ [Quota] Waiting for entitlement sync to complete...');
    }
  }, [currentUser?.id, usageSummary, isSyncingEntitlements, location.pathname, isLoadingUser]);

  // New flow bootstrap: when user lands on /chat, detect available model sources.
  useEffect(() => {
    let cancelled = false;

    const detectSources = async () => {
      if (location.pathname !== '/chat' || isLoadingUser || !isRealUser || !currentUser?.id) {
        return;
      }

      const setupDismissed = localStorage.getItem('nexus.setup.dismissed') === 'true';
      if (setupDismissed || sourceSnapshot.scanned) {
        return;
      }

      try {
        const engineInfo = await detectModelEngines();
        const localModelCount = (engineInfo.local.modelsCount || 0) + (engineInfo.ollama.available ? 1 : 0);

        let apiModelCount = 0;
        if ((window as any).electronAPI?.externalApi?.list) {
          const apiResult = await (window as any).electronAPI.externalApi.list(currentUser.id);
          if (apiResult?.success && Array.isArray(apiResult.data)) {
            apiModelCount = apiResult.data.filter((entry: any) => entry?.is_active !== false).length;
          }
        }

        if (cancelled) return;

        setSourceSnapshot({ localModelCount, apiModelCount, scanned: true });

        if (localModelCount === 0 && apiModelCount === 0) {
          setShowSetupDialog(true);
        }
      } catch (error) {
        console.error('[UserChat] Source detection failed:', error);
      }
    };

    detectSources();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, isLoadingUser, isRealUser, currentUser?.id]);

  // 🎯 Removed aggressive profileLoaded guard to prevent dual-loaders
  // The internal isLoadingUser state below handles the transition.

  // 🚀 LOADING SCREEN - Show while data is being fetched
  // If isLoadingUser is false, we allow currentUser to be null (Guest Mode)
  if (isLoadingUser) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
        <div className="text-center space-y-8 animate-in fade-in duration-500">
          <div className="relative">
            <div className="absolute inset-0 blur-2xl bg-primary/20 animate-pulse rounded-full"></div>
            <img
              src="./Logos/Nexus-Square.png"
              alt="Nexus"
              className="w-32 h-32 mx-auto relative z-10 animate-shine"
            />
          </div>
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-foreground animate-pulse">
              Nexus
            </h2>
            <div className="flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">
                {checkingOllama ? 'Initializing AI Engine...' : 'Loading your workspace...'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const refreshSavedPrompts = async () => {
    try {
      if (!isRealUser || !currentUser || !currentUser.id || currentUser.id === 'desktop-user') {
        console.log('[UserChat] Cannot refresh prompts - no valid user');
        return;
      }

      if ((window as any).electronAPI?.savedPrompt?.list) {
        const userId = currentUser.id;
        console.log('[UserChat] Refreshing prompts for userId:', userId);
        const result = await (window as any).electronAPI.savedPrompt.list(userId, 100);

        if (result.success && Array.isArray(result.data)) {
          console.log('✅ Refreshed saved prompts:', result.data.length);
          setSavedPrompts(result.data || []);
        } else {
          console.warn('Failed to refresh prompts:', result.error);
        }
      }
    } catch (error) {
      console.error("Failed to refresh saved prompts:", error);
    }
  };

  const handleSignOut = async () => {
    try {
      setCurrentUser(null);
      setIsRealUser(false);
      setSavedPrompts([]);
      await signout();
    } catch (error: any) {
      console.error('Logout error:', error);
      toast({
        title: 'Logout Failed',
        description: error.message || 'Unable to logout. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleGoToOnboarding = () => {
    console.log('🔄 Navigating to onboarding page...');
    navigate('/onboarding');
  };

  const handleGoToLogin = () => {
    console.log('🔐 Navigating to login page...');
    navigate('/auth/login');
  };

  const handleOpenModelManagement = () => {
    setShowSetupDialog(false);
    navigate('/model-management');
  };

  const handleOpenApiConfig = () => {
    setShowSetupDialog(false);
    navigate('/api-config');
  };

  const handleImportLocalGguf = async () => {
    if (!(window as any).electronAPI?.ollama?.importGgufFiles) {
      toast({
        title: 'Import unavailable',
        description: 'GGUF import is available only in desktop mode.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const result = await (window as any).electronAPI.ollama.importGgufFiles();
      if (result?.success && result.importedCount > 0) {
        toast({
          title: 'Models imported',
          description: `${result.importedCount} GGUF file(s) imported successfully.`,
        });
        setShowSetupDialog(false);
        localStorage.setItem('nexus.setup.dismissed', 'true');
        window.location.reload();
      }
    } catch (error: any) {
      toast({
        title: 'Import failed',
        description: error?.message || 'Unable to import GGUF models.',
        variant: 'destructive',
      });
    }
  };

  const handleContinueWithEngine = () => {
    localStorage.setItem('nexus.setup.dismissed', 'true');
    setShowSetupDialog(false);
  };

  // ============================================================
  // RENDER MAIN UI
  // ============================================================
  return (
    <div className="chat-page-wrapper h-full">
      <BaseChatInterface
        chatService={chatService}
        user={currentUser}
        isAuthenticated={isRealUser}
        loading={false}
        savedPrompts={savedPrompts}
        refreshSavedPrompts={refreshSavedPrompts}
        onSignOut={handleSignOut}
        headerTitle="Nexus"
        defaultModel="Choose Model"
        ollamaInstalled={ollamaInstalled}
        checkingOllama={checkingOllama}
      />

      <Dialog
        open={showSelectionDialog}
        onOpenChange={() => { }}
      >
        <DialogContent
          className="sm:max-w-[700px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden border-none shadow-2xl"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader className="p-6 bg-orange-50 dark:bg-orange-950/20 border-b border-orange-100 dark:border-orange-900/30">
            <div className="flex items-center gap-4 mb-2">
              <div className="bg-orange-100 dark:bg-orange-900/50 p-3 rounded-xl shadow-sm">
                <ShieldAlert className="w-8 h-8 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <DialogTitle className="text-2xl font-bold text-orange-900 dark:text-orange-100 italic tracking-tight">
                  Model Quota Management
                </DialogTitle>
                <DialogDescription className="text-base text-orange-850 dark:text-orange-200/70">
                  You have {ollamaStatus?.models?.length} models, but your current plan allows only <strong>{usageSummary?.['limits.models_local']?.limit} enabled models</strong>.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-background">
            <div className="bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100/50 dark:border-blue-800/20 p-4 rounded-2xl flex gap-4 backdrop-blur-sm">
              <div className="bg-blue-100 dark:bg-blue-900/40 p-2 rounded-lg h-fit">
                <Info className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-sm text-blue-700/80 dark:text-blue-300/80 leading-relaxed font-medium">
                NexusAI optimizes performance by limiting concurrently enabled models. Choose which models to activate. Others remain safe on your disk but will be hidden from the interface.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between sticky top-0 bg-background/80 backdrop-blur-md z-10 py-1">
                <h4 className="font-bold text-lg flex items-center gap-2 text-foreground">
                  Select Active Models
                  <span className={cn(
                    "text-xs px-3 py-1 rounded-full font-bold shadow-sm",
                    tempSelectedModels.length > (usageSummary?.['limits.models_local']?.limit || 0)
                      ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                  )}>
                    {tempSelectedModels.length} / Unlimited
                  </span>
                </h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ollamaStatus?.models?.map((model: any) => {
                  const isSelected = tempSelectedModels.includes(model.name);
                  const isOverLimit = !isSelected && tempSelectedModels.length >= (usageSummary?.['limits.models_local']?.limit || 0);

                  return (
                    <div
                      key={model.name}
                      onClick={() => {
                        if (isSelected) {
                          setTempSelectedModels(prev => prev.filter(m => m !== model.name));
                        } else if (!isOverLimit) {
                          setTempSelectedModels(prev => [...prev, model.name]);
                        } else {
                          console.log("Model selection limit reached check triggered (unexpected)");
                        }
                      }}
                      className={cn(
                        "group relative flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-300 select-none cursor-pointer",
                        isSelected
                          ? "border-primary bg-primary/5 dark:bg-primary/10 shadow-md scale-[1.02]"
                          : isOverLimit
                            ? "border-muted opacity-40 grayscale bg-muted/5 cursor-not-allowed"
                            : "border-border/50 hover:border-primary/40 hover:bg-muted/10"
                      )}
                    >
                      <div className={cn(
                        "w-6 h-6 rounded-lg flex items-center justify-center border-2 transition-colors",
                        isSelected ? "bg-primary border-primary" : "border-muted-foreground/30"
                      )}>
                        {isSelected && <div className="w-2.5 h-2.5 bg-white rounded-sm animate-in zoom-in-50" />}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-foreground truncate group-hover:text-primary transition-colors">
                          {model.name}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] uppercase font-bold text-muted-foreground/70 bg-muted px-1.5 py-0.5 rounded">
                            {formatBytes(model.size)}
                          </span>
                          <span className="text-[10px] uppercase font-bold text-muted-foreground/70 bg-muted px-1.5 py-0.5 rounded">
                            {model.details?.parameter_size || 'Unknown'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="p-6 bg-muted/10 border-t border-border/50 sm:justify-between items-center backdrop-blur-sm">
            <div className="hidden sm:block text-xs font-medium text-muted-foreground max-w-[60%] leading-relaxed italic">
              Note: Disabled models remain on disk but won't appear in the chat model selector.
            </div>
            <div className="flex gap-4 w-full sm:w-auto">
              <Button
                className="w-full sm:w-auto px-10 h-11 font-bold shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
                onClick={handleSaveModelSelection}
                disabled={isSavingModels || tempSelectedModels.length === 0}
              >
                {isSavingModels ? <Loader2 className="w-5 h-5 mr-3 animate-spin" /> : null}
                ACTIVATE MODELS
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSetupDialog} onOpenChange={setShowSetupDialog}>
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>Set Up Your Model Source</DialogTitle>
            <DialogDescription>
              No active local or API model source was detected. Choose how you want to start chatting.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-sm">
            <div className="rounded-lg border bg-muted/30 p-3">
              <p>Detected local models: <strong>{sourceSnapshot.localModelCount}</strong></p>
              <p>Detected active API providers: <strong>{sourceSnapshot.apiModelCount}</strong></p>
            </div>

            <div className="rounded-lg border p-3 space-y-2">
              <p className="font-medium">Do you already have a model engine configured?</p>
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={setupChoice === 'engine'}
                  onCheckedChange={(checked) => setSetupChoice(checked ? 'engine' : 'none')}
                  id="setup-engine-choice"
                />
                <label htmlFor="setup-engine-choice" className="cursor-pointer">
                  I have model engine (e.g., Ollama) already configured
                </label>
              </div>
            </div>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between">
            <Button variant="outline" onClick={handleOpenApiConfig}>Configure API Models</Button>
            <Button variant="outline" onClick={handleImportLocalGguf}>Import GGUF</Button>
            <Button variant="secondary" onClick={handleOpenModelManagement}>Download Recommended Model</Button>
            <Button onClick={handleContinueWithEngine} disabled={setupChoice !== 'engine'}>Continue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserChat;