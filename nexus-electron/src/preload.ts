/**
 * ========================================
 * NEXUS - ELECTRON PRELOAD SCRIPT
 * ========================================
 *
 * Secure bridge between main and renderer processes
 * Exposes controlled APIs via contextBridge
 */

import { contextBridge, ipcRenderer } from 'electron';

/**
 * Exposed API for renderer process
 * Accessible via (window as any).electronAPI in frontend
 */
const electronAPI = {
  // System information
  platform: process.platform,
  openDevTools: () => ipcRenderer.send('system:openDevTools'),
  runSetupScript: () => ipcRenderer.invoke('system:runSetupScript'),
  system: {
    get: (forceRefresh?: boolean) => ipcRenderer.invoke('system:get', forceRefresh),
    
    // Auto-update APIs (Forwarded to keep existing UI working)
    getSystemInfo: () => ipcRenderer.invoke('system:getInfo'),
    openPath: (path: string) => ipcRenderer.invoke('system:openExternal', path),
    showItemInFolder: (path: string) => ipcRenderer.invoke('system:showItemInFolder', path),
    clearCache: () => ipcRenderer.invoke('system:clearCache'),
    getAppVersion: () => ipcRenderer.invoke('system:getVersion'),
    logError: (errorData: any) => ipcRenderer.invoke('system:logError', errorData),
    
    // Auto-update action APIs
    checkForUpdates: () => ipcRenderer.invoke('update:check'),
    downloadUpdate: () => ipcRenderer.invoke('update:download'),
    installUpdate: () => ipcRenderer.invoke('update:install'),
    getUpdateStatus: () => ipcRenderer.invoke('update:getStatus'),
    setUpdatePreferences: (prefs: any) => ipcRenderer.invoke('update:setPreferences', prefs),
    
    // Update event listeners
    onUpdateChecking: (callback: () => void) => {
      ipcRenderer.on('update:checking', callback);
      return () => ipcRenderer.removeAllListeners('update:checking');
    },
    onUpdateAvailable: (callback: (info: any) => void) => {
      ipcRenderer.on('update:available', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:available');
    },
    onUpdateNotAvailable: (callback: (info: any) => void) => {
      ipcRenderer.on('update:not-available', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:not-available');
    },
    onUpdateProgress: (callback: (progress: any) => void) => {
      ipcRenderer.on('update:progress', (_event, progress) => callback(progress));
      return () => ipcRenderer.removeAllListeners('update:progress');
    },
    onUpdateDownloaded: (callback: (info: any) => void) => {
      ipcRenderer.on('update:downloaded', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:downloaded');
    },
    onUpdateError: (callback: (error: any) => void) => {
      ipcRenderer.on('update:error', (_event, error) => callback(error));
      return () => ipcRenderer.removeAllListeners('update:error');
    },
    onUpdateRateLimited: (callback: (data: any) => void) => {
      ipcRenderer.on('update:rate-limited', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('update:rate-limited');
    },
    onUpdateInstalling: (callback: (data: any) => void) => {
      ipcRenderer.on('update:installing', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('update:installing');
    },

    // Unified download operations
    pullModel: (data: { modelName: string; url?: string; provider?: 'ollama' | 'gguf' }) => 
      ipcRenderer.invoke('download:pullModel', data),
    checkCompatibility: (modelSizeGb: number) => 
      ipcRenderer.invoke('download:checkCompatibility', modelSizeGb),
    importLocalGguf: () => 
      ipcRenderer.invoke('download:importLocalGguf'),
    onDownloadProgress: (channelId: string, callback: (data: any) => void) => {
      // Both ollama and gguf pullers send progress to their specific channels
      // but we normalize it here
      const ollamaChannel = `ollama:pull:${channelId}`;
      const ggufChannel = `ollama:pull:${channelId}`; // LlamaCpp uses same prefix for consistency
      
      const listener = (_event: any, data: any) => callback(data);
      ipcRenderer.on(ollamaChannel, listener);
      return () => ipcRenderer.removeListener(ollamaChannel, listener);
    }
  },
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },

  // Window controls
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  },

  // Shell operations
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  },

  // Payment operations
  payment: {
    openCheckout: (checkoutUrl: string) => ipcRenderer.invoke('payment:openCheckout', checkoutUrl),
    onWindowClosed: (callback: () => void) => {
      ipcRenderer.on('payment:window-closed', callback);
      return () => ipcRenderer.removeAllListeners('payment:window-closed');
    },
    onSuccess: (callback: () => void) => {
      ipcRenderer.on('payment:success', callback);
      return () => ipcRenderer.removeAllListeners('payment:success');
    },
    onCancelled: (callback: () => void) => {
      ipcRenderer.on('payment:cancelled', callback);
      return () => ipcRenderer.removeAllListeners('payment:cancelled');
    },
  },

  // Browser Window operations
  browser: {
    openWindow: (url: string, options?: any) => ipcRenderer.invoke('browser:openWindow', url, options),
    onWindowClosed: (callback: (windowId: string) => void) => {
      ipcRenderer.on('browser:window-closed', (_event, windowId) => callback(windowId));
      return () => ipcRenderer.removeAllListeners('browser:window-closed');
    },
    offBrowserWindowClosed: () => {
      ipcRenderer.removeAllListeners('browser:window-closed');
    },
  },

  // App information
  app: {
    getInfo: () => ipcRenderer.invoke('app:getInfo'),
    version: '1.0.0',
  },

  // Backend Cloud API
  backend: {
    register: (data: any) => ipcRenderer.invoke('backend:register', data),
    login: (credentials: any) => ipcRenderer.invoke('backend:login', credentials),
    resetPassword: (data: any) => ipcRenderer.invoke('backend:resetPassword', data),
    refreshToken: (refreshToken: string) => ipcRenderer.invoke('backend:refresh-token', refreshToken),
    verifyToken: (token: string) => ipcRenderer.invoke('backend:verify-token', token),
    createSubscription: (data: any) => ipcRenderer.invoke('backend:create-subscription', data),
    getProfile: (token: string) => ipcRenderer.invoke('backend:get-profile', token),
    logout: (token: string) => ipcRenderer.invoke('backend:logout', token),
    getPlans: (token?: string) => ipcRenderer.invoke('backend:get-plans', token),
    getSubscriptionStatus: (token: string) => ipcRenderer.invoke('backend:get-subscription-status', token),
    redeemCoupon: (userId: string, couponCode: string, token?: string) => ipcRenderer.invoke('backend:redeemCoupon', userId, couponCode, token),
    submitSupportTicket: (data: any, token?: string) => ipcRenderer.invoke('backend:submit-support-ticket', data, token),
    getEntitlementDefinitions: () => ipcRenderer.invoke('entitlements:getDefinitions'),
    ping: () => ipcRenderer.invoke('backend:ping'),
    // Generic API call for custom endpoints
    apiCall: (config: any) => ipcRenderer.invoke('backend:api-call', config),
  },

  // Entitlements API (User specific)
  entitlements: {
    get: (userId: string) => ipcRenderer.invoke('entitlements:get', userId),
    // Backwards-compatible usage loader used by the frontend
    getUsage: (userId?: string) => ipcRenderer.invoke('usage:getSummary', userId),
    checkUsage: (userId: string, capabilityKey: string, limitKey: string, periodType?: string) => 
      ipcRenderer.invoke('entitlements:checkUsage', { userId, capabilityKey, limitKey, periodType }),
    sync: (userId: string, groupedData: any) => ipcRenderer.invoke('entitlements:sync', { userId, groupedData }),
    refresh: (userId: string, token: string) => ipcRenderer.invoke('entitlements:refresh', { userId, token }),
    getDefinitions: () => ipcRenderer.invoke('entitlements:getDefinitions'),
  },

  // Network Status API
  network: {
    checkOnline: () => ipcRenderer.invoke('network:check-online'),
    isOnline: () => ipcRenderer.invoke('network:is-online'),
    checkBackend: () => ipcRenderer.invoke('network:check-backend'),
  },

  // Session Management API
  session: {
    save: (sessionData: any) => ipcRenderer.invoke('session:save', sessionData),
    get: () => ipcRenderer.invoke('session:get'),
    clear: (userId?: string) => ipcRenderer.invoke('session:clear', userId),
    validate: () => ipcRenderer.invoke('session:validate'),
    refresh: (tokens: { accessToken: string; refreshToken: string; expiresAt: string }) =>
      ipcRenderer.invoke('session:refresh', tokens),
    needsRefresh: () => ipcRenderer.invoke('session:needsRefresh'),
  },

  // Database operations
  database: {
    getInfo: () => ipcRenderer.invoke('db:getInfo'),
    subscription: {
      selectPlan: (userId: string, planData: any) => ipcRenderer.invoke('subscription:selectPlan', userId, planData),
      saveCache: (data: any) => ipcRenderer.invoke('database:subscription:saveCache', data),
      getCache: (userId: string) => ipcRenderer.invoke('database:subscription:getCache', userId),
      migrate: (userId: string) => ipcRenderer.invoke('database:subscription:migrate', userId),
      getLicense: (userId: string) => ipcRenderer.invoke('database:subscription:getLicense', userId),
      isActive: (userId: string) => ipcRenderer.invoke('database:subscription:isActive', userId),
      revoke: (userId: string) => ipcRenderer.invoke('subscription:revoke', userId),
    },
  },

  // Conversation operations (local SQLite)
  conversation: {
    list: (userId: string, limit?: number) => ipcRenderer.invoke('conversation:list', userId, limit),
    listAll: () => ipcRenderer.invoke('conversation:listAll'),
    create: (userId: string, title: string) => ipcRenderer.invoke('conversation:create', userId, title),
    get: (conversationId: string) => ipcRenderer.invoke('conversation:get', conversationId),
    update: (conversationId: string, title: string) => ipcRenderer.invoke('conversation:update', conversationId, title),
    delete: (conversationId: string) => ipcRenderer.invoke('conversation:delete', conversationId),
    search: (userId: string, query: string) => ipcRenderer.invoke('conversation:search', userId, query),
    getMessages: (conversationId: string, limit?: number) => ipcRenderer.invoke('conversation:getMessages', conversationId, limit),
  },

  // Message operations (local SQLite)
  message: {
    create: (messageData: any) => ipcRenderer.invoke('message:create', messageData),
    list: (conversationId: string, limit?: number) => ipcRenderer.invoke('message:list', conversationId, limit),
    get: (messageId: string) => ipcRenderer.invoke('message:get', messageId),
    updateText: (messageId: string, text: string) => ipcRenderer.invoke('message:updateText', messageId, text),
    updateStatus: (messageId: string, status: string, error?: string) => ipcRenderer.invoke('message:updateStatus', messageId, status, error),
    update: (messageId: string, updates: any) => ipcRenderer.invoke('message:update', messageId, updates),
    delete: (messageId: string) => ipcRenderer.invoke('message:delete', messageId),
    search: (userId: string, query: string, limit?: number) => ipcRenderer.invoke('message:search', userId, query, limit),
    getLastN: (conversationId: string, n: number) => ipcRenderer.invoke('message:getLastN', conversationId, n),
    getUsage: (conversationId: string) => ipcRenderer.invoke('message:getUsage', conversationId),
  },

  // Saved prompt operations (local SQLite)
  savedPrompt: {
    create: (promptData: any) => ipcRenderer.invoke('prompt:create', promptData),
    list: (userId: string, limit?: number) => ipcRenderer.invoke('prompt:list', userId, limit),
    get: (promptId: string) => ipcRenderer.invoke('prompt:get', promptId),
    update: (promptId: string, updates: any) => ipcRenderer.invoke('prompt:update', promptId, updates),
    delete: (promptId: string) => ipcRenderer.invoke('prompt:delete', promptId),
    search: (userId: string, query: string, limit?: number) => ipcRenderer.invoke('prompt:search', userId, query, limit),
    getByCategory: (userId: string, category: string) => ipcRenderer.invoke('prompt:getByCategory', userId, category),
    getCategories: (userId: string) => ipcRenderer.invoke('prompt:getCategories', userId),
    findByShorthand: (userId: string, shorthand: string) => ipcRenderer.invoke('prompt:findByShorthand', userId, shorthand),
    searchByShorthand: (userId: string, prefix: string, limit?: number) => ipcRenderer.invoke('prompt:searchByShorthand', userId, prefix, limit),
  },

  // Onboarding operations (local checks)
  onboarding: {
    checkOllama: () => ipcRenderer.invoke('onboarding:checkOllama'),
    startOllama: () => ipcRenderer.invoke('onboarding:startOllama'),
    getConfigStatus: (userId: string) => ipcRenderer.invoke('onboarding:getConfigStatus', userId),
    updateConfigStep: (userId: string, step: string, completed: boolean) => ipcRenderer.invoke('onboarding:updateConfigStep', userId, step, completed),
    markComplete: (userId: string) => ipcRenderer.invoke('onboarding:markComplete', userId),
  },

  // MCP operations (Model Context Protocol / Web Search)
  mcp: {
    search: (provider: string, query: string) => ipcRenderer.invoke('mcp:search', provider, query),
    isHealthy: () => ipcRenderer.invoke('mcp:isHealthy'),
    restart: () => ipcRenderer.invoke('mcp:restart'),
    setDisabled: (disabled: boolean) => ipcRenderer.invoke('mcp:setDisabled', disabled),
    
    // ✅ Add runtime management methods
    runtime: {
      isInstalled: () => ipcRenderer.invoke('mcp:runtime:isInstalled'),
      ensure: () => ipcRenderer.invoke('mcp:runtime:ensure'),
      validate: () => ipcRenderer.invoke('mcp:runtime:validate'),
      repair: () => ipcRenderer.invoke('mcp:runtime:repair'),
    }
  },

  // Telemetry operations (phase tracking, errors, preferences)
  telemetry: {
    track: (eventData: {
      phase: string;
      step?: string;
      status: 'success' | 'failed' | 'in_progress' | 'skipped';
      error?: string;
      metadata?: Record<string, any>;
    }) => ipcRenderer.invoke('telemetry:track', eventData),
    trackPhase: (phase: string, metadata?: Record<string, any>) => ipcRenderer.invoke('telemetry:trackPhase', phase, metadata),
    trackError: (phase: string, errorMessage: string, metadata?: Record<string, any>) => ipcRenderer.invoke('telemetry:trackError', phase, errorMessage, metadata),
    getPending: () => ipcRenderer.invoke('telemetry:getPending'),
    getAll: () => ipcRenderer.invoke('telemetry:getAll'),
    getSummary: () => ipcRenderer.invoke('telemetry:getSummary'),
    clearSynced: () => ipcRenderer.invoke('telemetry:clearSynced'),
    updatePreferences: (updates: Record<string, any>) => ipcRenderer.invoke('telemetry:updatePreferences', updates),
    syncToCloud: () => ipcRenderer.invoke('telemetry:syncToCloud'),
    getSyncStatus: () => ipcRenderer.invoke('telemetry:getSyncStatus'),
  },

  // Ollama operations (local LLM)
  ollama: {
    // Check if Ollama is available
    checkAvailability: () => ipcRenderer.invoke('ollama:checkAvailability'),
    // Model management
    listModels: () => ipcRenderer.invoke('ollama:listModels'),
    modelInfo: (modelName: string) => ipcRenderer.invoke('ollama:modelInfo', modelName),
    pullModel: (payload: string | { modelName: string; url?: string }) => ipcRenderer.invoke('ollama:pullModel', payload),
    importGgufFiles: () => ipcRenderer.invoke('ollama:importGgufFiles'),
    detectSources: () => ipcRenderer.invoke('ollama:detectSources'),
    getRuntime: () => ipcRenderer.invoke('ollama:getRuntime'),
    setRuntime: (runtimeId: 'ollama' | 'llama-cpp') => ipcRenderer.invoke('ollama:setRuntime', runtimeId),
    getSystemInfo: () => ipcRenderer.invoke('ollama:getSystemInfo'),
    deleteModel: (modelName: string) => ipcRenderer.invoke('ollama:deleteModel', modelName),
    // Chat operations
    chat: (payload: any) => ipcRenderer.invoke('ollama:chat', payload),
    // Generate completion
    generate: (payload: any) => ipcRenderer.invoke('ollama:generate', payload),
    // Preferences management
    getPreferredModels: (userId: string, type: string = 'ollama') => 
      ipcRenderer.invoke('ollama:getPreferredModels', userId, type),
    setPreferredModels: (userId: string, modelNames: string[], type: string = 'ollama') => 
      ipcRenderer.invoke('ollama:setPreferredModels', userId, modelNames, type),
    // Listen for streaming events
    onStream: (channelId: string, callback: (data: any) => void) => {
      const channel = `ollama:stream:${channelId}`;
      ipcRenderer.on(channel, (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners(channel);
    },
    // Listen for model pull progress
    onPullProgress: (channelId: string, callback: (data: any) => void) => {
      const channel = `ollama:pull:${channelId}`;
      ipcRenderer.on(channel, (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners(channel);
    },
  },

  // Model Engine operations (unified interface for LlamaCpp & Ollama)
  modelEngine: {
    // ==========================================
    // LLAMA-CPP (GGUF) OPERATIONS
    // ==========================================
    checkLlamaCppAvailability: () => ipcRenderer.invoke('modelEngine:checkLlamaCppAvailability'),
    listLlamaCppModels: () => ipcRenderer.invoke('modelEngine:listLlamaCppModels'),
    pullLlamaCppModel: (payload: { modelName: string; url: string }) => 
      ipcRenderer.invoke('modelEngine:pullLlamaCppModel', payload),
    deleteLlamaCppModel: (modelName: string) => 
      ipcRenderer.invoke('modelEngine:deleteLlamaCppModel', modelName),
    onLlamaCppPullProgress: (channelId: string, callback: (data: any) => void) => {
      const channel = `modelEngine:llamacpp-pull:${channelId}`;
      ipcRenderer.on(channel, (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners(channel);
    },

    // ==========================================
    // OLLAMA OPERATIONS
    // ==========================================
    checkOllamaAvailability: () => ipcRenderer.invoke('modelEngine:checkOllamaAvailability'),
    listOllamaModels: () => ipcRenderer.invoke('modelEngine:listOllamaModels'),
    pullOllamaModel: (payload: string | { modelName: string; url?: string }) => 
      ipcRenderer.invoke('modelEngine:pullOllamaModel', payload),
    deleteOllamaModel: (modelName: string) => 
      ipcRenderer.invoke('modelEngine:deleteOllamaModel', modelName),
    // Unified chat operation
    chat: (payload: any) => ipcRenderer.invoke('modelEngine:chat', payload),
    // Unified stream listener (chat currently emits ollama:stream:<channelId>)
    onStream: (channelId: string, callback: (data: any) => void) => {
      const channel = `ollama:stream:${channelId}`;
      ipcRenderer.on(channel, (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners(channel);
    },
    onOllamaPullProgress: (channelId: string, callback: (data: any) => void) => {
      const channel = `modelEngine:ollama-pull:${channelId}`;
      ipcRenderer.on(channel, (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners(channel);
    },
  },

  // Authentication operations
  auth: {
    register: (userData: any) => ipcRenderer.invoke('auth:register', userData),
    login: (credentials: any) => ipcRenderer.invoke('auth:login', credentials),
    logout: () => ipcRenderer.invoke('auth:logout'),
    getCurrentUser: () => ipcRenderer.invoke('auth:getCurrentUser'),
    getAllAccounts: () => ipcRenderer.invoke('auth:getAllAccounts'),
    switchAccount: (credentials: any) => ipcRenderer.invoke('auth:switchAccount', credentials),
    deleteAccount: (userId: string) => ipcRenderer.invoke('auth:deleteAccount', userId),
    hasUsers: () => ipcRenderer.invoke('auth:hasUsers'),
    updateProfile: (updates: any) => ipcRenderer.invoke('auth:updateProfile', updates),
    changePassword: (oldPassword: string, newPassword: string) => ipcRenderer.invoke('auth:changePassword', oldPassword, newPassword),
    updateBetaConsent: (consent: boolean) => ipcRenderer.invoke('profile:updateBetaConsent', consent),
  },

  // External API operations
  externalApi: {
    list: (userId: string) => ipcRenderer.invoke('externalApi:list', userId),
    create: (apiData: any) => ipcRenderer.invoke('externalApi:create', apiData),
    update: (apiId: string, updates: any) => ipcRenderer.invoke('externalApi:update', apiId, updates),
    delete: (apiId: string) => ipcRenderer.invoke('externalApi:delete', apiId),
    test: (apiId: string) => ipcRenderer.invoke('externalApi:test', apiId),
    validate: (apiData: { provider: string; api_key: string; name?: string }) => 
      ipcRenderer.invoke('externalApi:validate', apiData),
    save: (apiData: any) => ipcRenderer.invoke('externalApi:save', apiData),
    toggle: (apiId: string, isActive: boolean) => ipcRenderer.invoke('externalApi:toggle', apiId, isActive),
    getByProvider: (userId: string, provider: string) => ipcRenderer.invoke('externalApi:getByProvider', userId, provider),
    getSupportedProviders: () => ipcRenderer.invoke('externalApi:getSupportedProviders'),
  },

  // API Keys operations (for fetching decrypted keys for API calls)
  apiKeys: {
    getKeyForProvider: (provider: string, userId?: string) => ipcRenderer.invoke('apiKeys:getKeyForProvider', provider, userId),
    getAllActiveKeys: (userId?: string) => ipcRenderer.invoke('apiKeys:getAllActiveKeys', userId),
    getKeyById: (keyId: string) => ipcRenderer.invoke('apiKeys:getKeyById', keyId),
  },

  // Chat operations for API models
  chat: {
    sendApiMessage: (payload: any) => ipcRenderer.invoke('chat:sendApiMessage', payload),
    streamApiMessage: (payload: any) => ipcRenderer.invoke('chat:streamApiMessage', payload),
    sendCompareMessage: (payload: any) => ipcRenderer.invoke('chat:sendCompareMessage', payload),
  },

  // Model operations
  models: {
    list: () => ipcRenderer.invoke('models:list'),
    get: (modelId: string) => ipcRenderer.invoke('models:get', modelId),
    create: (modelData: any) => ipcRenderer.invoke('models:create', modelData),
    update: (modelId: string, updates: any) => ipcRenderer.invoke('models:update', modelId, updates),
    delete: (modelId: string) => ipcRenderer.invoke('models:delete', modelId),
    listAvailable: () => ipcRenderer.invoke('models:listAvailable'),
    listCategorized: () => ipcRenderer.invoke('models:listCategorized'),
    getCategorizedModelsUnified: () => ipcRenderer.invoke('models:getCategorizedModelsUnified'),
    getCategorized: () => ipcRenderer.invoke('models:getCategorized'),
    search: (query: string) => ipcRenderer.invoke('models:search', query),
    getByProvider: (provider: string) => ipcRenderer.invoke('models:getByProvider', provider),
    syncWithProvider: (provider: string) => ipcRenderer.invoke('models:syncWithProvider', provider),
    // Categorized models
    getPulledModels: () => ipcRenderer.invoke('models:getPulledModels'),
    getAvailableModels: () => ipcRenderer.invoke('models:getAvailableModels'),
    getApiModels: () => ipcRenderer.invoke('models:getApiModels'),
    getGlobalModels: (page?: number, limit?: number) => ipcRenderer.invoke('models:getGlobalModels', page, limit),
    addPulledModel: (modelData: any) => ipcRenderer.invoke('models:addPulledModel', modelData),
    removePulledModel: (modelName: string) => ipcRenderer.invoke('models:removePulledModel', modelName),
    // Admin operations
    adminGetAll: () => ipcRenderer.invoke('models:adminGetAll'),
    adminUpdate: (id: string, updates: any) => ipcRenderer.invoke('models:adminUpdate', id, updates),
    adminCreate: (modelData: any) => ipcRenderer.invoke('models:adminCreate', modelData),
    adminDelete: (id: string) => ipcRenderer.invoke('models:adminDelete', id),
    getModelInfo: (modelId: string) => ipcRenderer.invoke('models:getModelInfo', modelId),
    updateModelStatus: (modelId: string, isActive: boolean) => ipcRenderer.invoke('models:updateModelStatus', modelId, isActive),
    syncModels: () => ipcRenderer.invoke('models:syncModels'),
    getRecommended: () => ipcRenderer.invoke('models:getRecommended'),
  },

  // Organization operations
  organization: {
    create: (orgData: any) => ipcRenderer.invoke('organization:create', orgData),
    get: (orgId: string) => ipcRenderer.invoke('organization:get', orgId),
    update: (orgId: string, updates: any) => ipcRenderer.invoke('organization:update', orgId, updates),
    delete: (orgId: string) => ipcRenderer.invoke('organization:delete', orgId),
    list: (userId: string) => ipcRenderer.invoke('organization:list', userId),
    addMember: (orgId: string, userData: any) => ipcRenderer.invoke('organization:addMember', orgId, userData),
    removeMember: (orgId: string, userId: string) => ipcRenderer.invoke('organization:removeMember', orgId, userId),
    updateMemberRole: (orgId: string, userId: string, role: string) => ipcRenderer.invoke('organization:updateMemberRole', orgId, userId, role),
    getMembers: (orgId: string) => ipcRenderer.invoke('organization:getMembers', orgId),
    getBySlug: (slug: string) => ipcRenderer.invoke('organization:getBySlug', slug),
  },

  // Usage tracking operations
  usage: {
    getSummary: () => ipcRenderer.invoke('usage:getSummary'),
  },

  // File operations - COMPLETE AND CORRECT
  files: {
    // File selection dialogs
    selectFile: (filters?: Array<{ name: string; extensions: string[] }>) =>
      ipcRenderer.invoke('files:selectFile', filters),
    selectFolder: () =>
      ipcRenderer.invoke('files:selectFolder'),

    // File information and content
    getFileInfo: (filePath: string) =>
      ipcRenderer.invoke('files:getFileInfo', filePath),
    readFile: (filePath: string) =>
      ipcRenderer.invoke('files:readFile', filePath),

    // File manager operations
    upload: (args: any) =>
      ipcRenderer.invoke('files:upload', args),
    uploadFile: (request: { userId: string; filePath: string; originalName: string; mimeType: string; conversationId?: string; messageId?: string }) =>
      ipcRenderer.invoke('files:uploadFile', request),
    list: (args: any) =>
      ipcRenderer.invoke('files:list', args),
    getFiles: (userId: string) =>
      ipcRenderer.invoke('files:getFiles', userId),
    get: (args: any) =>
      ipcRenderer.invoke('files:get', args),
    rename: (args: any) =>
      ipcRenderer.invoke('files:rename', args),
    move: (args: any) =>
      ipcRenderer.invoke('files:move', args),
    delete: (args: any) =>
      ipcRenderer.invoke('files:delete', args),
    deleteFile: (params: { fileId: number; deleteFromDisk: boolean }) =>
      ipcRenderer.invoke('files:deleteFile', params),
    search: (args: any) =>
      ipcRenderer.invoke('files:search', args),
    folders: (args: any) =>
      ipcRenderer.invoke('files:folders', args),
    parse: (args: any) =>
      ipcRenderer.invoke('files:parse', args),
    content: (args: any) =>
      ipcRenderer.invoke('files:content', args),
    getFileContent: (fileId: number) =>
      ipcRenderer.invoke('files:getFileContent', fileId),
    openFile: (args: any) =>
      ipcRenderer.invoke('files:openFile', args),
    openDialog: () =>
      ipcRenderer.invoke('files:openDialog'),
    saveDialog: (defaultPath?: string) =>
      ipcRenderer.invoke('files:saveDialog', defaultPath),
  },

  // Sync operations
  sync: {
    status: () => ipcRenderer.invoke('sync:status'),
    start: () => ipcRenderer.invoke('sync:start'),
    stop: () => ipcRenderer.invoke('sync:stop'),
    syncConversations: () => ipcRenderer.invoke('sync:syncConversations'),
    syncMessages: () => ipcRenderer.invoke('sync:syncMessages'),
    syncPrompts: () => ipcRenderer.invoke('sync:syncPrompts'),
    syncSettings: () => ipcRenderer.invoke('sync:syncSettings'),
    getLastSync: () => ipcRenderer.invoke('sync:getLastSync'),
    forcePull: () => ipcRenderer.invoke('sync:forcePull'),
    forcePush: () => ipcRenderer.invoke('sync:forcePush'),
    resetSyncState: () => ipcRenderer.invoke('sync:resetSyncState'),
    backup: (backupPath?: string) => ipcRenderer.invoke('backup:create', backupPath),
    restore: (backupPath: string) => ipcRenderer.invoke('backup:restore', backupPath),
    export: (exportPath: string) => ipcRenderer.invoke('sync:export', exportPath),
    import: (importPath: string) => ipcRenderer.invoke('sync:import', importPath),
  },

  // Backup and restore operations
  backup: {
    create: (backupName?: string) => ipcRenderer.invoke('backup:create', backupName),
    restore: (backupPath: string) => ipcRenderer.invoke('backup:restore', backupPath),
    list: () => ipcRenderer.invoke('backup:list'),
    delete: (backupPath: string) => ipcRenderer.invoke('backup:delete', backupPath),
  },

  // Profile operations (desktop user profile)
  profile: {
    get: () => ipcRenderer.invoke('profile:get'),
    getLatestUser: () => ipcRenderer.invoke('profile:getLatestUser'),
    initialize: (userData: any) => ipcRenderer.invoke('profile:initialize', userData),
    update: (updates: any) => ipcRenderer.invoke('profile:update', updates),
    updateAvatar: (avatarBase64: string) => ipcRenderer.invoke('profile:updateAvatar', avatarBase64),
    deleteAvatar: () => ipcRenderer.invoke('profile:deleteAvatar'),
    getTags: () => ipcRenderer.invoke('profile:getTags'),
    updateTags: (tags: string[]) => ipcRenderer.invoke('profile:updateTags', tags),
    getLicense: () => ipcRenderer.invoke('profile:getLicense'),
    getUserMemory: () => ipcRenderer.invoke('profile:getUserMemory'),
    updateUserMemory: (update: {
      skills?: Record<string, number>;
      topics?: string[];
      recent_goals?: string[];
      domains?: string[];
      style?: string;
      primary_language?: string;
      question_themes?: string[];
    }) => ipcRenderer.invoke('profile:updateUserMemory', update),
    clearUserMemory: () => ipcRenderer.invoke('profile:clearUserMemory'),
    onUpdate: (callback: () => void) => {
      ipcRenderer.on('profile:updated', callback);
      return () => ipcRenderer.removeAllListeners('profile:updated');
    },
    offUpdate: () => ipcRenderer.removeAllListeners('profile:updated'),
  },

  // User data management (cache ↔ permanent tables)
  user: {
    checkExists: (userId: string) => ipcRenderer.invoke('user:checkExists', userId),
    storeCache: (userData: any) => ipcRenderer.invoke('user:storeCache', userData),
    getCache: (userId: string) => ipcRenderer.invoke('user:getCache', userId),
    getSubscription: (userId: string) => ipcRenderer.invoke('user:getSubscription', userId),
    migrateToPermanent: (userId: string) => ipcRenderer.invoke('user:migrateToPermanent', userId),
    updatePermanent: (userData: any) => ipcRenderer.invoke('user:updatePermanent', userData),
  },

  // Dashboard operations (analytics and stats)
  dashboard: {
    getStats: () => ipcRenderer.invoke('dashboard:getStats'),
  },

  // Notification listeners (for system-wide events)
  notifications: {
    onPhaseUpdated: (callback: (data: any) => void) => {
      ipcRenderer.on('phase:updated', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('phase:updated');
    },
    onStatusUpdate: (callback: (data: any) => void) => {
      ipcRenderer.on('status:update', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('status:update');
    },
  },

  // Update operations
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    getStatus: () => ipcRenderer.invoke('update:getStatus'),
    setPreferences: (prefs: any) => ipcRenderer.invoke('update:setPreferences', prefs),
    onChecking: (callback: () => void) => {
      ipcRenderer.on('update:checking', callback);
      return () => ipcRenderer.removeAllListeners('update:checking');
    },
    onAvailable: (callback: (info: any) => void) => {
      ipcRenderer.on('update:available', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:available');
    },
    onNotAvailable: (callback: (info: any) => void) => {
      ipcRenderer.on('update:not-available', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:not-available');
    },
    onProgress: (callback: (progress: any) => void) => {
      ipcRenderer.on('update:progress', (_event, progress) => callback(progress));
      return () => ipcRenderer.removeAllListeners('update:progress');
    },
    onDownloaded: (callback: (info: any) => void) => {
      ipcRenderer.on('update:downloaded', (_event, info) => callback(info));
      return () => ipcRenderer.removeAllListeners('update:downloaded');
    },
    onError: (callback: (error: any) => void) => {
      ipcRenderer.on('update:error', (_event, error) => callback(error));
      return () => ipcRenderer.removeAllListeners('update:error');
    },
    onRateLimited: (callback: (data: any) => void) => {
      ipcRenderer.on('update:rate-limited', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('update:rate-limited');
    },
    onInstalling: (callback: (data: any) => void) => {
      ipcRenderer.on('update:installing', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('update:installing');
    },
  },

  // Download operations
  download: {
    url: (url: string, filename?: string) => ipcRenderer.invoke('download:url', { url, filename }),
    runInstaller: (filePath: string) => ipcRenderer.invoke('download:runInstaller', filePath),
    detectInstaller: () => ipcRenderer.invoke('download:detectInstaller'),
    onProgress: (callback: (data: any) => void) => {
      ipcRenderer.on('download:progress', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('download:progress');
    },
    onCompleted: (callback: (data: any) => void) => {
      ipcRenderer.on('download:completed', (_event, data) => callback(data));
      return () => ipcRenderer.removeAllListeners('download:completed');
    },
    onError: (callback: (message: string) => void) => {
      ipcRenderer.on('download:error', (_event, message) => callback(message));
      return () => ipcRenderer.removeAllListeners('download:error');
    },
  },

  // Storage operations
  storage: {
    get: (key: string) => ipcRenderer.invoke('storage:get', key),
    set: (key: string, value: any) => ipcRenderer.invoke('storage:set', key, value),
    delete: (key: string) => ipcRenderer.invoke('storage:delete', key),
    clear: () => ipcRenderer.invoke('storage:clear'),
    keys: () => ipcRenderer.invoke('storage:keys'),
  },

  // Config operations
  config: {
    get: (key: string) => ipcRenderer.invoke('config:get', key),
    set: (key: string, value: any) => ipcRenderer.invoke('config:set', key, value),
    reset: () => ipcRenderer.invoke('config:reset'),
    getAll: () => ipcRenderer.invoke('config:getAll'),
  },

  // Test handlers (for development/debugging)
  test: {
    conversation: () => ipcRenderer.invoke('test:conversation'),
  },

  // Support and error reporting operations
  support: {
    reportError: (report: any) => ipcRenderer.invoke('support:reportError', report),
    reportFeedback: (feedback: any) => ipcRenderer.invoke('support:reportFeedback', feedback),
    getReportStatus: (reportId: string) => ipcRenderer.invoke('support:getStatus', reportId),
  },
};

// Expose the API to renderer process
contextBridge.exposeInMainWorld('electronAPI', electronAPI);

console.log('✓ Preload script loaded - electronAPI exposed');
console.log('📦 Platform:', process.platform);
console.log('⚡ Electron:', process.versions.electron);
