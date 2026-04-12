/**
 * ============================================================================
 * APP INITIALIZATION - Rehydrate Stores from Local DB
 * ============================================================================
 * 
 * This file handles the initial loading of data from local SQLite DB into
 * Zustand stores when the app starts.
 * 
 * Call initializeApp() in your main App.tsx/main.tsx on mount.
 * ============================================================================
 */

import { useConversationStore } from '@/stores/useConversationStore';
import { useMessageStore } from '@/stores/useMessageStore';
import { useEntitlementStore } from '@/stores/useEntitlementStore';
import { isElectron } from '@/lib/api';

export interface InitializationResult {
  success: boolean;
  mode: 'electron' | 'web';
  errors: string[];
  data: {
    conversationsLoaded: number;
    lastActiveConversation: string | null;
  };
}

/**
 * Check session status on app launch
 */
export async function checkSessionOnLaunch(): Promise<{
  hasValidSession: boolean;
  sessionData: any;
  shouldRedirectToChat: boolean;
}> {
  console.log('🔐 Checking session on app launch...');
  
  try {
    if (isElectron() && (window as any).electronAPI?.session?.get) {
      const sessionResult = await (window as any).electronAPI.session.get();
      
      if (sessionResult.success && sessionResult.data) {
        console.log('✅ Valid session found for:', sessionResult.data.user?.email);
        return {
          hasValidSession: true,
          sessionData: sessionResult.data,
          shouldRedirectToChat: true
        };
      } else if (sessionResult.expired) {
        console.log('⚠️ Session expired, clearing...');
        await (window as any).electronAPI.session.clear();
        return {
          hasValidSession: false,
          sessionData: null,
          shouldRedirectToChat: false
        };
      } else {
        console.log('ℹ️ No session found');
        return {
          hasValidSession: false,
          sessionData: null,
          shouldRedirectToChat: false
        };
      }
    }
  } catch (error) {
    console.error('❌ Session check failed:', error);
  }
  
  return {
    hasValidSession: false,
    sessionData: null,
    shouldRedirectToChat: false
  };
}

/**
 * Initialize the app by loading all necessary data from local DB
 */
export async function initializeApp(): Promise<InitializationResult & {
  sessionCheck: {
    hasValidSession: boolean;
    sessionData: any;
    shouldRedirectToChat: boolean;
  };
}> {
  console.log('🚀 Initializing app...');
  
  const mode = isElectron() ? 'electron' : 'web';
  const errors: string[] = [];
  let conversationsLoaded = 0;
  let lastActiveConversation: string | null = null;

  // Step 0: Check session first
  const sessionCheck = await checkSessionOnLaunch();

  try {
    // Step 0.5: Load Entitlements if session exists
    if (sessionCheck.hasValidSession && sessionCheck.sessionData?.user?.id) {
      console.log('🛡️ Loading entitlements...');
      const userId = sessionCheck.sessionData.user.id;
      const token = sessionCheck.sessionData.accessToken;
      
      const entitlementStore = useEntitlementStore.getState();
      await entitlementStore.loadEntitlements(userId);
      
      // Auto-refresh in background if online and TTL expired
      const isOnline = isElectron() ? await (window as any).electronAPI.network.isOnline() : navigator.onLine;
      if (isOnline && token) {
        // We sync in background without blocking app startup
        entitlementStore.refreshEntitlements(userId, token).catch(err => 
          console.warn('⚠️ Background entitlement sync failed:', err)
        );
      }
    }

    // Step 1: Load conversations
    console.log('📂 Loading conversations...');
    await useConversationStore.getState().load();
    const conversations = useConversationStore.getState().conversations;
    conversationsLoaded = conversations.length;
    console.log(`✅ Loaded ${conversationsLoaded} conversations`);

    // Step 2: Restore last active conversation (but don't load its messages yet)
    try {
      const savedActiveId = localStorage.getItem('lastActiveConversationId');
      if (savedActiveId && conversations.some(c => c.id === savedActiveId)) {
        lastActiveConversation = savedActiveId;
        // Don't set it active yet - let user click to activate
        console.log('💾 Found last active conversation:', savedActiveId);
      }
    } catch (e) {
      console.warn('Failed to restore last active conversation:', e);
    }

    // Step 3: Check if Electron and verify DB connection
    if (isElectron()) {
      try {
        const dbInfo = await (window as any).electronAPI!.database.getInfo();
        console.log('🗄️ Database connected:', dbInfo);
      } catch (e) {
        errors.push('Failed to connect to local database');
        console.error('Database connection error:', e);
      }
    }

    console.log('✅ App initialized successfully');
    
    return {
      success: true,
      mode,
      errors,
      sessionCheck,
      data: {
        conversationsLoaded,
        lastActiveConversation,
      },
    };
  } catch (error) {
    console.error('❌ App initialization failed:', error);
    errors.push(String(error));
    
    return {
      success: false,
      mode,
      errors,
      sessionCheck,
      data: {
        conversationsLoaded: 0,
        lastActiveConversation: null,
      },
    };
  }
}

/**
 * Reset all stores and clear local data
 */
export function resetApp() {
  console.log('🔄 Resetting app...');
  
  useConversationStore.getState().reset();
  useMessageStore.getState().reset();
  
  try {
    localStorage.removeItem('lastActiveConversationId');
  } catch (e) {
    console.error('Failed to clear localStorage:', e);
  }
  
  console.log('✅ App reset complete');
}

/**
 * Refresh all data from DB
 */
export async function refreshApp() {
  console.log('🔄 Refreshing app data...');
  
  await useConversationStore.getState().load();
  
  const activeConversationId = useConversationStore.getState().activeConversationId;
  if (activeConversationId) {
    await useMessageStore.getState().loadMessages(activeConversationId);
  }
  
  console.log('✅ App data refreshed');
}

/**
 * Get app environment info
 */
export function getAppInfo() {
  return {
    mode: isElectron() ? 'electron' : 'web',
    platform: isElectron() ? (window as any).electronAPI!.platform : 'web',
    storage: isElectron() ? 'local-sqlite' : 'remote-mongodb',
    conversations: useConversationStore.getState().conversations.length,
    activeConversation: useConversationStore.getState().activeConversationId,
  };
}

// Expose to window for debugging
if (typeof window !== 'undefined') {
  (window as any).__appInfo = getAppInfo;
  (window as any).__initializeApp = initializeApp;
  (window as any).__resetApp = resetApp;
  (window as any).__refreshApp = refreshApp;
}
