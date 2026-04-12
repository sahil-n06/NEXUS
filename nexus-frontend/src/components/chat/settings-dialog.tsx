import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Shield, Settings2, Bell, Users, Info, Download, HeadphonesIcon, Mail, Phone, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { UpdateSettings } from "@/components/update/UpdateSettings";
import { useUpdateBadge } from "@/components/update/UpdateBadge";
import { useEntitlement } from "@/hooks/useEntitlement";
import { Lock, Cpu } from "lucide-react";
import { ModelPreferenceDialog } from "@/components/entitlements/ModelPreferenceDialog";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  compact: boolean;
  onToggleCompact: () => void;
  compareMode: boolean;
  onToggleCompare: () => void;
  onOpenPreferences?: (tab?: string) => void;
}

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onOpenChange,
  compact,
  onToggleCompact,
  compareMode,
  onToggleCompare,
  onOpenPreferences,
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("general");
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [showModelConfig, setShowModelConfig] = useState(false);
  const [activeRuntimeId, setActiveRuntimeId] = useState<'llama-cpp' | 'ollama'>('llama-cpp');
  const [runtimeSwitching, setRuntimeSwitching] = useState(false);

  // Get update badge state
  let updateAvailable = false;
  try {
    const badge = useUpdateBadge();
    updateAvailable = badge.updateAvailable;
  } catch (e) {
    // Provider not available, badge won't show
  }

  // Check if running in Electron
  const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
  const { canAccess, getSupportLevel } = useEntitlement();
  const hasCompareAccess = canAccess('features.compare_mode');

  // Support Level Check
  const supportLevel = getSupportLevel('basic');
  const showPhoneSupport = ['priority', 'dedicated'].includes(supportLevel);

  // Load current version from Electron API
  useEffect(() => {
    const loadVersion = async () => {
      if (isElectron && (window as any).electronAPI?.system?.getUpdateStatus) {
        try {
          const result = await (window as any).electronAPI.system.getUpdateStatus();
          if (result.success && result.data?.currentVersion) {
            setCurrentVersion(result.data.currentVersion);
          }
        } catch (error) {
          console.error('Failed to load version:', error);
        }
      }
    };
    loadVersion();
  }, [isElectron]);

  // Load active inference runtime from Electron
  useEffect(() => {
    const loadRuntime = async () => {
      if (activeTab === "about" && (window as any).electronAPI) {
        // Logic to show app info
      }
      if (isElectron && (window as any).electronAPI?.ollama?.getRuntime) {
        try {
          const result = await (window as any).electronAPI.ollama.getRuntime();
          if (result.success && result.runtimeId) {
            setActiveRuntimeId(result.runtimeId);
          }
        } catch (error) {
          console.error('Failed to load runtime:', error);
        }
      }
    };
    loadRuntime();
  }, [isElectron, activeTab]);

  const handleRuntimeToggle = async (useLlamaCpp: boolean) => {
    if (!isElectron || !(window as any).electronAPI?.ollama?.setRuntime) return;
    const runtimeId = useLlamaCpp ? 'llama-cpp' : 'ollama';
    setRuntimeSwitching(true);
    try {
      const result = await (window as any).electronAPI.ollama.setRuntime(runtimeId);
      if (result.success) {
        setActiveRuntimeId(runtimeId);
      }
    } catch (error) {
      console.error('Failed to switch runtime:', error);
    } finally {
      setRuntimeSwitching(false);
    }
  };

  const handleApiConfig = () => {
    onOpenChange(false); // Close settings dialog
    navigate('/api-config'); // Navigate to API configuration page
  };

  const handleManageUpdates = () => {
    onOpenChange(false); // Close settings dialog
    if (onOpenPreferences) {
      onOpenPreferences('advanced'); // Open preferences with advanced tab
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[85vh] p-0">
        <div className="flex h-full">
          {/* Sidebar Navigation */}
          <div className="w-48 border-r bg-muted/30 p-4 space-y-1">
            <h2 className="text-sm font-semibold mb-3 px-3 text-muted-foreground">Settings</h2>
            <Button
              variant={activeTab === "general" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("general")}
              className="w-full justify-start text-sm"
            >
              <Settings2 className="mr-2 h-4 w-4" />
              General
            </Button>
            {isElectron && (
              <Button
                variant={activeTab === "updates" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveTab("updates")}
                className="w-full justify-start text-sm relative"
              >
                <Download className="mr-2 h-4 w-4" />
                Updates
                {updateAvailable && (
                  <span className="absolute top-1 right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                  </span>
                )}
              </Button>
            )}
            {/* <Button
              variant={activeTab === "integrations" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("integrations")}
              className="w-full justify-start text-sm"
            >
              <Shield className="mr-2 h-4 w-4" />
              Integrations
            </Button> */}
            <Button
              variant={activeTab === "about" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("about")}
              className="w-full justify-start text-sm"
            >
              <Info className="mr-2 h-4 w-4" />
              About
            </Button>
            <Button
              variant={activeTab === "support" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("support")}
              className="w-full justify-start text-sm"
            >
              <HeadphonesIcon className="mr-2 h-4 w-4" />
              Support
            </Button>
          </div>

          {/* Main Content */}
          <div className="flex-1 flex flex-col">
            <DialogHeader className="px-6 pt-6 pb-4">
              <DialogTitle className="text-xl">
                {activeTab === "general" && "General"}
                {activeTab === "updates" && "Software Updates"}
                {activeTab === "integrations" && "Integrations"}
                {activeTab === "about" && "About"}
                {activeTab === "support" && "Support"}
              </DialogTitle>
              <DialogDescription>
                {activeTab === "general" && "Manage your overall preferences and settings for the application."}
                {activeTab === "updates" && "Check for and install app updates to get the latest features."}
                {activeTab === "integrations" && "Configure external AI model APIs and integrations."}
                {activeTab === "about" && "Information about this application and version details."}
                {activeTab === "support" && "Get help and support from our team."}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto px-6 pb-6 custom-scrollbar">
              {/* General Tab */}
              {activeTab === "general" && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold">Display Settings</h3>
                    {/* <div className="flex items-center justify-between p-3 rounded-lg border bg-card">
                      <div>
                        <p className="text-sm font-medium">Compact Mode</p>
                        <p className="text-xs text-muted-foreground">
                          Reduce spacing in messages for a denser view
                        </p>
                      </div>
                      <Switch checked={compact} onCheckedChange={onToggleCompact} />
                    </div> */}
                    <div className={`flex items-center justify-between p-3 rounded-lg border bg-card ${!hasCompareAccess ? 'opacity-50 grayscale select-none cursor-not-allowed' : ''}`}>
                      <div className="flex items-center gap-2">
                        <div>
                          <p className="text-sm font-medium flex items-center gap-2">
                            Compare Mode
                            {!hasCompareAccess && <Lock className="w-3 h-3 text-amber-500" />}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Show parallel model outputs side by side
                            {!hasCompareAccess && " (Pro Feature)"}
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={compareMode && hasCompareAccess}
                        onCheckedChange={hasCompareAccess ? onToggleCompare : undefined}
                        disabled={!hasCompareAccess}
                      />
                    </div>
                  </div>
                  
                  {/* Model Management */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold">Model Management</h3>
                    <div className="p-4 rounded-lg border bg-card space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-md bg-primary/10">
                          <Cpu className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">Model Configuration & Quotas</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            View your enabled Local vs API models and check usage against your plan limits.
                          </p>
                        </div>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="w-full"
                        onClick={() => setShowModelConfig(true)}
                      >
                        Config Model Preference
                      </Button>
                    </div>
                  </div>

                  <ModelPreferenceDialog 
                    open={showModelConfig} 
                    onOpenChange={setShowModelConfig} 
                  />

                  {/* Inference Engine */}
                  {isElectron && (
                    <div className="space-y-4 pt-4">
                      <h3 className="text-sm font-semibold">Inference Engine</h3>
                      <div className="p-4 rounded-lg border bg-card space-y-3">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-md bg-primary/10">
                            <Cpu className="h-5 w-5 text-primary" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm font-medium">Local GGUF (llama-cpp)</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {activeRuntimeId === 'llama-cpp'
                                ? 'Running model files directly on your device via node-llama-cpp. Fully offline, no external service needed.'
                                : 'Currently using Ollama. Enable to switch to local GGUF inference via node-llama-cpp.'}
                            </p>
                          </div>
                          <Switch
                            checked={activeRuntimeId === 'llama-cpp'}
                            onCheckedChange={handleRuntimeToggle}
                            disabled={runtimeSwitching}
                          />
                        </div>
                        <div className="text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                          Active engine: <span className="font-mono font-medium">{activeRuntimeId}</span>
                          {runtimeSwitching && ' — switching…'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Updates Tab */}
              {activeTab === "updates" && isElectron && (
                <div className="space-y-6">
                  <UpdateSettings />
                </div>
              )}

              {/* Integrations Tab */}
              {activeTab === "integrations" && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold">External API Integration</h3>
                    <div className="p-4 rounded-lg border bg-card space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-md bg-primary/10">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="h-5 w-5 text-primary"
                          >
                            <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                            <path d="M3 12v5h16a2 2 0 0 1 0 4H3v-4" />
                          </svg>
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">Configure AI Model APIs</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Connect to external AI providers like OpenAI, Anthropic, and more
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleApiConfig}
                        className="w-full"
                      >
                        Open API Configuration
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* About Tab */}
              {activeTab === "about" && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg border bg-card text-center space-y-3">
                      <div className="inline-flex p-3 rounded-full bg-primary/10 dark:bg-gray-800">
                        {/* <Settings2 className="h-8 w-8 text-primary" /> */}
                        {/* Logo */}
                        <div className="flex items-center gap-2">
                          <img
                            src="./Logos/Nexus-Square.png"
                            alt="Nexus Logo"
                            className="w-6 h-6 rounded-md"
                          />
                          {/* <span className="text-sm font-semibold text-white">
                            {appInfo.name}
                          </span> */}
                          <img
                            src="./Logos/Nexus-Logo-Horizontal.png"
                            alt="Nexus Logo"
                            className="h-10 w-auto object-contain"
                          />
                        </div>
                      </div>
                      <div>
                        {/* <h3 className="font-semibold text-lg">NexusAI Desktop</h3> */}
                        <p className="text-sm text-muted-foreground">
                          Version {currentVersion}
                        </p>
                      </div>
                      <Separator />
                      <div className="text-xs text-muted-foreground space-y-1">
                        <p>© 2026 NexusAI. All rights reserved.</p>
                        <p>AI-powered desktop application</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Support Tab */}
              {activeTab === "support" && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold">Contact & Support</h3>

                    {/* Contact Methods */}
                    <div className="space-y-3">
                      <div className="p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
                        <div className="flex items-start gap-3">
                          <Mail className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground">Email</p>
                            <a href="mailto:tech@nexusai.group" className="text-xs text-foreground hover:text-primary transition-colors break-all font-medium">
                              tech@nexusai.group
                            </a>
                          </div>
                        </div>
                      </div>

                      {showPhoneSupport && (
                      <div className="p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
                        <div className="flex items-start gap-3">
                          <Phone className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">Phone</p>
                            <ul>
                              <li>
                                <a href="tel:(02) 9037 7801" className="text-xs text-foreground hover:text-primary transition-colors font-medium">
                                  (02) 9037 7801
                                </a>
                              </li>
                              <li>
                                <a href="tel:+61290377801" className="text-xs text-foreground hover:text-primary transition-colors font-medium">
                                  +61290377801
                                </a>
                              </li>
                            </ul>
                          </div>
                        </div>
                      </div>
                      )}
                    </div>

                    <Separator />

                    {/* Full Support Page Link */}
                    <div className="p-4 rounded-lg border bg-muted/30 space-y-3">
                      <div className="flex items-start gap-2">
                        <HeadphonesIcon className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-foreground">Send us a message</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Fill out a contact form and we'll get back to you shortly
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onOpenChange(false);
                          navigate('/support');
                        }}
                        className="w-full hover:bg-primary/10"
                      >
                        Open Support Page
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="px-6 pb-6 pt-4 border-t">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
