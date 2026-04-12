import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useUpdateBadge } from "@/components/update/UpdateBadge";
import { useNavigate } from "react-router-dom";
import { isMac } from "@/utils/platform";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  MessageSquare,
  MoreVertical,
  Edit2,
  Copy,
  Trash2,
  Plus,
  Folder,
  Settings,
  LogOut,
  Search,
  LayoutDashboard,
  PanelLeft,
  X,
  Crown,
  Sparkles,
  Lock,
  Info,
  Gift,
} from "lucide-react";
import UpgradeButton from "@/components/UpgradeButton";
import { useSubscription } from "@/hooks/useSubscription";
import { useToast } from "@/hooks/use-toast";
import PlanDetailsDialog from "@/components/PlanDetailsDialog";
import { useEntitlement } from "@/hooks/useEntitlement";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface SidebarThread {
  id: string;
  title: string;
  updatedAt: Date;
  messagesCount: number;
}

interface ChatSidebarProps {
  threads: SidebarThread[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  chatSearch: string;
  onChatSearch: (v: string) => void;
  onOpenFiles: () => void;
  onOpenPrompts: () => void;
  onOpenSettings: () => void;
  user: { name?: string | null; email?: string | null } | null;
  onSignOut: () => void;
  Logo?: React.ReactNode;
  onBack?: () => void; // For admin dashboard navigation
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  threads,
  activeId,
  onSelect,
  onNew,
  onRename,
  onDuplicate,
  onDelete,
  chatSearch,
  onChatSearch,
  onOpenFiles,
  onOpenPrompts,
  onOpenSettings,
  user,
  onSignOut,
  Logo,
  onBack,
}) => {
  const { toast } = useToast();
  const { canAccess } = useEntitlement();
  const hasFileUploadAccess = true;
  const hasPromptManagerAccess = true;

  // Default branding settings for desktop app - Using CSS variables
  const [brandingSettings] = useState({
    logoName: "NexusAI",
    titleName: "NexusAI",
    primaryColor: "var(--color-primary)",
    buttonTextColor: "var(--btn-primary-text)"
  });

  // User subscription state
  const { subscription, isLoading: isLoadingSubscription, isTrial, isPaid, isCouponMember, refetch } = useSubscription();

  // Plan details dialog state
  const [showPlanDetails, setShowPlanDetails] = useState(false);

  // Rename state
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  const { open: sidebarOpen, toggleSidebar } = useSidebar();

  // App info state
  const [appInfo, setAppInfo] = useState({ name: 'NexusAI', version: '1.0.0' });

  // Network status for connection indicator
  const { isOnline, canReachBackend } = useNetworkStatus();
  const [connectionStatus, setConnectionStatus] = useState({
    status: 'online' as 'online' | 'offline' | 'configuring',
    label: 'Online'
  });
  const [showTooltip, setShowTooltip] = useState(false);

  // Status colors for indicator
  const statusColors = {
    online: 'bg-green-500',
    offline: 'bg-red-500',
    configuring: 'bg-yellow-500'
  };

  // Auto-focus and select text when rename mode is activated
  useEffect(() => {
    if (renameId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renameId]);

  // Get Electron app info on mount
  useEffect(() => {
    if ((window as any).electronAPI?.app?.getInfo) {
      (window as any).electronAPI.app.getInfo().then((info: any) => {
        setAppInfo({ name: info.name, version: info.version });
      }).catch(() => {
        // Fallback if API fails
        setAppInfo({ name: 'NexusAI', version: '1.0.0' });
      });
    }
  }, []);

  // Update connection status based on network hook
  useEffect(() => {
    if (isOnline && canReachBackend) {
      setConnectionStatus({ status: 'online', label: 'Online' });
    } else if (isOnline && !canReachBackend) {
      setConnectionStatus({ status: 'configuring', label: 'Limited' });
    } else {
      setConnectionStatus({ status: 'offline', label: 'Offline' });
    }
  }, [isOnline, canReachBackend]);

  // Initialize navigate hook
  const navigate = useNavigate();

  // Get update badge state
  let updateAvailable = false;
  try {
    const badge = useUpdateBadge();
    updateAvailable = badge.updateAvailable;
  } catch (e) {
    // Provider not available, badge won't show
  }

  // Derive status from subscription hook
  const isPaidUser = isPaid;
  const isFreeUser = isTrial || !subscription;

  const handleUpgrade = () => {
    console.log('[ChatSidebar] Upgrade button clicked, status:', subscription?.status);
    navigate('/auth/plans');
  };

  const handleRenameStart = (id: string, currentTitle: string) => {
    setRenameId(id);
    setRenameValue(currentTitle);
  };

  const handleRenameSave = async () => {
    // Validate that we have a rename in progress and a non-empty value
    if (!renameId || !renameValue.trim()) {
      // If empty, just cancel without saving
      setRenameId(null);
      setRenameValue("");
      if (!renameValue.trim()) {
        toast({
          title: "Empty Title",
          description: "Conversation title cannot be empty",
          variant: "destructive"
        });
      }
      return;
    }

    try {
      console.log('[ChatSidebar] Saving rename for:', renameId, 'New title:', renameValue.trim());

      // Call the Electron API to update the conversation title in the database
      // Using the correct API structure from preload.ts: electronAPI.conversation.update()
      const result = await (window as any).electronAPI?.conversation?.update?.(renameId, renameValue.trim());

      console.log('[ChatSidebar] Rename result:', result);

      if (result?.success) {
        // Update local state directly - no need to call onRename which has prompt()
        // The parent component should handle state updates via their own mechanism
        await onRename(renameId);

        toast({
          title: "Success",
          description: `Conversation renamed to "${renameValue.trim()}"`,
        });
        setRenameId(null);
        setRenameValue("");
      } else {
        toast({
          title: "Error",
          description: result?.error || "Failed to rename conversation",
          variant: "destructive"
        });
        setRenameId(null);
        setRenameValue("");
      }
    } catch (error) {
      console.error('Error renaming conversation:', error);
      toast({
        title: "Error",
        description: "An error occurred while renaming",
        variant: "destructive"
      });
      setRenameId(null);
      setRenameValue("");
    }
  };

  const handleRenameCancel = () => {
    setRenameId(null);
    setRenameValue("");
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleRenameSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleRenameCancel();
    }
  };

  // Handle chat selection - cancel rename if in progress
  const handleSelectChat = (id: string) => {
    if (renameId) {
      handleRenameCancel();
    }
    onSelect(id);
  };

  return (
    <Sidebar className="border-r" collapsible="icon">
      <SidebarContent>
        <div className="p-0 space-y-0">
          {/* 1. TOP LOGO SECTION - No top margin, replaces based on state */}
          {/* <div className="flex items-center pt-0">
            {sidebarOpen ? (
              <img
                src="./Logos/Beta.png"
                alt="NexusAI Large"
                className="h-18 w-auto object-contain"
              />
            ) : (
              <div className="">
                <img
                  src="./Logos/Nexus-Square.png"
                  alt="NexusAI Small"
                  className="h-12 w-12 object-contain"
                />
              </div>
            )}
          </div> */}

          {/* Status Indicator - Shows only when sidebar is open and NOT on Mac */}
          {sidebarOpen && !isMac && (
            <div className={cn(
              "flex ml-4 py-2 gap-2",
              isMac && "mt-10" // Add spacing for macOS traffic lights
            )}>
              <div className="flex items-center gap-2">
                <img
                  src="./Logos/Nexus-Square.png"
                  alt="Nexus Logo"
                  className="w-6 h-6 rounded-md"
                />
                <span className="text-sm font-semibold text-white">
                  {appInfo.name}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center">
                  {/* Outer ring animation for online status */}
                  {connectionStatus.status === 'online' && (
                    <div className="absolute w-4 h-4 rounded-full border-2 border-green-500 animate-pulse" style={{ opacity: 0.3 }} />
                  )}

                  {/* Main indicator dot */}
                  <div className={`w-2 h-2 rounded-full ${statusColors[connectionStatus.status]} transition-all duration-300 shadow-lg`}
                    style={{
                      boxShadow: connectionStatus.status === 'online' ? '0 0 8px rgba(34, 197, 94, 0.6)' :
                        connectionStatus.status === 'offline' ? '0 0 8px rgba(239, 68, 68, 0.6)' :
                          '0 0 8px rgba(234, 179, 8, 0.6)'
                    }}
                  />
                </div>
                <span className={`text-xs font-medium transition-colors duration-300 ${connectionStatus.status === 'online' ? 'text-green-400' :
                  connectionStatus.status === 'offline' ? 'text-red-400' :
                    'text-yellow-400'
                  }`}>
                  {connectionStatus.label}
                </span>

                {/* Info Icon with Tooltip */}
                <div className="relative">
                  <button
                    onMouseEnter={() => setShowTooltip(true)}
                    onMouseLeave={() => setShowTooltip(false)}
                    className="ml-1 p-0.5 rounded hover:bg-gray-700 transition-colors duration-150 cursor-help"
                    title="Offline Mode Information"
                    style={{ WebkitAppRegion: 'no-drag' } as any}
                  >
                    <Info className="w-3.5 h-3.5 text-gray-400 hover:text-gray-200" />
                  </button>

                  {/* Tooltip */}
                  {showTooltip && (
                    <div className="fixed top-10 left-44 -translate-x-1/2 w-64 bg-gray-800 border border-gray-700 rounded-lg shadow-xl p-3 z-[9999] text-xs">
                      <div className="font-semibold text-white mb-2">Offline Mode Limitations:</div>
                      <ul className="space-y-1 text-gray-300">
                        <li className="flex items-start gap-1.5">
                          <span className="text-red-400 mt-0.5">•</span>
                          <span>Cloud API models unavailable (GPT, Claude, Gemini)</span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="text-red-400 mt-0.5">•</span>
                          <span>Compare mode disabled</span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="text-red-400 mt-0.5">•</span>
                          <span>Subscription and payment features disabled</span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="text-green-400 mt-0.5">•</span>
                          <span>Local Model Engine models work normally</span>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. PANEL ROW SECTION - Spacing between logo and menu */}
          <div
            className={cn(
              "flex items-center px-4 h-16",
              sidebarOpen ? "justify-between" : "justify-center",
              !sidebarOpen && isMac && "pt-12 mt-2 mb-4",
              sidebarOpen && isMac && "pt-10 mt-2 mb-2"
            )}
          >
            {sidebarOpen ? (
              <>
                <img
                  src="./Logos/Nexus-Logo-Horizontal.png"
                  alt="Nexus Logo"
                  className="h-8 w-auto object-contain brightness-110"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleSidebar}
                  className={cn(
                    "h-8 w-8 flex items-center justify-center hover:text-white dark:hover:text-white dark:hover:bg-muted relative z-[60]",
                    isMac && "ml-auto"
                  )}
                  title="Close sidebar"
                  style={{ WebkitAppRegion: 'no-drag' } as any}
                >
                  <PanelLeft className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <div
                className="relative group h-10 w-10 flex items-center justify-center cursor-ew-resize rounded-md transition-colors z-[60]"
                style={{ WebkitAppRegion: 'no-drag' } as any}
              >
                <img
                  src="./Logos/Nexus-Square.png"
                  alt="Toggle View"
                  className="h-8 w-8 object-contain transition-all duration-200 group-hover:opacity-0 group-hover:scale-75"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleSidebar}
                  className="absolute inset-0 h-full w-full opacity-0 group-hover:opacity-100 flex items-center justify-center hover:text-white dark:hover:text-white dark:hover:bg-muted transition-opacity duration-200"
                  title="Open sidebar"
                >
                  <PanelLeft className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Separation line or spacing could go here if needed, but keeping it clean */}

          {sidebarOpen && (
            <div className="px-4 pb-4 space-y-3">
              <Button onClick={() => onNew()} className="w-full justify-start btn-brand" size="sm">
                <Plus className="mr-2 h-4 w-4" /> New Chat
              </Button>
              <div className="relative">
                <Input
                  placeholder="Search chats..."
                  value={chatSearch}
                  onChange={(e) => onChatSearch(e.target.value)}
                  className="pl-8 text-sm"
                />
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          )}

          {!sidebarOpen && (
            <div className="px-2 pb-4 space-y-2">
              <Button onClick={onNew} variant="ghost" size="icon" className="w-full" title="New Chat">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {sidebarOpen && (
          <SidebarGroup>
            <SidebarGroupLabel>Chat History</SidebarGroupLabel>
            <SidebarGroupContent className="custom-scrollbar">
              <SidebarMenu>
                {threads.map((t) => (
                  <SidebarMenuItem key={t.id} className="group">
                    <div className="flex items-center w-full">
                      {renameId === t.id ? (
                        // Edit mode
                        <div className="flex-1 px-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={handleRenameKeyDown}
                            onBlur={() => {
                              // Small delay to ensure blur happens before state changes
                              setTimeout(() => {
                                if (renameValue.trim()) {
                                  handleRenameSave();
                                } else {
                                  handleRenameCancel();
                                }
                              }, 50);
                            }}
                            className="w-full px-2 py-1 bg-background border border-primary rounded text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                            placeholder="Enter new name..."
                            autoFocus
                          />
                        </div>
                      ) : (
                        // View mode
                        <>
                          <SidebarMenuButton
                            onClick={() => handleSelectChat(t.id)}
                            isActive={activeId === t.id}
                            className="flex-1 justify-start text-left"
                          >
                            <MessageSquare className="mr-2 h-4 w-4 flex-shrink-0" />
                            <span className="truncate">{t.title}</span>
                          </SidebarMenuButton>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="w-40 bg-popover border border-border"
                            >
                              <DropdownMenuItem
                                onClick={() => handleRenameStart(t.id, t.title)}
                                className="flex gap-2"
                              >
                                <Edit2 className="h-4 w-4" /> Rename
                              </DropdownMenuItem>
                              {/* <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => onDuplicate(t.id)}
                                className="flex gap-2"
                              >
                                <Copy className="h-4 w-4" /> Duplicate
                              </DropdownMenuItem> */}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => onDelete(t.id)}
                                className="flex gap-2 text-destructive focus:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </>
                      )}
                    </div>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <div className="mt-auto p-4 border-t space-y-1 text-sm">
          {/* Dashboard Button (replaces Settings for admin) */}
          {onBack && (
            <Button
              variant="ghost"
              size={sidebarOpen ? "sm" : "icon"}
              className={cn(
                sidebarOpen ? "w-full justify-start" : "w-full justify-center",
              )}
              onClick={onBack}
              title={sidebarOpen ? undefined : "Dashboard"}
            >
              <LayoutDashboard className={cn("h-4 w-4", sidebarOpen && "mr-2")} />
              {sidebarOpen && "Dashboard"}
            </Button>
          )}

          <Button
            variant="ghost"
            size={sidebarOpen ? "sm" : "icon"}
            className={cn(
              sidebarOpen ? "w-full justify-start" : "w-full justify-center",
              !hasFileUploadAccess && "opacity-80"
            )}
            onClick={() => {
              onOpenFiles();
            }}
            title={sidebarOpen ? undefined : (hasFileUploadAccess ? "File Manager" : "Upgrade to unlock File Manager")}
          >
            {hasFileUploadAccess ? (
              <Folder className={cn("h-4 w-4", sidebarOpen && "mr-2")} />
            ) : (
              <Lock className={cn("h-3.5 w-3.5 text-amber-500", sidebarOpen && "mr-2")} />
            )}
            {sidebarOpen && "File Manager"}
          </Button>

          <Button
            variant="ghost"
            size={sidebarOpen ? "sm" : "icon"}
            className={cn(
              sidebarOpen ? "w-full justify-start" : "w-full justify-center",
              !hasPromptManagerAccess && "opacity-80"
            )}
            onClick={() => {
              onOpenPrompts();
            }}
            title={sidebarOpen ? undefined : (hasPromptManagerAccess ? "Prompts" : "Upgrade to unlock Prompts")}
          >
            {hasPromptManagerAccess ? (
              <MessageSquare className={cn("h-4 w-4", sidebarOpen && "mr-2")} />
            ) : (
              <Lock className={cn("h-3.5 w-3.5 text-amber-500", sidebarOpen && "mr-2")} />
            )}
            {sidebarOpen && "Prompts"}
          </Button>

          {/* Show Settings only if not admin (no onBack) */}
          {!onBack && (
            <Button
              variant="ghost"
              size={sidebarOpen ? "sm" : "icon"}
              className={cn(
                sidebarOpen ? "w-full justify-start relative" : "w-full justify-center relative",
              )}
              onClick={onOpenSettings}
              title={sidebarOpen ? undefined : "Settings"}
            >
              <Settings className={cn("h-4 w-4", sidebarOpen && "mr-2")} />
              {sidebarOpen && "Settings"}
              {/* Update Badge */}
              {updateAvailable && (
                <span className="absolute top-1 right-1 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                </span>
              )}
            </Button>
          )}

          {/* User Profile Section */}
          <div className={cn(
            "pt-2 border-t mt-2 flex items-center gap-2",
            !sidebarOpen && "flex-col gap-1"
          )}>
            {sidebarOpen ? (
              <>
                <Avatar className="h-7 w-7">
                  <AvatarFallback>
                    {user?.name?.[0]?.toUpperCase() ||
                      user?.email?.[0]?.toUpperCase() ||
                      "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">
                    {user?.name || "User"}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground"
                  onClick={onSignOut}
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Avatar className="h-7 w-7">
                  <AvatarFallback>
                    {user?.name?.[0]?.toUpperCase() ||
                      user?.email?.[0]?.toUpperCase() ||
                      "U"}
                  </AvatarFallback>
                </Avatar>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground"
                  onClick={onSignOut}
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>

          {/* Upgrade sections removed for Nexus Unlimited */}
        </div>
      </SidebarContent>

      {/* Plan Details Dialog */}
      {subscription && (
        <PlanDetailsDialog
          open={showPlanDetails}
          onOpenChange={setShowPlanDetails}
          subscription={subscription}
          onRevokeSuccess={refetch}
        />
      )}
    </Sidebar>
  );
};
