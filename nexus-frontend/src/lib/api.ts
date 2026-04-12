/**
 * ============================================================================
 * UNIFIED API LAYER - Electron IPC Bridge
 * ============================================================================
 * 
 * This is the SINGLE source of truth for all backend/database operations.
 * 
 * - In Electron: Routes calls to IPC → main process → SQLite
 * - In Web: Routes calls to REST API → backend server → MongoDB
 * 
 * All frontend code should use THIS layer, never direct IPC or HTTP calls!
 * ============================================================================
 */

const API_BASE: string = (import.meta as any).env?.VITE_API_URL as string || '';

// Detect if running in Electron
export const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

// Get current user ID from localStorage or session
const getCurrentUserId = (): string => {
  // Try localStorage first (fastest)
  const authProfile = localStorage.getItem('authProfile');
  if (authProfile) {
    try {
      const profile = JSON.parse(authProfile);
      const id = profile?.user?.id || profile?.user?._id || profile?.id || profile?._id;
      if (id) {
        console.log('[API] 🆔 User ID from localStorage:', id);
        return id;
      }
    } catch (e) {
      console.error('[API] ❌ Failed to parse authProfile:', e);
    }
  }
  
  // ❌ CRITICAL: No user ID found - but don't throw, return empty to prevent crash
  console.warn('[API] ⚠️ No user ID found - conversations may not load correctly');
  
  // Return empty string instead of throwing - let the backend handle missing userId
  return '';
};

// Legacy HTTP fetch function (for web mode)
async function apiFetch(endpoint: string, opts: RequestInit = {}) {
  const token = localStorage.getItem("authToken") || localStorage.getItem("token");
  const finalOpts: RequestInit = { ...opts };

  if (
    finalOpts.body &&
    !(finalOpts.body instanceof FormData) &&
    typeof finalOpts.body !== "string"
  ) {
    finalOpts.body = JSON.stringify(finalOpts.body as any);
  }

  const headers: Record<string, string> = {
    ...((finalOpts.headers as Record<string, string>) || {}),
  };

  if (!(finalOpts.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  if (token) headers["Authorization"] = `Bearer ${token}`;
  finalOpts.headers = headers;

  let url: string;
  if (endpoint.startsWith("http://") || endpoint.startsWith("https://")) {
    url = endpoint;
  } else {
    const cleanEndpoint = endpoint.replace(/^\/+/, "");
    const baseUrl = API_BASE || 'http://localhost:dd3000';
    url = `${baseUrl.replace(/\/$/, "")}/api/${cleanEndpoint}`;
  }

  const res = await fetch(url, {
    credentials: "include",
    ...finalOpts,
  });

  if (res.status === 401) {
    try {
      localStorage.removeItem("authToken");
      localStorage.removeItem("token");
    } catch (_) {}
    try {
      window.location.href = "/auth/login";
    } catch (_) {}
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    let body: any = null;
    try {
      body = await res.json();
    } catch (e) {}
    const errMsg = (body && (body.error || body.message)) || res.statusText || "Request failed";
    const err = new Error(errMsg);
    try {
      (err as any).body = body;
    } catch (_) {}
    throw err;
  }

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Admin API Fetch (for administrative operations)
 */
export async function adminApiFetch(endpoint: string, opts: RequestInit = {}) {
  // Currently, we use the same base logic as apiFetch but we can add
  // admin-specific headers or logic here if needed in the future.
  const cleanEndpoint = endpoint.replace(/^\/?api\//, '');
  return apiFetch(cleanEndpoint, opts);
}

/**
 * ============================================================================
 * API ABSTRACTION LAYER
 * ============================================================================
 */

export const api = {
  // ========================================
  // CONVERSATIONS
  // ========================================
  conversation: {
    getAll: async (limit = 50) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        const result = await (window as any).electronAPI!.conversation.list(userId, limit);
        if (!result.success) throw new Error(result.error || 'Failed to list conversations');
        return result.data;
      } else {
        return apiFetch('/conversations', { method: 'GET' });
      }
    },

    create: async (title?: string) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        console.log('[API] conversation.create called:', { title, userId, timestamp: new Date().toISOString() });
        try {
          const result = await (window as any).electronAPI!.conversation.create(userId, title);
          console.log('[API] conversation.create result:', { success: result.success, error: result.error, dataKeys: Object.keys(result.data || {}) });
          if (!result.success) throw new Error(result.error || 'Failed to create conversation');
          return result.data;
        } catch (error) {
          console.error('[API] conversation.create error:', error);
          throw error;
        }
      } else {
        return apiFetch('/conversations', {
          method: 'POST',
          body: JSON.stringify({ title })
        });
      }
    },

    get: async (conversationId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.conversation.get(conversationId);
        if (!result.success) throw new Error(result.error || 'Failed to get conversation');
        return result.data;
      } else {
        return apiFetch(`/conversations/${conversationId}`, { method: 'GET' });
      }
    },

    update: async (conversationId: string, updates: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.conversation.update(conversationId, updates.title);
        if (!result.success) throw new Error(result.error || 'Failed to update conversation');
        return result.data;
      } else {
        return apiFetch(`/conversations/${conversationId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates)
        });
      }
    },

    delete: async (conversationId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.conversation.delete(conversationId);
        if (!result.success) throw new Error(result.error || 'Failed to delete conversation');
        return { success: true };
      } else {
        return apiFetch(`/conversations/${conversationId}`, { method: 'DELETE' });
      }
    },

    search: async (query: string) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        const result = await (window as any).electronAPI!.conversation.search(userId, query);
        if (!result.success) throw new Error(result.error || 'Failed to search conversations');
        return result.data;
      } else {
        return apiFetch(`/conversations/search?q=${encodeURIComponent(query)}`, { method: 'GET' });
      }
    },
  },

  // ========================================
  // MESSAGES
  // ========================================
  message: {
    getAll: async (conversationId: string, limit = 100) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.message.list(conversationId, limit);
        if (!result.success) throw new Error(result.error || 'Failed to get messages');
        return result.data;
      } else {
        return apiFetch(`/conversations/${conversationId}/messages?limit=${limit}`, { method: 'GET' });
      }
    },

    create: async (messageData: any) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        const data = {
          ...messageData,
          user_id: userId,
        };
        const result = await (window as any).electronAPI!.message.create(data);
        if (!result.success) throw new Error(result.error || 'Failed to create message');
        return result.data;
      } else {
        return apiFetch(`/conversations/${messageData.conversation_id}/messages`, {
          method: 'POST',
          body: JSON.stringify(messageData)
        });
      }
    },

    update: async (messageId: string, updates: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.message.update(messageId, updates);
        if (!result.success) throw new Error(result.error || 'Failed to update message');
        return result.data;
      } else {
        return apiFetch(`/messages/${messageId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates)
        });
      }
    },

    updateText: async (messageId: string, text: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.message.updateText(messageId, text);
        if (!result.success) throw new Error(result.error || 'Failed to update message text');
        return result.data;
      } else {
        return apiFetch(`/messages/${messageId}`, {
          method: 'PATCH',
          body: JSON.stringify({ text })
        });
      }
    },

    updateStatus: async (messageId: string, status: string, error?: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.message.updateStatus(messageId, status, error);
        if (!result.success) throw new Error(result.error || 'Failed to update message status');
        return result.data;
      } else {
        return apiFetch(`/messages/${messageId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status, error })
        });
      }
    },

    delete: async (messageId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.message.delete(messageId);
        if (!result.success) throw new Error(result.error || 'Failed to delete message');
        return { success: true };
      } else {
        return apiFetch(`/messages/${messageId}`, { method: 'DELETE' });
      }
    },
  },

  // ========================================
  // SAVED PROMPTS
  // ========================================
  savedPrompt: {
    getAll: async (limit = 100) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        const result = await (window as any).electronAPI!.savedPrompt.list(userId, limit);
        if (!result.success) throw new Error(result.error || 'Failed to list saved prompts');
        return result.data;
      } else {
        return apiFetch('/saved-prompts', { method: 'GET' });
      }
    },

    create: async (promptData: any) => {
      if (isElectron()) {
        const userId = getCurrentUserId();
        const data = { ...promptData, user_id: userId };
        const result = await (window as any).electronAPI!.savedPrompt.create(data);
        if (!result.success) throw new Error(result.error || 'Failed to create saved prompt');
        return result.data;
      } else {
        return apiFetch('/saved-prompts', {
          method: 'POST',
          body: JSON.stringify(promptData)
        });
      }
    },

    update: async (promptId: string, updates: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.savedPrompt.update(promptId, updates);
        if (!result.success) throw new Error(result.error || 'Failed to update saved prompt');
        return result.data;
      } else {
        return apiFetch(`/saved-prompts/${promptId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates)
        });
      }
    },

    delete: async (promptId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.savedPrompt.delete(promptId);
        if (!result.success) throw new Error(result.error || 'Failed to delete saved prompt');
        return { success: true };
      } else {
        return apiFetch(`/saved-prompts/${promptId}`, { method: 'DELETE' });
      }
    },

    findByShorthand: async (userId: string, shorthand: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.savedPrompt.findByShorthand(userId, shorthand);
        if (!result.success) return null;
        return result.data;
      } else {
        return apiFetch(`/saved-prompts/shorthand/${shorthand}`, { method: 'GET' });
      }
    },

    searchByShorthand: async (userId: string, prefix: string, limit = 10) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.savedPrompt.searchByShorthand(userId, prefix, limit);
        if (!result.success) throw new Error(result.error || 'Failed to search prompts by shorthand');
        return result.data;
      } else {
        return apiFetch(`/saved-prompts/shorthand/search?prefix=${prefix}&limit=${limit}`, { method: 'GET' });
      }
    },
  },

  // ========================================
  // MODELS
  // ========================================
  models: {
    getAvailable: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.listAvailable();
        if (!result.success) throw new Error(result.error || 'Failed to list available models');
        return result.data;
      } else {
        return apiFetch('/models/available', { method: 'GET' });
      }
    },

    getCategorized: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.listCategorized();
        if (!result.success) throw new Error(result.error || 'Failed to list categorized models');
        return result.data;
      } else {
        return apiFetch('/models/categorized', { method: 'GET' });
      }
    },

    sync: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.syncModels();
        if (!result.success) throw new Error(result.error || 'Failed to sync models');
        return result.data;
      } else {
        return apiFetch('/models/sync', { method: 'POST' });
      }
    },

    // ========== CATEGORIZED MODELS (4 Categories) ==========
    
    /**
     * 1. Get pulled models (downloaded, available offline)
     */
    getPulledModels: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.getPulledModels();
        // Always succeed even offline
        return result.success ? result.data : [];
      } else {
        return apiFetch('/models/pulled', { method: 'GET' });
      }
    },

    /**
     * 2. Get available models (org purchased, not downloaded)
     */
    getAvailableModels: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.getAvailableModels();
        // Return offline flag if offline
        if (!result.success && result.offline) {
          return { offline: true, models: [], error: result.error };
        }
        if (!result.success) throw new Error(result.error || 'Failed to get available models');
        return result.data;
      } else {
        return apiFetch('/models/available-for-org', { method: 'GET' });
      }
    },

    /**
     * 3. Get API models (third-party via API keys)
     */
    getApiModels: async () => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.getApiModels();
        // Return offline flag if offline
        if (!result.success && result.offline) {
          return { offline: true, models: [], error: result.error };
        }
        if (!result.success) throw new Error(result.error || 'Failed to get API models');
        return result.data;
      } else {
        return apiFetch('/external-apis/models', { method: 'GET' });
      }
    },

    /**
     * 4. Get global models (catalog for purchase requests)
     */
    getGlobalModels: async (page = 1, limit = 50) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.getGlobalModels(page, limit);
        // Return offline flag if offline
        if (!result.success && result.offline) {
          return { offline: true, models: [], error: result.error };
        }
        if (!result.success) throw new Error(result.error || 'Failed to get global models');
        return result.data;
      } else {
        return apiFetch(`/models/catalog?page=${page}&limit=${limit}`, { method: 'GET' });
      }
    },

    /**
     * Add downloaded model to local storage
     */
    addPulledModel: async (modelData: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.addPulledModel(modelData);
        if (!result.success) throw new Error(result.error || 'Failed to add pulled model');
        return result.data;
      } else {
        return apiFetch('/models/pulled', {
          method: 'POST',
          body: JSON.stringify(modelData)
        });
      }
    },

    /**
     * Remove downloaded model from local storage
     */
    removePulledModel: async (modelName: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.models.removePulledModel(modelName);
        if (!result.success) throw new Error(result.error || 'Failed to remove pulled model');
        return { success: true };
      } else {
        return apiFetch(`/models/pulled/${modelName}`, { method: 'DELETE' });
      }
    },

    /**
     * Admin operations for SuperAdmin panel
     */
    adminGetAll: async () => {
      if (isElectron()) {
        return await (window as any).electronAPI!.models.adminGetAll();
      } else {
        return apiFetch('/admin/models', { method: 'GET' });
      }
    },

    adminUpdate: async (id: string, updates: any) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.models.adminUpdate(id, updates);
      } else {
        return apiFetch(`/admin/models/${id}`, { 
          method: 'PUT',
          body: JSON.stringify(updates)
        });
      }
    },

    adminCreate: async (modelData: any) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.models.adminCreate(modelData);
      } else {
        return apiFetch('/admin/models', { 
          method: 'POST',
          body: JSON.stringify(modelData)
        });
      }
    },

    adminDelete: async (id: string) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.models.adminDelete(id);
      } else {
        return apiFetch(`/admin/models/${id}`, { method: 'DELETE' });
      }
    },
  },

  // ========================================
  // OLLAMA
  // ========================================
  ollama: {
    checkAvailability: async () => {
      if (isElectron()) {
        return await (window as any).electronAPI!.ollama.checkAvailability();
      } else {
        return apiFetch('/ollama/status', { method: 'GET' });
      }
    },

    listModels: async () => {
      if (isElectron()) {
        return await (window as any).electronAPI!.ollama.listModels();
      } else {
        return apiFetch('/ollama/models', { method: 'GET' });
      }
    },

    pullModel: async (modelName: string) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.ollama.pullModel(modelName);
      } else {
        return apiFetch('/ollama/pull', {
          method: 'POST',
          body: JSON.stringify({ model: modelName })
        });
      }
    },

    deleteModel: async (modelName: string) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.ollama.deleteModel(modelName);
      } else {
        return apiFetch('/ollama/delete', {
          method: 'DELETE',
          body: JSON.stringify({ model: modelName })
        });
      }
    },
  },

  // ========================================
  // AUTH (Web only - Electron uses local DB)
  // ========================================
  auth: {
    login: async (credentials: { email: string; password: string }) => {
      if (isElectron()) {
        return await (window as any).electronAPI!.auth.login(credentials);
      } else {
        return apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify(credentials)
        });
      }
    },

    logout: async () => {
      if (isElectron()) {
        return await (window as any).electronAPI!.auth.logout();
      } else {
        return apiFetch('/auth/logout', { method: 'POST' });
      }
    },

    getCurrentUser: async () => {
      if (isElectron()) {
        return await (window as any).electronAPI!.auth.getCurrentUser();
      } else {
        return apiFetch('/auth/me', { method: 'GET' });
      }
    },

    updateBetaConsent: async (consent: boolean) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.auth.updateBetaConsent(consent);
        if (!result.success) throw new Error(result.error || 'Failed to update beta consent');
        return result;
      } else {
        return apiFetch('/auth/beta-consent', {
          method: 'POST',
          body: JSON.stringify({ consent })
        });
      }
    },
  },

  // ========================================
  // EXTERNAL API KEYS (User & Admin)
  // ========================================
  externalApi: {
    /**
     * Get all external API keys for current user
     */
    list: async (userId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.list(userId);
        if (!result.success) throw new Error(result.error || 'Failed to list external APIs');
        return result.data;
      } else {
        return apiFetch('/external-apis', { method: 'GET' });
      }
    },

    /**
     * Validate external API key
     */
    validate: async (apiData: { provider: string; api_key: string; name?: string }) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.validate(apiData);
        return result; // Return full result including success flag
      } else {
        return apiFetch('/external-apis/validate', {
          method: 'POST',
          body: JSON.stringify(apiData)
        });
      }
    },

    /**
     * Save validated external API key
     */
    save: async (apiData: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.save(apiData);
        if (!result.success) throw new Error(result.error || 'Failed to save API key');
        return result.data;
      } else {
        return apiFetch('/external-apis/save', {
          method: 'POST',
          body: JSON.stringify(apiData)
        });
      }
    },

    /**
     * Update external API key
     */
    update: async (apiId: string, updates: any) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.update(apiId, updates);
        if (!result.success) throw new Error(result.error || 'Failed to update API key');
        return result.data;
      } else {
        return apiFetch(`/external-apis/${apiId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates)
        });
      }
    },

    /**
     * Delete external API key
     */
    delete: async (apiId: string) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.delete(apiId);
        if (!result.success) throw new Error(result.error || 'Failed to delete API key');
        return { success: true };
      } else {
        return apiFetch(`/external-apis/${apiId}`, { method: 'DELETE' });
      }
    },

    /**
     * Toggle external API key status
     */
    toggle: async (apiId: string, isActive: boolean) => {
      if (isElectron()) {
        const result = await (window as any).electronAPI!.externalApi.toggle(apiId, isActive);
        if (!result.success) throw new Error(result.error || 'Failed to toggle API status');
        return { success: true };
      } else {
        return apiFetch(`/external-apis/${apiId}/toggle`, {
          method: 'PATCH',
          body: JSON.stringify({ is_active: isActive })
        });
      }
    },
  },
};

// Legacy default export for backward compatibility
export default apiFetch;

// Log environment on startup
if (typeof window !== 'undefined') {
  console.log('🔧 API Mode:', isElectron() ? 'Electron IPC' : 'Web REST');
}
