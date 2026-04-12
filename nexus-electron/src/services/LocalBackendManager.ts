/**
 * ========================================
 * LOCAL BACKEND DECISION MANAGER
 * ========================================
 * 
 * Central decision manager for all API requests in Electron mode.
 * This service determines whether to:
 * 1. Use local SQLite data (conversations, messages, prompts, settings)
 * 2. Call online backend APIs (auth, organizations, models catalog)
 * 3. Sync data between local and online
 * 4. Handle offline-first approach
 * 
 * Architecture:
 * Frontend -> IPC -> LocalBackendManager -> Local SQLite OR Online API
 */

import DatabaseConnection from '../database/connection';
import AppPaths from '../config/paths';
import { ENV_CONFIG } from '../config/environment';
import { v4 as uuidv4 } from 'uuid';
import ExternalApiRepository from '../database/repositories/ExternalApiRepository';
import { UsageManager } from './UsageManager';
import SessionManager from './SessionManager';
import { EntitlementManager } from './EntitlementManager';
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';

// Repository imports
import ConversationRepository from '../database/repositories/ConversationRepository';
import { MessageRepository } from '../database/repositories/MessageRepository';
import { SavedPromptRepository } from '../database/repositories/SavedPromptRepository';
import { PulledModelRepository } from '../database/repositories/PulledModelRepository';
import { ModelScanner } from './ModelScanner';
import { OllamaService } from './OllamaService';

export interface BackendResponse {
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
  source?: 'local' | 'online' | 'cache';
  requiresReauth?: boolean;
  count?: number;
  offline?: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    organization: {
      id: string;
      name: string;
      slug: string;
      status: string;
      max_users: number;
      subscription_plan: string;
      subscription_status: string;
    } | null;
  };
  external_apis_summary?: {
    total_external_models: number;
    user_apis_models: number;
    admin_apis_models: number;
  };
}

export interface SyncStatus {
  isOnline: boolean;
  lastSync: number;
  pendingOperations: number;
  syncInProgress: boolean;
  lastSyncAt?: number | null;
  lastSyncStatus?: string | null;
  lastSyncDuration?: number | null;
  itemsSynced?: number;
  itemsFailed?: number;
  versions?: any;
}

export interface SyncResult {
  success: boolean;
  error?: string;
  itemsSynced: number;
  itemsFailed: number;
  duration: number;
  updatedItems?: string[];
  noUpdates?: boolean; // Flag to indicate no updates were needed (already in sync)
}

export interface SyncVersions {
  [key: string]: number;
}

export interface UpdateCheckResult {
  hasUpdates: boolean;
  changedItems: string[];
}

/**
 * Local Backend Manager - Central decision maker for all data operations
 */
export class LocalBackendManager {
  private static instance: LocalBackendManager | null = null;
  private isInitialized = false;
  private onlineBackendUrl: string;
  private syncStatus: SyncStatus;

  // Auth token storage for main process
  public storedAuthToken: string | null = null;
  public storedAuthProfile: any | null = null;

  // Repository instances (lazy-loaded)
  private conversationRepo: ConversationRepository | null = null;
  private messageRepo: MessageRepository | null = null;
  private savedPromptRepo: SavedPromptRepository | null = null;
  private pulledModelRepo: PulledModelRepository | null = null;

  constructor() {
    // Use centralized environment configuration with automatic fallbacks
    this.onlineBackendUrl = ENV_CONFIG.BACKEND_API_URL;

    console.log('[LocalBackend] Backend URL configured:', this.onlineBackendUrl);

    this.syncStatus = {
      isOnline: false,
      lastSync: 0,
      pendingOperations: 0,
      syncInProgress: false
    };

    // Note: Repositories will be initialized lazily after database is ready
  }

  /**
   * Lazy initialization of repositories
   */
  private getConversationRepo(): ConversationRepository {
    if (!this.conversationRepo) {
      this.conversationRepo = new ConversationRepository();
    }
    return this.conversationRepo;
  }

  private getMessageRepo(): MessageRepository {
    if (!this.messageRepo) {
      this.messageRepo = new MessageRepository();
    }
    return this.messageRepo;
  }

  private getSavedPromptRepo(): SavedPromptRepository {
    if (!this.savedPromptRepo) {
      this.savedPromptRepo = new SavedPromptRepository();
    }
    return this.savedPromptRepo;
  }

  private getPulledModelRepo(): PulledModelRepository {
    if (!this.pulledModelRepo) {
      this.pulledModelRepo = new PulledModelRepository();
    }
    return this.pulledModelRepo;
  }

  /**
   * Get singleton instance
   */
  static getInstance(): LocalBackendManager {
    if (!LocalBackendManager.instance) {
      LocalBackendManager.instance = new LocalBackendManager();
    }
    return LocalBackendManager.instance;
  }

  /**
   * Initialize the local backend manager
   */
  async initialize(force: boolean = false): Promise<void> {
    if (this.isInitialized && !force) return;

    try {
      console.log(`[LocalBackend] Initializing (force: ${force})...`);

      // Reset repositories if forced (e.g., after DB switch)
      if (force) {
        this.conversationRepo = null;
        this.messageRepo = null;
        this.savedPromptRepo = null;
        this.pulledModelRepo = null;
        console.log('[LocalBackend] 🔄 Repositories reset due to force initialization');
      }

      // Ensure database is ready
      if (!DatabaseConnection.isReady()) {
        await DatabaseConnection.initialize();
      }

      // Check online connectivity
      await this.checkOnlineStatus();

      // Load cached user session if exists
      await this.loadCachedSession();

      this.isInitialized = true;
      console.log('[LocalBackend] Initialization complete ✓');

    } catch (error) {
      console.error('[LocalBackend] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Check if online backend is available
   */
  async checkOnlineStatus(): Promise<boolean> {
    try {
      console.log(`[LocalBackend] Checking connectivity to: ${this.onlineBackendUrl}`);

      // Use AbortController for timeout (increased to 10 seconds)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      // Try multiple endpoints to verify backend is actually available
      const endpoints = ['/health', '/api/health', '/api/providers/supported'];
      let backendReachable = false;

      for (const endpoint of endpoints) {
        try {
          const response = await fetch(`${this.onlineBackendUrl}${endpoint}`, {
            method: 'GET',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json'
            }
          });

          // Consider 200, 404, or even 401/403 as "backend is reachable"
          // Only network errors (no response) mean backend is down
          if (response.status < 500) {
            backendReachable = true;
            console.log(`[LocalBackend] ✅ Backend reachable via ${endpoint} (status: ${response.status})`);
            break;
          }
        } catch (endpointError) {
          console.log(`[LocalBackend] Endpoint ${endpoint} check failed, trying next...`);
          // Try next endpoint
          continue;
        }
      }

      clearTimeout(timeoutId);
      this.syncStatus.isOnline = backendReachable;

      console.log(`[LocalBackend] Online status: ${this.syncStatus.isOnline ? '✅ ONLINE' : '❌ OFFLINE'}`);
      console.log(`[LocalBackend] Backend URL: ${this.onlineBackendUrl}`);

      return this.syncStatus.isOnline;
    } catch (error: any) {
      this.syncStatus.isOnline = false;
      // console.log('[LocalBackend] Backend unreachable - working offline');
      // console.log('[LocalBackend] Error details:', error.message);
      return false;
    }
  }

  /**
   * Load cached user session and verify token on app startup
   */
  private async loadCachedSession(): Promise<void> {
    try {
      console.log('[LocalBackend] Loading cached session and verifying token...');

      // ✅ FIX: First try to load session from SessionManager
      try {
        const sessionManager = SessionManager.getInstance();
        const existingSession = sessionManager?.getSession();

        if (existingSession) {
          console.log('[LocalBackend] 🔐 Found persisted session in SessionManager for user:', existingSession.email);

          // Sync tokens from SessionManager to LocalBackendManager
          this.storedAuthToken = existingSession.accessToken;
          this.storedAuthProfile = {
            user: {
              id: existingSession.userId,
              email: existingSession.email,
              name: existingSession.name,
              role: existingSession.role
            },
            token: existingSession.accessToken
          };

          console.log('[LocalBackend] 🔐 Tokens synchronized from SessionManager to LocalBackendManager');
        }
      } catch (sessionError) {
        console.warn('[LocalBackend] Error accessing SessionManager during startup:', sessionError);
      }

      // Check if token exists in localStorage or from SessionManager
      const authToken = this.getStoredAuthToken();
      const authProfile = this.getStoredAuthProfile();

      if (!authToken || !authProfile) {
        console.log('[LocalBackend] No stored auth token or profile found');
        return;
      }

      // Verify token with backend if online
      const isOnline = await this.checkOnlineStatus();
      if (isOnline) {
        const tokenValid = await this.verifyStoredToken(authToken);
        if (!tokenValid) {
          console.log('[LocalBackend] Stored token is invalid, clearing auth data');
          await this.handleTokenExpiry();
          return;
        }
      }

      // Load cached user data from database
      const db = DatabaseConnection.getConnection();
      const cachedUser = db.prepare(`
        SELECT * FROM user_profile_cache 
        WHERE email = ?
        ORDER BY updated_at DESC 
        LIMIT 1
      `).get(authProfile.user?.email);

      if (cachedUser) {
        console.log(`[LocalBackend] Valid cached session restored for user: ${cachedUser.email}`);
        this.setCurrentUser(cachedUser);

        // Trigger background sync if online
        if (isOnline) {
          console.log('[LocalBackend] Triggering background sync...');
          this.performFullSync(cachedUser.user_id, cachedUser.organization_id).catch(error => {
            console.warn('[LocalBackend] Background sync failed:', error);
          });
        }
      }

    } catch (error) {
      console.warn('[LocalBackend] Failed to load cached session:', error);
    }
  }

  /**
   * Get stored auth token from main process storage
   */
  private getStoredAuthToken(): string | null {
    // ✅ FIX: Always try to get token from SessionManager first
    try {
      const sm = SessionManager.getInstance();
      const sessionToken = sm?.getAccessToken();
      if (sessionToken) {
        console.log('[LocalBackend] 🔐 Using token from SessionManager');
        return sessionToken;
      }
    } catch (e) {
      console.warn('[LocalBackend] Failed to get session token from SessionManager:', e);
    }

    // Fallback to stored token (for backwards compatibility)
    if (this.storedAuthToken) {
      console.log('[LocalBackend] 🔐 Using stored auth token');
      return this.storedAuthToken;
    }

    console.warn('[LocalBackend] ⚠️ No auth token found in SessionManager or stored token');
    return null;
  }

  /**
   * Get stored auth profile from main process storage
   */
  private getStoredAuthProfile(): any | null {
    return this.storedAuthProfile;
  }

  /**
   * Verify stored token with backend
   */
  private async verifyStoredToken(token: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.onlineBackendUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.status === 401 || response.status === 403) {
        return false;
      }

      return response.ok;
    } catch (error) {
      console.warn('[LocalBackend] Token verification failed:', error);
      return false;
    }
  }

  // ========================================
  // DECISION ROUTING METHODS
  // ========================================

  /**
   * Route authentication requests
   */
  async handleAuth(operation: string, payload: any): Promise<BackendResponse> {
    switch (operation) {
      case 'login':
        return this.handleLogin(payload);
      case 'logout':
        return this.handleLogout();
      case 'register':
        return this.handleRegister(payload);
      case 'getCurrentUser':
        return this.getCurrentUser();
      default:
        return { success: false, error: `Unknown auth operation: ${operation}` };
    }
  }

  /**
   * Route conversation requests - ALWAYS LOCAL
   */
  async handleConversations(operation: string, payload: any): Promise<BackendResponse> {
    try {
      switch (operation) {
        case 'list':
          const conversations = this.getConversationRepo().findByUser(payload.userId, payload.limit);
          // ✅ Sanitize data for IPC serialization
          const sanitizedConversations = conversations.map(c => ({
            conversation_id: String(c.conversation_id),
            user_id: String(c.user_id),
            title: String(c.title),
            last_seq: Number(c.last_seq) || 0,
            created_at: Number(c.created_at) || Date.now(),
            updated_at: Number(c.updated_at) || Date.now(),
          }));
          return { success: true, data: sanitizedConversations, source: 'local' };

        case 'create':
          console.log('[LocalBackendManager] handleConversations CREATE called:', { userId: payload.userId, title: payload.title, timestamp: new Date().toISOString() });
          const newConversation = this.getConversationRepo().create(payload.userId, payload.title);
          console.log('[LocalBackendManager] Conversation created in DB:', { id: newConversation.conversation_id, title: newConversation.title });
          // ✅ Sanitize data for IPC serialization
          const sanitizedNewConv = {
            conversation_id: String(newConversation.conversation_id),
            user_id: String(newConversation.user_id),
            title: String(newConversation.title),
            last_seq: Number(newConversation.last_seq) || 0,
            created_at: Number(newConversation.created_at) || Date.now(),
            updated_at: Number(newConversation.updated_at) || Date.now(),
          };
          console.log('[LocalBackendManager] Returning sanitized conversation:', sanitizedNewConv);
          return { success: true, data: sanitizedNewConv, source: 'local' };

        case 'get':
          const conversation = this.getConversationRepo().findById(payload.conversationId);
          if (!conversation) {
            return { success: false, error: 'Conversation not found' };
          }
          // ✅ Sanitize data for IPC serialization
          const sanitizedConv = {
            conversation_id: String(conversation.conversation_id),
            user_id: String(conversation.user_id),
            title: String(conversation.title),
            last_seq: Number(conversation.last_seq) || 0,
            created_at: Number(conversation.created_at) || Date.now(),
            updated_at: Number(conversation.updated_at) || Date.now(),
          };
          return { success: true, data: sanitizedConv, source: 'local' };

        case 'update':
          console.log('[LocalBackendManager] Updating conversation:', payload);
          const updateResult = this.getConversationRepo().update(payload.conversationId, { title: payload.title });
          if (!updateResult) {
            return { success: false, error: 'Conversation not found or update failed' };
          }
          // ✅ Sanitize data for IPC serialization
          const sanitizedUpdate = {
            conversation_id: String(updateResult.conversation_id),
            user_id: String(updateResult.user_id),
            title: String(updateResult.title),
            last_seq: Number(updateResult.last_seq) || 0,
            created_at: Number(updateResult.created_at) || Date.now(),
            updated_at: Number(updateResult.updated_at) || Date.now(),
          };
          console.log('[LocalBackendManager] Conversation updated successfully:', sanitizedUpdate);
          return { success: true, data: sanitizedUpdate, source: 'local' };

        case 'delete':
          this.getConversationRepo().delete(payload.conversationId);
          return { success: true, source: 'local' };

        case 'search':
          const searchResults = this.getConversationRepo().search(payload.query, payload.userId);
          return { success: true, data: searchResults, source: 'local' };

        case 'getMessages':
          const messages = this.getMessageRepo().findByConversation(payload.conversationId, payload.limit);
          return { success: true, data: messages, source: 'local' };

        default:
          return { success: false, error: `Unknown conversation operation: ${operation}` };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Route message requests - ALWAYS LOCAL
   */
  async handleMessages(operation: string, payload: any): Promise<BackendResponse> {
    try {
      switch (operation) {
        case 'create':
          console.log('🔥 [LocalBackendManager] handleMessages CREATE called:', {
            text: payload?.text?.substring(0, 50) + '...',
            conversation_id: payload?.conversation_id,
            sender: payload?.sender,
            model: payload?.model,
            user_id: payload?.user_id,
            timestamp: new Date().toISOString()
          });

          const messageId = this.getMessageRepo().create(payload);
          const message = this.getMessageRepo().findById(messageId);

          console.log('🔥 [LocalBackendManager] ✅ Message created successfully:', {
            messageId,
            conversation_id: message?.conversation_id,
            sender: message?.sender,
            contentPreview: message?.text?.substring(0, 50),
            timestamp: new Date().toISOString()
          });

          return { success: true, data: message, source: 'local' };

        case 'list':
          const messages = this.getMessageRepo().findByConversation(payload.conversation_id || payload.conversationId, payload.limit);
          return { success: true, data: messages, source: 'local' };

        case 'get':
          const msg = this.getMessageRepo().findById(payload.messageId);
          if (!msg) {
            return { success: false, error: 'Message not found' };
          }
          return { success: true, data: msg, source: 'local' };

        case 'updateText':
          this.getMessageRepo().updateText(payload.messageId, payload.text);
          const updatedMsg = this.getMessageRepo().findById(payload.messageId);
          return { success: true, data: updatedMsg, source: 'local' };

        case 'updateStatus':
          this.getMessageRepo().updateStatus(payload.messageId, payload.status, payload.error);
          return { success: true, source: 'local' };

        case 'delete':
          this.getMessageRepo().delete(payload.messageId);
          return { success: true, source: 'local' };

        case 'search':
          const searchResults = this.getMessageRepo().search(payload.userId, payload.query, payload.limit);
          return { success: true, data: searchResults, source: 'local' };

        default:
          return { success: false, error: `Unknown message operation: ${operation}` };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Route saved prompts requests - ALWAYS LOCAL
   */
  async handleSavedPrompts(operation: string, payload: any): Promise<BackendResponse> {
    try {
      console.log('[LocalBackendManager] handleSavedPrompts - operation:', operation, 'payload:', payload);
      switch (operation) {
        case 'create':
          // Database schema uses 'content' field, no need to convert
          const promptId = this.getSavedPromptRepo().create(payload);
          const prompt = this.getSavedPromptRepo().findById(promptId);
          console.log('[LocalBackendManager] Created prompt:', promptId);
          return { success: true, data: this.getSavedPromptRepo().toMongoFormat(prompt!), source: 'local' };

        case 'list':
          console.log('[LocalBackendManager] Listing prompts for userId:', payload.userId);
          const prompts = this.getSavedPromptRepo().findByUser(payload.userId, payload.limit);
          console.log('[LocalBackendManager] Found', prompts.length, 'prompts');
          return { success: true, data: prompts, source: 'local' };

        case 'get':
          const promptData = this.getSavedPromptRepo().findById(payload.promptId);
          if (!promptData) {
            return { success: false, error: 'Prompt not found' };
          }
          return { success: true, data: this.getSavedPromptRepo().toMongoFormat(promptData), source: 'local' };

        case 'update':
          // Database schema uses 'content' field, no need to convert
          this.getSavedPromptRepo().update(payload.promptId, payload.updates);
          const updated = this.getSavedPromptRepo().findById(payload.promptId);
          return { success: true, data: this.getSavedPromptRepo().toMongoFormat(updated!), source: 'local' };

        case 'delete':
          this.getSavedPromptRepo().delete(payload.promptId);
          return { success: true, source: 'local' };

        case 'search':
          const searchResults = this.getSavedPromptRepo().search(payload.query, payload.userId, payload.limit);
          const mongoResults = searchResults.map((p: any) => this.getSavedPromptRepo().toMongoFormat(p));
          return { success: true, data: mongoResults, source: 'local' };

        case 'find-by-shorthand':
          // Find prompt by exact shorthand match (for slash command execution)
          const shorthandPrompt = this.getSavedPromptRepo().findByShorthand(payload.userId, payload.shorthand);
          if (!shorthandPrompt) {
            return { success: false, error: 'Prompt not found' };
          }
          return { success: true, data: this.getSavedPromptRepo().toMongoFormat(shorthandPrompt), source: 'local' };

        case 'search-by-shorthand':
          // Search prompts by shorthand prefix (for autocomplete dropdown)
          const shorthandResults = this.getSavedPromptRepo().searchByShorthand(
            payload.userId,
            payload.prefix,
            payload.limit || 10
          );
          const formattedResults = shorthandResults.map((p: any) => this.getSavedPromptRepo().toMongoFormat(p));
          return { success: true, data: formattedResults, source: 'local' };

        default:
          return { success: false, error: `Unknown saved prompt operation: ${operation}` };
      }
    } catch (error: any) {
      console.error('[LocalBackendManager] Error in handleSavedPrompts:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Route external API requests - LOCAL + ONLINE SYNC
   */
  async handleExternalApis(operation: string, payload: any): Promise<BackendResponse> {
    // External APIs - Route to online backend
    // All external API operations require online connection

    try {
      switch (operation) {
        case 'list':
          // Get all external APIs from local database
          console.log('[LocalBackend] Fetching API keys from local database');
          try {
            const externalApiRepo = new ExternalApiRepository();
            // ✅ FIX: Use userId from payload or session
            const sm = SessionManager.getInstance();
            const session = sm.getSession();
            const userId = payload.userId || session?.userId || 'desktop-user';
            const apis = externalApiRepo.getAllByUser(userId);

            const formattedApis = apis.map(api => ({
              _id: api.id,
              name: api.name,
              provider: api.provider,
              api_key: api.api_key,
              is_active: api.is_active === 1,
              metadata: {
                models: api.models_json ? JSON.parse(api.models_json) : [],
                model_json: api.models_json
              },
              created_at: api.created_at,
              updated_at: api.updated_at
            }));

            console.log('[LocalBackend] Found API keys:', formattedApis.length);

            return {
              success: true,
              data: formattedApis
            };
          } catch (error: any) {
            console.error('[LocalBackend] Failed to fetch API keys:', error);
            return {
              success: false,
              error: error.message || 'Failed to fetch API keys'
            };
          }

        case 'validate':
          // Validate API key with cloud backend (and fetch models simultaneously)
          console.log('[LocalBackend] Validating API key via cloud backend:', {
            provider: payload.provider,
            name: payload.name,
            hasApiKey: !!payload.api_key,
            backendUrl: this.onlineBackendUrl,
            isOnline: this.syncStatus.isOnline
          });

          // Try to connect to backend even if last check failed
          if (!this.syncStatus.isOnline) {
            console.log('[LocalBackend] Backend appears offline, attempting one more connectivity check...');
            await this.checkOnlineStatus();
          }

          if (!this.syncStatus.isOnline) {
            console.error(`[LocalBackend] ❌ Cannot validate: Backend unreachable at ${this.onlineBackendUrl}`);
            return {
              success: false,
              error: `Backend unreachable at ${this.onlineBackendUrl}. Please ensure your backend server is running.`,
              offline: true
            };
          }

          try {
            console.log('[LocalBackend] Step 1: Calling /api/providers/validate');
            // Step 1: Validate API key with cloud backend
            const validationResult = await this.proxyToOnlineBackend(
              '/api/providers/validate',
              'POST',
              {
                provider: payload.provider,
                apiKey: payload.api_key  // Note: backend expects "apiKey" not "api_key"
              },
              45000 // 45 seconds timeout for validation
            );

            console.log('[LocalBackend] Validation result:', {
              success: validationResult.success,
              error: validationResult.error,
              rawData: validationResult.data
            });

            if (!validationResult.success) {
              return validationResult;
            }

            // Step 2: Fetch models from cloud backend
            console.log('[LocalBackend] Step 2: Calling /api/providers/models');
            const modelsResult = await this.proxyToOnlineBackend(
              '/api/providers/models',
              'POST',
              {
                provider: payload.provider,
                apiKey: payload.api_key
              },
              30000 // 30 seconds timeout for models
            );

            // Extract models from nested response structure
            // proxyToOnlineBackend returns: { success: true, data: { success: true, data: { models: [...], count: X } } }
            // We need to access: modelsResult.data.data.models
            const modelsData = modelsResult.data?.data || modelsResult.data;
            const modelsList = modelsData?.models || [];
            const modelCount = modelsData?.count || modelsList.length || 0;


            console.log('[LocalBackend] ✅ Models fetched successfully:', {
              success: modelsResult.success,
              modelCount: modelCount,
              modelsCount: modelsList.length,
              modelIds: modelsList.map((m: any) => m.id)
            });

            // Combine validation + models result
            return {
              success: true,
              data: {
                valid: true,
                provider: payload.provider,
                name: payload.name,
                models: modelsList,
                modelCount: modelCount,
                validationDetails: validationResult.data
              }
            };
          } catch (error: any) {
            console.error('[LocalBackend] Cloud validation error:', error);
            return {
              success: false,
              error: error.message || 'Validation failed'
            };
          }

        case 'save':
          // Save API key to local database
          const sm_save = SessionManager.getInstance();
          const session_save = sm_save.getSession();
          const userId = payload.userId || session_save?.userId || 'desktop-user';
          console.log('[LocalBackend] Saving API key to local database:', {
            provider: payload.provider,
            name: payload.name,
            hasModels: !!payload.models,
            modelCount: payload.models?.length ?? 0,
            userId
          });

          try {
            const externalApiRepo = new ExternalApiRepository();

            // Limit enforcement removed for Nexus Unlimited

            const savedApi = externalApiRepo.saveApiKey(userId, {
              name: payload.name,
              provider: payload.provider,
              api_key: payload.api_key,
              models: payload.models || [],
              selectedModels: payload.selectedModels || []
            });

            console.log('[LocalBackend] API key saved successfully:', {
              id: savedApi.id,
              provider: savedApi.provider,
              name: savedApi.name
            });

            // Update usage tracking
            this.updateApiModelUsage(userId);

            return {
              success: true,
              data: {
                _id: savedApi.id,
                name: savedApi.name,
                provider: savedApi.provider,
                api_key: savedApi.api_key,
                metadata: {
                  model_json: savedApi.models_json
                },
                is_active: savedApi.is_active === 1,
                created_at: savedApi.created_at,
                updated_at: savedApi.updated_at
              }
            };
          } catch (error: any) {
            console.error('[LocalBackend] Failed to save API key:', error);
            return {
              success: false,
              error: error.message || 'Failed to save API key'
            };
          }

        case 'update':
          // Update existing API key in local database
          console.log('[LocalBackend] Updating API key:', payload.apiId);
          try {
            const externalApiRepo = new ExternalApiRepository();
            const existing = externalApiRepo.getById(payload.apiId);
            if (!existing) {
              return { success: false, error: 'API key not found' };
            }

            // Limit enforcement removed for Nexus Unlimited

            const success = externalApiRepo.updateApiKey(payload.apiId, payload.updates);

            if (success) {
              const updated = externalApiRepo.getById(payload.apiId);

              // Update usage tracking
              if (updated) {
                this.updateApiModelUsage(updated.user_id);
              }

              return {
                success: true,
                data: updated ? {
                  _id: updated.id,
                  name: updated.name,
                  provider: updated.provider,
                  api_key: updated.api_key,
                  is_active: updated.is_active === 1,
                  metadata: {
                    model_json: updated.models_json
                  },
                  created_at: updated.created_at,
                  updated_at: updated.updated_at
                } : null
              };
            } else {
              return {
                success: false,
                error: 'API key not found or update failed'
              };
            }
          } catch (error: any) {
            console.error('[LocalBackend] Failed to update API key:', error);
            return {
              success: false,
              error: error.message || 'Failed to update API key'
            };
          }

        case 'delete':
          // Delete API key from local database
          console.log('[LocalBackend] Deleting API key:', payload.apiId);
          try {
            const externalApiRepo = new ExternalApiRepository();
            const existing = externalApiRepo.getById(payload.apiId);
            const userId = existing?.user_id;

            const success = externalApiRepo.deleteById(payload.apiId);

            if (success && userId) {
              this.updateApiModelUsage(userId);
            }

            return {
              success,
              error: success ? undefined : 'API key not found'
            };
          } catch (error: any) {
            console.error('[LocalBackend] Failed to delete API key:', error);
            return {
              success: false,
              error: error.message || 'Failed to delete API key'
            };
          }

        case 'toggle':
          // Toggle API key status in local database
          console.log('[LocalBackend] Toggling API key:', payload.apiId, payload.isActive);
          try {
            const externalApiRepo = new ExternalApiRepository();
            const success = externalApiRepo.toggleActive(payload.apiId, payload.isActive);

            if (success) {
              const updated = externalApiRepo.getById(payload.apiId);
              if (updated) {
                this.updateApiModelUsage(updated.user_id);
              }

              return {
                success: true,
                data: updated ? {
                  _id: updated.id,
                  name: updated.name,
                  provider: updated.provider,
                  api_key: updated.api_key,
                  is_active: updated.is_active === 1,
                  metadata: {
                    model_json: updated.models_json
                  },
                  created_at: updated.created_at,
                  updated_at: updated.updated_at
                } : null
              };
            } else {
              return {
                success: false,
                error: 'API key not found'
              };
            }
          } catch (error: any) {
            console.error('[LocalBackend] Failed to toggle API key:', error);
            return {
              success: false,
              error: error.message || 'Failed to toggle API key'
            };
          }

        case 'getSupportedProviders':
          // Get supported providers from cloud backend
          console.log('[LocalBackend] Getting supported providers from cloud backend');

          // Check if online
          if (!this.syncStatus.isOnline) {
            console.log('[LocalBackend] Backend appears offline, attempting connectivity check...');
            await this.checkOnlineStatus();
          }

          if (!this.syncStatus.isOnline) {
            console.error('[LocalBackend] ❌ Cannot fetch providers: Backend unreachable');
            return {
              success: false,
              error: `Backend unreachable. Please ensure your backend server is running at ${this.onlineBackendUrl}`,
              offline: true
            };
          }

          try {
            console.log('[LocalBackend] Calling /api/providers/supported');
            const result = await this.proxyToOnlineBackend(
              '/api/providers/supported',
              'GET',
              {},
              15000 // 15 seconds timeout
            );

            if (result.success) {
              console.log('[LocalBackend] ✅ Providers fetched successfully:', {
                count: result.data?.data?.count ?? result.data?.data?.providers?.length ?? 0
              });
            }

            return result;
          } catch (error: any) {
            console.error('[LocalBackend] Failed to fetch supported providers:', error);
            return {
              success: false,
              error: error.message || 'Failed to fetch supported providers'
            };
          }

        default:
          return { success: false, error: `Unknown external API operation: ${operation}` };
      }
    } catch (error: any) {
      console.error('[LocalBackend] External API error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Route models requests - CACHE + ONLINE
   */
  async handleModels(operation: string, payload: any): Promise<BackendResponse> {
    try {
      const db = DatabaseConnection.getConnection();

      switch (operation) {
        case 'listAvailable':
          // Try cache first, then online
          const cachedModels = db.prepare(`
            SELECT * FROM models_catalog_cache 
            WHERE is_active = 1 
            ORDER BY category, name
          `).all();

          // Also get models from external APIs
          const externalApiRepo = new ExternalApiRepository();
          // ✅ FIX: Use userId from payload or session
          const userId = payload.userId || 'desktop-user';
          const externalModels = externalApiRepo.getAllActiveModels(userId);

          // Format external API models to match catalog format
          const formattedExternalModels = externalModels.flatMap(api =>
            api.models.map((model: any) => ({
              model_id: `${api.provider}_${model.id}`,
              name: model.name || model.id,
              display_name: model.name || model.id,
              description: model.description || `${api.provider} model`,
              provider: api.provider,
              category: 'external_api',
              is_active: 1,
              raw_json: JSON.stringify(model)
            }))
          );

          const allModels = [...cachedModels, ...formattedExternalModels];

          if (allModels.length > 0) {
            console.log('[LocalBackend] Found models:', {
              cached: cachedModels.length,
              external: formattedExternalModels.length,
              total: allModels.length
            });
            return { success: true, data: allModels, source: 'cache' };
          }

          // If no cache and online, fetch from backend
          if (this.syncStatus.isOnline) {
            // DEPRECATED: /api/v1/available-models does not exist on server
            // return this.proxyToOnlineBackend('/api/v1/available-models', 'GET', payload);
            return { success: false, error: 'Cloud models endpoint deprecated' };
          }

          return { success: false, error: 'No models available offline' };

        case 'syncModels':
          if (!this.syncStatus.isOnline) {
            return { success: false, error: 'Internet connection required for sync' };
          }
          return this.syncModelsFromOnline();

        // ========== CATEGORIZED MODELS ==========

        case 'getPulledModels':
          // OFFLINE-READY: Get downloaded models from local DB
          const pulledModels = this.getPulledModelRepo().findAll();
          return {
            success: true,
            data: pulledModels,
            source: 'local',
            count: pulledModels.length
          };

        case 'getAvailableModels':
          // ONLINE ONLY: Get org purchased models (not downloaded)
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required to see available models',
              offline: true
            };
          }

          try {
            const pulledModelNames = this.getPulledModelRepo().findAll().map(m => m.name);
            const orgResponse = await this.proxyToOnlineBackend('/api/models/categorized', 'GET', {});

            if (orgResponse.success && orgResponse.data) {
              // Filter out already pulled models
              const availableModels = orgResponse.data.filter((model: any) =>
                !pulledModelNames.includes(model.name)
              );
              return {
                success: true,
                data: availableModels,
                source: 'online',
                count: availableModels.length
              };
            }
            return { success: false, error: 'Failed to fetch available models' };
          } catch (error: any) {
            return {
              success: false,
              error: 'Internet connection required to see available models',
              offline: true
            };
          }

        case 'getApiModels':
          // OFFLINE-FIRST: Combine local API keys with online data
          let localApiModels: any[] = [];
          try {
            const externalApiRepo = new ExternalApiRepository();
            // Using a more defensive approach to get the session
            const sm = SessionManager.getInstance();
            const currentSession = sm ? sm.getSession() : null;

            const userId = currentSession?.userId || 'desktop-user';
            const apis = externalApiRepo.getActiveByUser(userId);

            localApiModels = apis.flatMap(api => {
              const models = api.models_json ? JSON.parse(api.models_json) : [];
              return models.map((model: any) => ({
                id: model.id || `${api.provider}_${model.name}`,
                name: model.name || model.id,
                provider: api.provider,
                category: 'API',
                is_active: true
              }));
            });
          } catch (localError) {
            console.warn('[LocalBackend] Failed to load local API models:', localError);
          }

          // If offline, return local only
          if (!this.syncStatus.isOnline) {
            return {
              success: true,
              data: localApiModels,
              source: 'local',
              offline: true
            };
          }

          // Skip cloud call for external-apis/models as it doesn't exist on server
          try {
            console.log('[LocalBackend] ⏭️ Skipping /api/external-apis/models (endpoint removed from cloud)');
            const apiResponse: any = { success: false, error: 'Endpoint removed' };
            // Original call: const apiResponse = await this.proxyToOnlineBackend('/api/external-apis/models', 'GET', {});

            if (apiResponse.success && (apiResponse as any).data) {
              // Extract models from common response formats
              const cloudModels = Array.isArray(apiResponse.data) ? apiResponse.data : (apiResponse.data.models || []);

              // Map to standard format
              const formattedCloud = cloudModels.map((m: any) => ({
                id: m._id || m.id,
                name: m.name,
                provider: m.provider,
                category: m.category || 'API',
                is_active: m.is_active !== false
              }));

              // Merge (prefer cloud for updates, fallback to local IDs)
              const seenIds = new Set(formattedCloud.map((m: any) => m.id));
              const merged = [
                ...formattedCloud,
                ...localApiModels.filter(m => !seenIds.has(m.id))
              ];

              return {
                success: true,
                data: merged,
                source: 'online'
              };
            }

            // If cloud call returned success:false, fallback to local
            return {
              success: true,
              data: localApiModels,
              source: 'local'
            };
          } catch (error: any) {
            console.warn('[LocalBackend] Cloud getApiModels failed, using local data:', error);
            return {
              success: true,
              data: localApiModels,
              source: 'local'
            };
          }

        case 'getGlobalModels':
          // ONLINE ONLY: Get catalog models for purchase requests
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required to see global models',
              offline: true
            };
          }

          try {
            const page = payload.page || 1;
            const limit = payload.limit || 50;
            const catalogResponse = await this.proxyToOnlineBackend(
              `/api/models/catalog?page=${page}&limit=${limit}`,
              'GET',
              {}
            );
            return catalogResponse;
          } catch (error: any) {
            return {
              success: false,
              error: 'Internet connection required to see global models',
              offline: true
            };
          }

        case 'addPulledModel':
          // Add a downloaded model to local storage
          try {
            const modelData = payload.modelData;
            const modelId = this.getPulledModelRepo().create(modelData);
            console.log(`[LocalBackend] Pulled model added: ${modelData.name}`);
            return {
              success: true,
              data: { _id: modelId, ...modelData },
              source: 'local'
            };
          } catch (error: any) {
            return { success: false, error: error.message };
          }

        case 'removePulledModel':
          // Remove a downloaded model from local storage
          try {
            const modelName = payload.modelName;
            this.getPulledModelRepo().deleteByName(modelName, false);
            console.log(`[LocalBackend] Pulled model removed: ${modelName}`);
            return { success: true, source: 'local' };
          } catch (error: any) {
            return { success: false, error: error.message };
          }

        // ========== ADMIN MODEL OPERATIONS (SuperAdmin Panel) ==========

        case 'adminGetAllModels':
          // ONLINE ONLY: Get all models for admin panel
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required for admin panel',
              offline: true
            };
          }
          return this.proxyToOnlineBackend('/api/admin/models', 'GET', payload);

        case 'adminUpdateModel':
          // ONLINE ONLY: Update model
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required to update models',
              offline: true
            };
          }
          const updateId = payload.id;
          const updates = payload.updates;
          return this.proxyToOnlineBackend(`/api/admin/models/${updateId}`, 'PUT', updates);

        case 'adminCreateModel':
          // ONLINE ONLY: Create new model
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required to create models',
              offline: true
            };
          }
          return this.proxyToOnlineBackend('/api/admin/models', 'POST', payload.modelData);

        case 'adminDeleteModel':
          // ONLINE ONLY: Delete model
          if (!this.syncStatus.isOnline) {
            return {
              success: false,
              error: 'Internet connection required to delete models',
              offline: true
            };
          }
          const deleteId = payload.id;
          return this.proxyToOnlineBackend(`/api/admin/models/${deleteId}`, 'DELETE', {});

        case 'getCategorizedModelsUnified':
          // UNIFIED ENDPOINT: Get all categorized models (online + offline fallback)
          return this.getCategorizedModelsUnified();

        default:
          return { success: false, error: `Unknown models operation: ${operation}` };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get categorized models unified (online + offline)
   * Returns models in 4 categories matching frontend expectations:
   * - downloaded: Local pulled models (always available offline)
   * - availableToDownload: Org models not yet downloaded (online only)
   * - availableGlobal: Catalog models for purchase (online only)
   * - availableApi: External API models from user + admin APIs (online only)
   */
  private async getCategorizedModelsUnified(): Promise<BackendResponse> {
    try {
      const db = DatabaseConnection.getConnection();
      const modelScanner = ModelScanner.getInstance();
      const ollamaService = new OllamaService();

      // Get user profile from session first (most reliable)
      let userProfile: any = null;
      let organization: any = null;

      // ✅ FIX: Use properly imported SessionManager
      const sm = SessionManager.getInstance();
      const session = sm ? sm.getSession() : null;

      console.log('[LocalBackend] 🔍 Session check for models:', {
        hasSession: !!session,
        smExists: !!sm,
        userId: session?.userId,
        email: session?.email
      });

      if (session?.userId) {
        userProfile = {
          id: session.userId,
          email: session.email
        };
        console.log('[LocalBackend] ✅ Using session userId:', session.userId);
      } else if (this.storedAuthProfile?.user) {
        userProfile = this.storedAuthProfile.user;
      } else {
        // Fallback: Try to get from cache
        const cachedUser = db.prepare('SELECT * FROM user_profile_cache LIMIT 1').get() as any;
        if (cachedUser) {
          userProfile = {
            id: cachedUser.user_id,
            name: cachedUser.name,
            email: cachedUser.email,
            organization_id: cachedUser.organization_id
          };

          // Get organization
          if (cachedUser.organization_id) {
            const cachedOrg = db.prepare('SELECT * FROM organization_cache WHERE organization_id = ?')
              .get(cachedUser.organization_id) as any;
            if (cachedOrg) {
              organization = {
                id: cachedOrg.organization_id,
                name: cachedOrg.name,
                slug: cachedOrg.slug,
                status: cachedOrg.status,
                max_users: cachedOrg.max_users,
                subscription_plan: cachedOrg.subscription_plan,
                subscription_status: cachedOrg.subscription_status
              };
            }
          }
        }
      }

      // 1. PRIMARY: LLAMA-CPP MODELS (Scanned GGUF files)
      let downloaded: any[] = [];
      try {
        console.log('[LocalBackend] 🔍 Scanning for local GGUF models (Primary)...');
        const localGgufs = modelScanner.scan();
        downloaded = localGgufs.map(model => ({
          _id: `llama-cpp_${model.name}`,
          name: `llama-cpp_${model.name}`, // ✅ ADD PREFIX to name for routing
          modelPath: model.path, // Store actual path separately
          display_name: model.name,
          description: `Local GGUF model: ${model.details.family} (${model.details.parameter_size})`,
          size: `${(model.size / (1024 * 1024 * 1024)).toFixed(2)} GB`,
          category: model.details.family === 'coding' ? 'coding' : 'general',
          tags: [...model.details.families, model.details.quantization_level, 'llama-cpp'],
          is_pulled: true,
          provider: 'llama-cpp',
          performance_tier: model.size > 8 * 1024 * 1024 * 1024 ? 'powerful' : 'balanced',
          pricing_info: {
            limits: { max_requests_per_month: -1, max_concurrent_users: -1 },
            base_price: 0,
            per_user_price: 0,
            setup_fee: 0,
            billing_cycle: "free",
            features: []
          }
        }));
        console.log(`[LocalBackend] ✅ Found ${downloaded.length} GGUF models`);
      } catch (scanError) {
        console.warn('[LocalBackend] ⚠️ ModelScanner failed:', scanError);
      }

      // 2. SECONDARY: OLLAMA MODELS (If service is running)
      let availableToDownload: any[] = []; // We'll keep this name for frontend compatibility but use it for Ollama
      try {
        console.log('[LocalBackend] 🔍 Checking for Ollama models (Secondary)...');
        const isOllamaRunning = await ollamaService.isAvailable();
        if (isOllamaRunning) {
          const ollamaModels = await ollamaService.listModels();
          availableToDownload = ollamaModels.map(model => ({
            _id: `ollama_${model.name}`,
            name: `ollama_${model.name}`, // ✅ ADD PREFIX to name for routing
            display_name: model.name,
            description: `Ollama model: ${model.details?.parameter_size || 'unknown'}`,
            size: `${(model.size / (1024 * 1024 * 1024)).toFixed(2)} GB`,
            category: 'general',
            tags: model.details?.families || ['ollama'],
            provider: 'ollama',
            performance_tier: 'balanced',
            is_active: true
          }));
          console.log(`[LocalBackend] ✅ Found ${availableToDownload.length} Ollama models`);
        } else {
          console.log('[LocalBackend] ℹ️ Ollama not running, skipping secondary models');
        }
      } catch (ollamaError) {
        console.warn('[LocalBackend] ⚠️ Ollama detection failed:', ollamaError);
      }

      // 3. TERTIARY: API MODELS (Cloud/External)
      let availableApi: any[] = [];
      let availableGlobal: any[] = [];

      const localUserIdForApis = userProfile?.id || 'desktop-user';
      try {
        const externalApiRepo = new ExternalApiRepository();
        const localApiModels = externalApiRepo.getAllActiveModels(localUserIdForApis);

        availableApi = localApiModels.flatMap(api => {
          return (api.models || []).map((model: any) => ({
            _id: `api_${api.provider}_${model.id}`,
            name: `api_${api.provider}_${model.id}`, // ✅ ADD PREFIX to name for routing
            id: model.id,
            display_name: model.name || model.id,
            description: model.description || `Model from ${api.provider}`,
            provider: api.provider,
            category: 'external_api',
            performance_tier: 'powerful',
            context_window: model.contextWindow || model.context_length || 4096,
            size: 'Cloud',
            tags: [api.provider, 'external_api'],
            external_source: {
              type: 'user',
              provider: api.provider,
              api_key_id: `${api.provider}_key`
            }
          }));
        });
        console.log(`[LocalBackend] ✅ Loaded ${availableApi.length} API models`);
      } catch (apiError) {
        console.error('[LocalBackend] ❌ API model fetch failed:', apiError);
      }

      // 4. FALLBACK: Database pulled models (Historical/Migration)
      if (downloaded.length === 0) {
        try {
          const pulledModels = this.getPulledModelRepo().findAll();
          if (pulledModels.length > 0) {
            console.log('[LocalBackend] ℹ️ Falling back to DB pulled models...');
            downloaded = pulledModels.map((model: any) => ({
              ...model,
              is_pulled: true,
              provider: model.provider || 'llama-cpp'
            }));
          }
        } catch (dbError) {
          console.warn('[LocalBackend] ⚠️ PulledModelRepo failed:', dbError);
        }
      }

      // Build response matching frontend expectations
      const response: BackendResponse = {
        success: true,
        data: {
          downloaded,           // Section 1: Llama-cpp (GGUF)
          availableToDownload,  // Section 2: Ollama
          availableGlobal,      // Section 3: Global catalog (empty for now)
          availableApi          // Section 4: External APIs
        },
        user: {
          id: userProfile?.id || 'unknown',
          name: userProfile?.name || 'User',
          email: userProfile?.email || '',
          organization: organization
        },
        external_apis_summary: {
          total_external_models: availableApi.length,
          user_apis_models: availableApi.length,
          admin_apis_models: 0
        },
        source: 'local'
      };

      return response;
    } catch (error: any) {
      console.error('[LocalBackend] getCategorizedModelsUnified error:', error);

      // Fallback: Return only local models
      try {
        const pulledModels = this.getPulledModelRepo().findAll();
        return {
          success: true,
          data: {
            downloaded: pulledModels.map((model: any) => ({
              ...model,
              is_pulled: true,
              pricing_info: {
                limits: { max_requests_per_month: -1, max_concurrent_users: -1 },
                base_price: 0,
                per_user_price: 0,
                setup_fee: 0,
                billing_cycle: "free",
                features: []
              }
            })),
            availableToDownload: [],
            availableGlobal: [],
            availableApi: []
          },
          user: {
            id: 'unknown',
            name: 'User',
            email: '',
            organization: null
          },
          source: 'local',
          offline: true
        };
      } catch (fallbackError: any) {
        return {
          success: false,
          error: fallbackError.message,
          offline: true
        };
      }
    }
  }

  // ========================================
  // AUTHENTICATION HANDLERS
  // ========================================

  public async handleLogin(credentials: { email: string; password: string }): Promise<BackendResponse> {
    try {
      console.log('[LocalBackend] Login attempt for:', credentials.email);

      // Use current online status without re-checking
      if (this.syncStatus.isOnline) {
        console.log('[LocalBackend] Attempting online login...');
        const response = await this.proxyToOnlineBackend('/api/auth/login', 'POST', credentials);

        if (response.success && response.data) {
          console.log('[LocalBackend] Login successful, caching user profile...');

          // 🔍 DEBUG LOGS: Check exact response structure
          console.log('[LocalBackend] 📥 RAW LOGIN RESPONSE KEYS:', Object.keys(response.data));
          if (response.data.data) {
            console.log('[LocalBackend] 📥 NESTED DATA KEYS:', Object.keys(response.data.data));
          }

          const userData = response.data.user || response.data.data?.user || (response.data.data && !response.data.data.user ? response.data.data : response.data);
          const entitlements = response.data.entitlements || response.data.data?.entitlements || response.data.data?.plan?.entitlements;
          const subscriptionData = response.data.subscription || response.data.data?.subscription || response.data.data || response.data;

          console.log('[LocalBackend] 💎 EXTRACTED ENTITLEMENTS:', entitlements ? JSON.stringify(entitlements).substring(0, 100) + '...' : 'UNDEFINED');
          console.log('[LocalBackend] 👤 EXTRACTED USER DATA (ID):', userData?.user_id || userData?.id || userData?._id);

          // Extract authentication data properly
          const authenticationData = response.data.authentication || response.data.data?.authentication || response.data.data?.auth || {};
          const authData = {
            sessionToken: authenticationData.sessionToken || response.data.token || authenticationData.token,
            refreshToken: authenticationData.refreshToken || response.data.refreshToken,
            expiresAt: authenticationData.expiresAt || response.data.expiresAt
          };

          // Cache user profile with all pertinent data for later migration
          await this.cacheUserProfile(userData, subscriptionData, authData, entitlements);

          // 💎 Automatic Entitlement & License Storage during Login
          // Robust ID detection
          const finalUserId = userData?.user_id || userData?._id || userData?.id;

          if (finalUserId) {
            console.log('[LocalBackend] 💎 Storing subscription data & entitlements for user:', finalUserId);

            // 1. Store Entitlements in user_entitlements with complete data
            if (entitlements) {
              try {
                console.log('[LocalBackend] 💎 Processing entitlements data:', Object.keys(entitlements));
                const entitlementManager = EntitlementManager.getInstance();

                // Include plan data from subscription for complete entitlement record
                const planData = subscriptionData?.plan || {};
                const enrichedEntitlements = {
                  ...entitlements,
                  planId: planData.id,
                  planName: planData.name || planData.slug,
                  validUntil: entitlements.valid_until,
                  offlineAllowed: entitlements.offline_allowed || false
                };

                await entitlementManager.syncEntitlements(finalUserId, enrichedEntitlements);
                console.log('[LocalBackend] ✅ Complete entitlements data stored successfully');
              } catch (entError) {
                console.error('[LocalBackend] ❌ Failed to store entitlements during login:', entError);
                console.error('[LocalBackend] ❌ Entitlements object was:', entitlements);
              }
            } else {
              console.warn('[LocalBackend] ⚠️ No entitlements data found in login response');
            }

            // 2. Persist to subscription cache and license_details immediately
            try {
              const subRepo = SubscriptionRepositoryFactory.getInstance();

              // Store in cache table
              subRepo.saveSubscriptionCache({
                user_id: finalUserId,
                local_user_id: 'desktop-user',
                name: userData.name || 'User',
                email: userData.email,
                subscription_data: subscriptionData
              });

              // Migrate from cache to license_details immediately after caching
              // This ensures if onboarding is skipped/offline, the license is already there
              subRepo.migrateToLicenseDetails(finalUserId);
              console.log('[LocalBackend] ✅ Subscription & License persisted successfully');
            } catch (subError) {
              console.error('[LocalBackend] ❌ Failed to persist subscription/license during login:', subError);
            }
          }

          // Store the auth token for subsequent requests  
          const finalToken = authenticationData.sessionToken || response.data.token;
          if (finalToken) {
            this.storedAuthToken = finalToken;
            this.storedAuthProfile = response.data;
            console.log('[LocalBackend] 🔐 Auth token stored in LocalBackendManager');

            // ✅ FIX: Also persist token to SessionManager for app restart persistence
            try {
              const sessionManager = SessionManager.getInstance();
              sessionManager.saveSession({
                user: {
                  id: finalUserId,
                  email: userData.email,
                  name: userData.name || 'User',
                  role: userData.role,
                  organizationId: userData.organization_id || subscriptionData?.organization_id,
                  subscriptionStatus: subscriptionData?.status || subscriptionData?.subscription_status
                },
                authentication: {
                  accessToken: finalToken,
                  refreshToken: authData.refreshToken || '',
                  expiresAt: authData.expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
                }
              });
              console.log('[LocalBackend] 🔐 Session persisted to SessionManager for app restart');
            } catch (sessionError) {
              console.error('[LocalBackend] ❌ Failed to persist session to SessionManager:', sessionError);
            }

            // 🚀 Trigger background one-by-one full sync to ensure DB is perfect
            // This fulfills the "one by one" fetch request for a better flow
            this.syncAllUserData(finalUserId || userData?.id).catch(err => {
              console.warn('[LocalBackend] Background session sync failed:', err);
            });
          }

          return response;
        } else {
          console.error('[LocalBackend] Online login failed:', response.error);
          return response;
        }
      }

      // If offline, check cached credentials
      console.log('[LocalBackend] Offline - checking for cached profile...');
      const cachedProfile = await this.getCachedUserByEmail(credentials.email);
      if (cachedProfile) {
        console.log('[LocalBackend] Using cached profile for offline login');
        this.setCurrentUser(cachedProfile);
        return {
          success: true,
          data: cachedProfile,
          source: 'cache'
        };
      }

      // No cached profile and no internet connection
      const errorMsg = !this.syncStatus.isOnline
        ? '❌ No Internet Connection\n\nYou need an active internet connection to authenticate for the first time. Please check your connection and try again.'
        : 'Login failed. Please check your credentials.';

      console.error('[LocalBackend] Login failed:', errorMsg);
      return {
        success: false,
        error: errorMsg
      };

    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private async handleLogout(): Promise<BackendResponse> {
    try {
      // Clear current user context
      this.setCurrentUser(null);

      // If online, notify backend
      if (this.syncStatus.isOnline) {
        await this.proxyToOnlineBackend('/api/auth/logout', 'POST', {});
      }

      return { success: true, source: 'local' };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private async handleRegister(userData: any): Promise<BackendResponse> {
    // Registration always requires online backend
    if (!this.syncStatus.isOnline) {
      return {
        success: false,
        error: 'Internet connection required for registration'
      };
    }

    return this.proxyToOnlineBackend('/api/auth/register', 'POST', userData);
  }

  private async getCurrentUser(): Promise<BackendResponse> {
    try {
      const db = DatabaseConnection.getConnection();
      const cachedUser = db.prepare(`
        SELECT * FROM user_profile_cache 
        ORDER BY synced_at DESC 
        LIMIT 1
      `).get();

      if (cachedUser) {
        return { success: true, data: cachedUser, source: 'cache' };
      }

      return { success: false, error: 'No user session found' };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  // ========================================
  // UTILITY METHODS
  // ========================================

  private async proxyToOnlineBackend(endpoint: string, method: string, payload: any, customTimeout?: number): Promise<BackendResponse> {
    try {
      const url = `${this.onlineBackendUrl}${endpoint}`;

      // ✅ Dynamic timeout based on endpoint type
      // Chat completions can take longer (60s), API validation (30s), others remain at 10s
      let timeout = customTimeout || 10000;
      if (endpoint.includes('/chat/completions')) {
        timeout = 60000; // 60 seconds for LLM chat responses
      } else if (endpoint.includes('/external-apis/validate') || endpoint.includes('/external-apis')) {
        timeout = 30000; // 30 seconds for API validation
      }

      // Setup timeout using AbortController
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        console.warn(`[LocalBackend] Request timeout after ${timeout}ms for ${endpoint}`);
        controller.abort();
      }, timeout);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // ✅ ALWAYS get the latest token from stored auth token
      if (this.storedAuthToken) {
        headers['Authorization'] = `Bearer ${this.storedAuthToken}`;
        console.log('[LocalBackend] 🔐 Auth token attached to request.');
      } else {
        console.warn('[LocalBackend] ⚠️ No auth token found. Request will be unauthenticated.');
      }

      const options: RequestInit = {
        method: method.toUpperCase(),
        headers,
        signal: controller.signal
      };

      if (method.toUpperCase() !== 'GET' && payload) {
        options.body = JSON.stringify(payload);
      }

      const response = await fetch(url, options);
      clearTimeout(timeoutId);

      // Handle token expiry and unauthorized access
      if (response.status === 401 || response.status === 403) {
        console.warn('[LocalBackend] Token expired or unauthorized, clearing auth data');
        await this.handleTokenExpiry();
        return {
          success: false,
          error: 'Session expired. Please login again.',
          requiresReauth: true
        };
      }

      const data = await response.json() as any;

      if (response.ok) {
        console.log('[LocalBackend] ✅ Successful response from cloud backend:', {
          endpoint,
          statusCode: response.status,
          dataKeys: Object.keys(data),
          dataPreview: JSON.stringify(data).substring(0, 200)
        });
        return { success: true, data, source: 'online' };
      } else {
        console.error('[LocalBackend] ❌ Cloud backend error response:', {
          endpoint,
          statusCode: response.status,
          statusText: response.statusText,
          errorData: data,
          fullResponse: JSON.stringify(data).substring(0, 500)
        });

        // Ensure error is always a string to avoid [object Object] in frontend
        let errorMessage = 'Request failed';
        if (data?.error) {
          if (typeof data.error === 'string') {
            errorMessage = data.error;
          } else if (typeof data.error === 'object') {
            errorMessage = data.error.message || data.error.error || JSON.stringify(data.error);
          }
        } else if (data?.message) {
          errorMessage = data.message;
        } else {
          errorMessage = `Request failed: ${response.status}`;
        }

        return { success: false, error: errorMessage };
      }
    } catch (error: any) {
      console.error(`[LocalBackend] Backend request failed for ${endpoint}:`, error);

      // Provide user-friendly error messages
      const userFriendlyError = this.getUserFriendlyErrorMessage(error, endpoint);
      return { success: false, error: userFriendlyError };
    }
  }

  private async cacheUserProfile(userData: any, subscriptionData: any = null, authData: any = null, entitlements: any = null): Promise<void> {
    try {
      // Validate required fields and provide defaults for undefined values
      if (!userData) {
        console.warn('[LocalBackend] No user data provided for caching');
        return;
      }

      console.log('[LocalBackend] Caching user profile, raw data:', userData);

      // Extract IDs with robust fallbacks
      const cloudUserId = userData.user_id || userData._id || userData.id || null;
      const localUserId = userData.local_user_id || 'desktop-user';
      const cacheId = cloudUserId || uuidv4();

      // Extract other fields with fallbacks
      const name = userData.name || userData.username || 'Unknown User';
      const email = userData.email || 'unknown@example.com';
      const role = userData.role || 'user';
      const status = userData.status || 'active';
      const createdAt = userData.created_at || Date.now();

      // Prepare Parameters for the actual schema in 003_user_tables_updates.sql
      // Column order: id, local_user_id, cloud_user_id, name, email, role, status, subscription_data, authentication_data, entitlements_data, created_at, updated_at
      const params = [
        cacheId,                              // id
        localUserId,                          // local_user_id
        cloudUserId,                          // cloud_user_id
        name,                                 // name
        email,                                // email
        role,                                 // role
        status,                               // status
        subscriptionData ? JSON.stringify(subscriptionData) : null,  // subscription_data
        authData ? JSON.stringify(authData) : null,                  // authentication_data
        entitlements ? JSON.stringify(entitlements) : null,          // entitlements_data
        createdAt,                            // created_at
        Date.now()                            // updated_at
      ];

      console.log('[LocalBackend] SQL parameters for cache:', {
        id: params[0],
        cloudUserId: params[2],
        email: params[4]
      });

      const db = DatabaseConnection.getConnection();

      // Clear existing cache for this email to avoid duplicate entries
      try {
        db.prepare('DELETE FROM user_profile_cache WHERE email = ?').run(email);
      } catch (e) {
        console.warn('[LocalBackend] Failed to clear old cache:', e);
      }

      db.prepare(`
        INSERT OR REPLACE INTO user_profile_cache 
        (id, local_user_id, cloud_user_id, name, email, role, status, subscription_data, authentication_data, entitlements_data, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(...params);

      console.log('[LocalBackend] User profile cached successfully (Migration 003 Compatible)');
    } catch (error) {
      console.error('[LocalBackend] Failed to cache user profile:', error);
      throw error;
    }
  }

  private async getCachedUserByEmail(email: string): Promise<any> {
    try {
      const db = DatabaseConnection.getConnection();
      return db.prepare(`
        SELECT * FROM user_profile_cache 
        WHERE email = ? 
        ORDER BY synced_at DESC 
        LIMIT 1
      `).get(email);
    } catch (error) {
      console.error('[LocalBackend] Failed to get cached user:', error);
      return null;
    }
  }

  private setCurrentUser(user: any): void {
    // Store current user in memory for session management
    (this as any).currentUser = user;
  }

  private handleLocalExternalApis(operation: string, payload: any): BackendResponse {
    // Implement local external API management
    // This would handle locally stored API keys
    return { success: false, error: 'Local external API management not implemented' };
  }

  private async syncModelsFromOnline(): Promise<BackendResponse> {
    // Implement model catalog sync from online backend
    return { success: false, error: 'Model sync not implemented' };
  }

  /**
   * Get sync status
   */


  /**
   * Route files requests - LOCAL STORAGE
   */
  async handleFiles(operation: string, payload: any): Promise<BackendResponse> {
    try {
      const db = DatabaseConnection.getConnection();

      switch (operation) {
        case 'upload':
          const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          db.prepare(`
            INSERT INTO file_meta 
            (file_id, user_id, conversation_id, filename, content_type, size_bytes, local_path, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            fileId,
            payload.user_id || 'default-user',
            payload.conversation_id,
            payload.filename,
            payload.content_type,
            payload.size_bytes,
            payload.local_path,
            payload.created_at
          );

          const newFile = db.prepare('SELECT * FROM file_meta WHERE file_id = ?').get(fileId);
          return { success: true, data: newFile, source: 'local' };

        case 'list':
          let query = 'SELECT * FROM file_meta WHERE user_id = ?';
          let params = [payload.userId];

          if (payload.conversationId) {
            query += ' AND conversation_id = ?';
            params.push(payload.conversationId);
          }

          query += ' ORDER BY created_at DESC';
          const files = db.prepare(query).all(...params);
          return { success: true, data: files, source: 'local' };

        case 'get':
          const file = db.prepare('SELECT * FROM file_meta WHERE file_id = ?').get(payload.fileId);
          if (!file) {
            return { success: false, error: 'File not found' };
          }
          return { success: true, data: file, source: 'local' };

        case 'delete':
          db.prepare('DELETE FROM file_meta WHERE file_id = ?').run(payload.fileId);
          return { success: true, source: 'local' };

        default:
          return { success: false, error: `Unknown files operation: ${operation}` };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Route settings requests - LOCAL STORAGE
   */
  async handleSettings(operation: string, payload: any): Promise<BackendResponse> {
    try {
      const db = DatabaseConnection.getConnection();

      switch (operation) {
        case 'get':
          const settings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(payload.userId);
          if (!settings) {
            // Create default settings
            const defaultSettings = {
              user_id: payload.userId,
              theme: 'dark',
              default_model: 'Choose Model',
              language: 'en',
              font_size: 'medium',
              auto_save_chat: 1,
              show_word_count: 0,
              created_at: Date.now(),
              updated_at: Date.now()
            };

            db.prepare(`
              INSERT INTO user_settings 
              (user_id, theme, default_model, language, font_size, auto_save_chat, show_word_count, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              defaultSettings.user_id,
              defaultSettings.theme,
              defaultSettings.default_model,
              defaultSettings.language,
              defaultSettings.font_size,
              defaultSettings.auto_save_chat,
              defaultSettings.show_word_count,
              defaultSettings.created_at,
              defaultSettings.updated_at
            );

            return { success: true, data: defaultSettings, source: 'local' };
          }
          return { success: true, data: settings, source: 'local' };

        case 'update':
          const updateFields = [];
          const updateValues = [];

          Object.keys(payload.settings).forEach(key => {
            if (key !== 'user_id' && key !== 'created_at') {
              updateFields.push(`${key} = ?`);
              updateValues.push(payload.settings[key]);
            }
          });

          updateFields.push('updated_at = ?');
          updateValues.push(Date.now());
          updateValues.push(payload.userId);

          db.prepare(`
            UPDATE user_settings 
            SET ${updateFields.join(', ')} 
            WHERE user_id = ?
          `).run(...updateValues);

          const updatedSettings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(payload.userId);
          return { success: true, data: updatedSettings, source: 'local' };

        case 'reset':
          db.prepare(`
            UPDATE user_settings 
            SET theme = 'dark', default_model = 'Choose Model', language = 'en', 
                font_size = 'medium', auto_save_chat = 1, show_word_count = 0, updated_at = ?
            WHERE user_id = ?
          `).run(Date.now(), payload.userId);

          const resetSettings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(payload.userId);
          return { success: true, data: resetSettings, source: 'local' };

        default:
          return { success: false, error: `Unknown settings operation: ${operation}` };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Force connectivity check
   */
  async forceConnectivityCheck(): Promise<boolean> {
    return this.checkOnlineStatus();
  }

  // ========================================
  // DATA SYNCHRONIZATION METHODS
  // ========================================

  /**
   * One-by-one data fetch and store for full session consistency
   * Useful when clicking "Proceed to Chat" to ensure everything is in the DB
   */
  async syncAllUserData(userId: string): Promise<boolean> {
    try {
      console.log(`[LocalBackend] 🔄 Starting one-by-one data sync for user: ${userId}`);

      if (!this.syncStatus.isOnline) {
        console.warn('[LocalBackend] ⚠️ Sync requested while offline. Skipping.');
        return false;
      }

      const db = DatabaseConnection.getConnection();

      // Step 1: Fetch Profile (SKIPPED - /api/auth/me REMOVED)
      console.log('[LocalBackend] 1/3 (Skipping fetch profile - endpoint removed)');
      /*
      const profileResp = await this.proxyToOnlineBackend('/api/auth/me', 'GET', null);
      if (profileResp.success && profileResp.data) {
        // ... storage logic ...
      }
      */

      // Step 2: Fetch Subscription/Plan
      console.log('[LocalBackend] 2/3 Fetching subscription status from /api/payments/subscription-status...');
      const subResp = await this.proxyToOnlineBackend('/api/payments/subscription-status', 'GET', null);
      if (subResp.success && subResp.data) {
        const subJson = JSON.stringify(subResp.data);
        db.prepare(`UPDATE user_profile_cache SET subscription_data = ?, updated_at = ? WHERE cloud_user_id = ? OR id = ?`)
          .run(subJson, Date.now(), userId, userId);
        console.log('[LocalBackend] ✅ Subscription data updated in cache');
      }

      // Step 3: Fetch Entitlements
      console.log('[LocalBackend] 3/3 Syncing entitlements...');
      try {
        const entitlementManager = EntitlementManager.getInstance();
        // This method already handles storage in user_entitlements table
        const entSynced = await entitlementManager.performSync(userId, this.storedAuthToken || '');
        if (entSynced) {
          console.log('[LocalBackend] ✅ Entitlements fully synced and stored in permanent table');
        }
      } catch (entErr) {
        console.error('[LocalBackend] ❌ Entitlement sync failed during full sync:', entErr);
      }

      console.log('[LocalBackend] 🎉 One-by-one sync completed successfully');
      return true;
    } catch (error) {
      console.error('[LocalBackend] ❌ Error during syncAllUserData:', error);
      return false;
    }
  }

  /**
   * Main sync method - called on every login to check and sync data
   */
  async performFullSync(userId: string, organizationId?: string): Promise<SyncResult> {
    const startTime = Date.now();
    console.log('[LocalBackend] Starting full sync for user:', userId);

    try {
      // Check if we're online
      if (!this.syncStatus.isOnline) {
        console.log('[LocalBackend] Offline - skipping sync');
        return {
          success: false,
          error: 'Offline - sync skipped',
          itemsSynced: 0,
          itemsFailed: 0,
          duration: Date.now() - startTime
        };
      }

      // Get current versions from local database
      const currentVersions = await this.getCurrentSyncVersions();
      console.log('[LocalBackend] Current versions:', currentVersions);

      // Check for updates on server
      const updateCheck = await this.checkForUpdates(userId, organizationId, currentVersions);

      if (!updateCheck.hasUpdates) {
        console.log('[LocalBackend] No updates available - already in sync');
        await this.logSyncOperation('full_sync', 'completed', 0, 0, Date.now() - startTime);
        return {
          success: true,
          itemsSynced: 0,
          itemsFailed: 0,
          duration: Date.now() - startTime,
          noUpdates: true // Flag to indicate no updates were needed
        };
      }

      console.log('[LocalBackend] Updates available:', updateCheck.changedItems);

      // Fetch and store updates
      const syncResult = await this.fetchAndStoreUpdates(userId, organizationId, updateCheck.changedItems);

      await this.logSyncOperation('full_sync', 'completed', syncResult.itemsSynced, syncResult.itemsFailed, Date.now() - startTime);

      return {
        success: true,
        itemsSynced: syncResult.itemsSynced,
        itemsFailed: syncResult.itemsFailed,
        duration: Date.now() - startTime,
        updatedItems: updateCheck.changedItems
      };

    } catch (error: any) {
      console.error('[LocalBackend] Sync failed:', error);
      await this.logSyncOperation('full_sync', 'failed', 0, 1, Date.now() - startTime, error.message);

      return {
        success: false,
        error: error.message,
        itemsSynced: 0,
        itemsFailed: 1,
        duration: Date.now() - startTime
      };
    }
  }

  /**
   * Get current sync versions from local database
   */
  private async getCurrentSyncVersions(): Promise<SyncVersions> {
    try {
      const db = DatabaseConnection.getConnection();
      const versions: SyncVersions = {};

      const syncData = db.prepare(`
        SELECT key, version FROM sync_metadata 
        WHERE key IN ('organization', 'branding', 'models', 'license')
      `).all();

      for (const row of syncData) {
        versions[row.key] = row.version;
      }

      return versions;
    } catch (error) {
      console.error('[LocalBackend] Failed to get current versions:', error);
      return {};
    }
  }

  /**
   * Check for updates on remote server
   */
  private async checkForUpdates(userId: string, organizationId: string | undefined, versions: SyncVersions): Promise<UpdateCheckResult> {
    try {
      if (!organizationId) {
        // Try to get organizationId from cached user profile
        const currentUserData = await this.getCurrentUser();
        const cachedUser = await this.getCachedUserByEmail(currentUserData?.data?.email || '');
        organizationId = cachedUser?.organization_id;
      }

      if (!organizationId) {
        throw new Error('No organization ID available for sync');
      }

      const response = await this.proxyToOnlineBackend('/api/sync/check-updates', 'POST', {
        userId,
        organizationId,
        versions
      });

      if (!response.success) {
        throw new Error(response.error || 'Failed to check updates');
      }

      return response.data;
    } catch (error: any) {
      console.error('[LocalBackend] Failed to check updates:', error);
      throw error;
    }
  }

  /**
   * Fetch and store updates from server
   */
  private async fetchAndStoreUpdates(userId: string, organizationId: string | undefined, updateIds: string[]): Promise<SyncResult> {
    try {
      if (!organizationId) {
        const currentUserData = await this.getCurrentUser();
        const cachedUser = await this.getCachedUserByEmail(currentUserData?.data?.email || '');
        organizationId = cachedUser?.organization_id;
      }

      if (!organizationId) {
        throw new Error('No organization ID available for sync');
      }

      // Fetch updates from server
      const response = await this.proxyToOnlineBackend('/api/sync/fetch-updates', 'POST', {
        userId,
        organizationId,
        updateIds
      });

      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch updates');
      }

      const updates = response.data;

      // 🔍 DEBUG: Print raw data before extraction
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('[LocalBackendManager] 📥 RAW FULL SYNC UPDATES FROM SERVER:');
      console.log(JSON.stringify(updates, null, 2));
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      let itemsSynced = 0;
      let itemsFailed = 0;

      // Store each type of update
      for (const updateType of updateIds) {
        try {
          switch (updateType) {
            case 'organization':
              if (updates.organization) {
                await this.storeOrganizationUpdate(updates.organization);
                itemsSynced++;
              }
              break;

            case 'branding':
              if (updates.branding) {
                await this.storeBrandingUpdate(updates.branding);
                itemsSynced++;
              }
              break;

            case 'models':
              if (updates.models && Array.isArray(updates.models)) {
                await this.storeModelsUpdate(updates.models);
                itemsSynced++;
              }
              break;

            case 'license':
              if (updates.license) {
                await this.storeLicenseUpdate(updates.license);
                itemsSynced++;
              }
              break;

            default:
              console.warn('[LocalBackend] Unknown update type:', updateType);
          }
        } catch (error) {
          console.error(`[LocalBackend] Failed to store ${updateType} update:`, error);
          itemsFailed++;
        }
      }

      return {
        success: true,
        itemsSynced,
        itemsFailed,
        duration: 0 // Duration will be calculated in the calling method
      };
    } catch (error: any) {
      console.error('[LocalBackend] Failed to fetch and store updates:', error);
      throw error;
    }
  }

  /**
   * Store organization update
   */
  private async storeOrganizationUpdate(orgData: any): Promise<void> {
    const db = DatabaseConnection.getConnection();
    const now = Date.now();

    db.prepare(`
      INSERT OR REPLACE INTO organization_cache 
      (organization_id, name, slug, status, max_users, subscription_plan, subscription_status, synced_at, version, raw_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orgData._id || orgData.id,
      orgData.name,
      orgData.slug,
      orgData.status || 'active',
      orgData.settings?.max_users || 10,
      orgData.subscription?.plan || 'free',
      orgData.subscription?.status || 'active',
      now,
      new Date(orgData.updated_at).getTime(),
      JSON.stringify(orgData)
    );

    // Update sync metadata
    db.prepare(`UPDATE sync_metadata SET version = ?, synced_at = ? WHERE key = 'organization'`)
      .run(new Date(orgData.updated_at).getTime(), now);

    console.log('[LocalBackend] Organization data updated');
  }

  /**
   * Store branding update
   */
  private async storeBrandingUpdate(brandingData: any): Promise<void> {
    const db = DatabaseConnection.getConnection();
    const now = Date.now();

    db.prepare(`
      INSERT OR REPLACE INTO branding_cache 
      (organization_id, title_name, logo_name, primary_color, button_text_color, favicon_url, logo_url, synced_at, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      brandingData.organization_id,
      brandingData.titleName || 'NexusApp',
      brandingData.logoName || 'nexus-logo.png',
      brandingData.primaryColor || '#61dafbaa',
      brandingData.buttonTextColor || '#ffffff',
      brandingData.faviconUrl,
      brandingData.logoUrl,
      now,
      new Date(brandingData.updated_at).getTime()
    );

    // Update sync metadata
    db.prepare(`UPDATE sync_metadata SET version = ?, synced_at = ? WHERE key = 'branding'`)
      .run(new Date(brandingData.updated_at).getTime(), now);

    console.log('[LocalBackend] Branding data updated');
  }

  /**
   * Store models update
   */
  private async storeModelsUpdate(modelsData: any[]): Promise<void> {
    const db = DatabaseConnection.getConnection();
    const now = Date.now();

    // Clear existing models
    db.prepare(`DELETE FROM models_catalog_cache`).run();

    // Insert new models
    const insertStmt = db.prepare(`
      INSERT INTO models_catalog_cache 
      (model_id, name, display_name, description, size, category, provider, is_active, is_allowed_for_org, pricing_base, synced_at, version, raw_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let latestVersion = 0;
    for (const model of modelsData) {
      const modelVersion = new Date(model.updated_at).getTime();
      if (modelVersion > latestVersion) {
        latestVersion = modelVersion;
      }

      insertStmt.run(
        model._id || model.id,
        model.name,
        model.display_name || model.name,
        model.description,
        model.size,
        model.category || 'general',
        model.provider || 'ollama',
        model.is_active ? 1 : 0,
        model.is_allowed_for_org ? 1 : 0,
        model.pricing?.base || 0,
        now,
        modelVersion,
        JSON.stringify(model)
      );
    }

    // Update sync metadata
    db.prepare(`UPDATE sync_metadata SET version = ?, synced_at = ? WHERE key = 'models'`)
      .run(latestVersion, now);

    console.log(`[LocalBackend] ${modelsData.length} models updated`);
  }

  /**
   * Store license update
   */
  private async storeLicenseUpdate(licenseData: any): Promise<void> {
    const db = DatabaseConnection.getConnection();
    const now = Date.now();

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('[LocalBackend] 📥 STORING LICENSE UPDATE:');
    console.log(JSON.stringify(licenseData, null, 2));
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    db.prepare(`
      INSERT OR REPLACE INTO license_cache 
      (user_id, organization_id, subscription_plan, subscription_status, trial_ends_at, features_json, limits_json, expires_at, synced_at, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      licenseData.user_id,
      licenseData.organization_id,
      licenseData.subscription_plan || 'free',
      licenseData.subscription_status || 'active',
      licenseData.trial_ends_at,
      JSON.stringify(licenseData.features || {}),
      JSON.stringify(licenseData.limits || {}),
      licenseData.expires_at || licenseData.next_billing_date,
      now,
      now // Use current time as version for license
    );

    // Update sync metadata
    db.prepare(`UPDATE sync_metadata SET version = ?, synced_at = ? WHERE key = 'license'`)
      .run(now, now);

    // ---------------------------------------------------------
    // SINGLE SOURCE OF TRUTH: Update license_details and user_entitlements
    // ---------------------------------------------------------
    try {
      const { SubscriptionRepository } = require('../database/repositories/SubscriptionRepository');
      const subscriptionRepo = SubscriptionRepository.getInstance();

      // Use the same logic as EntitlementManager to find the entitlements hunk
      const entitlements = licenseData.entitlements || {
        capabilities: licenseData.features || licenseData.capabilities || {},
        limits: licenseData.limits || {},
        resources: licenseData.resources || {},
        deployment: licenseData.deployment || {},
        support: licenseData.support || {}
      };

      console.log(`[LocalBackend] 💾 Updating SubscriptionRepository for user: ${licenseData.user_id}`);

      subscriptionRepo.updateEntitlements(licenseData.user_id, entitlements, {
        plan_id: licenseData.plan_id || licenseData.subscription_plan,
        plan_name: licenseData.plan_name || licenseData.subscription_plan,
        plan_display_name: licenseData.plan_display_name || licenseData.subscription_plan,
        validUntil: licenseData.expires_at || licenseData.next_billing_date,
        features: Object.keys(licenseData.features || licenseData.capabilities || {})
      });

      console.log('[LocalBackend] ✅ Primary license tables updated via SubscriptionRepository');
    } catch (repoError) {
      console.error('[LocalBackend] ❌ Failed to update primary license tables:', repoError);
    }

    console.log('[LocalBackend] License data updated');
  }

  /**
   * Log sync operation for debugging and monitoring
   */
  private async logSyncOperation(syncType: string, status: string, itemsSynced: number, itemsFailed: number, duration: number, errorMessage?: string): Promise<void> {
    try {
      const db = DatabaseConnection.getConnection();

      db.prepare(`
        INSERT INTO sync_log 
        (sync_type, status, items_synced, items_failed, error_message, started_at, completed_at, duration_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        syncType,
        status,
        itemsSynced,
        itemsFailed,
        errorMessage || null,  // Convert undefined to null for SQL.js
        Date.now() - duration,
        Date.now(),
        duration
      );
    } catch (error) {
      console.error('[LocalBackend] Failed to log sync operation:', error);
    }
  }

  /**
   * Get sync status for UI display
   */
  async getSyncStatus(): Promise<SyncStatus> {
    try {
      const db = DatabaseConnection.getConnection();

      // Perform fresh connectivity check to get current online status
      const isCurrentlyOnline = await this.checkOnlineStatus();

      // Get last sync log
      const lastSync = db.prepare(`
        SELECT * FROM sync_log 
        WHERE sync_type = 'full_sync' 
        ORDER BY started_at DESC 
        LIMIT 1
      `).get();

      // Get sync metadata
      const syncData = db.prepare(`
        SELECT key, version, synced_at FROM sync_metadata
      `).all();

      const versions: any = {};
      for (const row of syncData) {
        versions[row.key] = {
          version: row.version,
          synced_at: row.synced_at
        };
      }

      return {
        lastSyncAt: lastSync?.completed_at || null,
        lastSyncStatus: lastSync?.status || null,
        lastSyncDuration: lastSync?.duration_ms || null,
        itemsSynced: lastSync?.items_synced || 0,
        itemsFailed: lastSync?.items_failed || 0,
        versions,
        isOnline: isCurrentlyOnline, // Use fresh check instead of cached value
        lastSync: lastSync?.completed_at || 0,
        pendingOperations: 0,
        syncInProgress: false
      };
    } catch (error) {
      console.error('[LocalBackend] Failed to get sync status:', error);
      // Even on error, try to check online status
      const isOnline = await this.checkOnlineStatus().catch(() => false);

      return {
        lastSyncAt: null,
        lastSyncStatus: null,
        lastSyncDuration: null,
        itemsSynced: 0,
        itemsFailed: 0,
        versions: {},
        isOnline: isOnline,
        lastSync: 0,
        pendingOperations: 0,
        syncInProgress: false
      };
    }
  }

  /**
   * ========================================
   * API KEYS METHODS
   * ========================================
   * Fetch and decrypt API keys for use in API calls
   */

  /**
   * Get API key for a specific provider
   * Fetches from database and returns decrypted key
   * 
   * @param userId User ID
   * @param provider Provider name (google, openai, groq, anthropic, cohere)
   * @returns Object with success status and decrypted key
   */
  async getApiKeyForProvider(provider: string, userId: string = 'desktop-user'): Promise<{ success: boolean; data?: string; error?: string }> {
    try {
      console.log(`[LocalBackend] 🔑 Fetching API key for provider: ${provider} for user: ${userId}`);

      if (!provider || typeof provider !== 'string') {
        return { success: false, error: 'Provider must be a non-empty string' };
      }

      // Query database for active API key by provider
      const externalApiRepo = new ExternalApiRepository();
      const localUserId = userId;

      // Get the external API record for this provider
      const apiRecord = externalApiRepo.getActiveKeyByProvider(localUserId, provider);

      if (!apiRecord) {
        console.log(`[LocalBackend] ⚠️ No active API key found for provider: ${provider}`);
        return {
          success: false,
          error: `No API key configured for provider: ${provider}. Please add it in Settings.`
        };
      }

      // The key should already be decrypted by the repository if encryption is enabled
      const decryptedKey = apiRecord.api_key;

      if (!decryptedKey) {
        return {
          success: false,
          error: `Failed to decrypt API key for provider: ${provider}`
        };
      }

      console.log(`[LocalBackend] ✅ API key fetched for provider: ${provider}, key length: ${decryptedKey.length}`);
      return { success: true, data: decryptedKey };
    } catch (error: any) {
      console.error(`[LocalBackend] ❌ Error fetching API key for ${provider}:`, error);
      return {
        success: false,
        error: error.message || 'Failed to fetch API key'
      };
    }
  }

  /**
   * Get all active API keys (for all providers)
   * 
   * @param userId User ID
   * @returns Array of {provider, key} objects
   */
  async getAllActiveApiKeys(userId: string = 'desktop-user'): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
      console.log(`[LocalBackend] 🔑 Fetching all active API keys for user: ${userId}`);

      const externalApiRepo = new ExternalApiRepository();
      const localUserId = userId;

      // Get all active API records
      const allApiRecords = externalApiRepo.getAllByUser(localUserId);

      // Transform to array of {provider, key} pairs
      const activeKeys = allApiRecords
        .filter(record => record.is_active === 1 && record.api_key)
        .map(record => ({
          provider: record.provider,
          key: record.api_key,
          name: record.name
        }));

      console.log(`[LocalBackend] ✅ Fetched ${activeKeys.length} active API keys`);
      return { success: true, data: activeKeys };
    } catch (error: any) {
      console.error('[LocalBackend] ❌ Error fetching all API keys:', error);
      return {
        success: false,
        data: [],
        error: error.message || 'Failed to fetch API keys'
      };
    }
  }

  /**
   * Get a specific API key by ID
   * 
   * @param keyId Key ID from database
   * @returns Decrypted API key
   */
  async getApiKeyById(keyId: string): Promise<{ success: boolean; data?: string; error?: string }> {
    try {
      console.log(`[LocalBackend] 🔑 Fetching API key by ID: ${keyId}`);

      if (!keyId || typeof keyId !== 'string') {
        return { success: false, error: 'Key ID must be a non-empty string' };
      }

      const externalApiRepo = new ExternalApiRepository();

      // Parse ID and use getById method to fetch the full API record
      const numId = parseInt(keyId, 10);
      const record = externalApiRepo.getById(numId.toString());

      if (!record || !record.api_key) {
        console.log(`[LocalBackend] ⚠️ No API key found for ID: ${keyId}`);
        return {
          success: false,
          error: `API key not found for ID: ${keyId}`
        };
      }

      console.log(`[LocalBackend] ✅ API key fetched for ID: ${keyId}`);
      return { success: true, data: record.api_key };
    } catch (error: any) {
      console.error(`[LocalBackend] ❌ Error fetching API key by ID:`, error);
      return {
        success: false,
        error: error.message || 'Failed to fetch API key'
      };
    }
  }

  /**
   * Handle token expiry - clear auth data and notify frontend
   */
  /**
   * Recalculate and update the API model usage count for a user
   */
  private updateApiModelUsage(userId: string): void {
    try {
      const externalApiRepo = new ExternalApiRepository();
      const usageManager = UsageManager.getInstance();

      const apis = externalApiRepo.getAllByUser(userId);
      let totalModels = 0;

      apis.forEach(api => {
        if (api.models_json) {
          try {
            const models = JSON.parse(api.models_json);
            if (Array.isArray(models)) {
              totalModels += models.length;
            }
          } catch (e) {
            console.error('[LocalBackend] Error parsing models_json for usage:', e);
          }
        }
      });

      console.log(`[LocalBackend] Updating models_api usage for ${userId}: ${totalModels}`);
      usageManager.setUsage(userId, 'limits.models_api', totalModels, 'total');
    } catch (error) {
      console.error('[LocalBackend] Failed to update API model usage:', error);
    }
  }

  private async handleTokenExpiry(): Promise<void> {
    try {
      console.log('[LocalBackend] Handling token expiry, clearing auth data...');

      // Update sync status
      this.syncStatus.isOnline = false;
      this.syncStatus.lastSync = 0;

      console.log('[LocalBackend] Auth data cleared due to token expiry');
    } catch (error) {
      console.error('[LocalBackend] Error during token expiry cleanup:', error);
    }
  }

  /**
   * Send chat completion to API model via cloud backend
   * Public method for IPC handlers
   */
  async sendChatCompletion(payload: {
    provider: string;
    apiKey: string;
    model: string;
    messages: Array<{ role: string; content: string }>;
    contextStrategy?: string;
  }): Promise<any> {
    try {
      const endpoint = '/api/chat/completions';

      console.log('[LocalBackend] 💬 Sending chat completion:', {
        endpoint,
        provider: payload.provider,
        model: payload.model,
        messagesCount: payload.messages.length,
        contextStrategy: payload.contextStrategy
      });

      // Log full payload
      console.log('[LocalBackend] 📋 FULL REQUEST PAYLOAD:', {
        provider: payload.provider,
        apiKey: payload.apiKey ? `${payload.apiKey.substring(0, 10)}...` : 'MISSING',
        model: payload.model,
        messagesCount: payload.messages.length,
        messages: payload.messages,
        contextStrategy: payload.contextStrategy || 'conversation_history'
      });

      const response = await this.proxyToOnlineBackend(
        endpoint,
        'POST',
        payload
      );

      // ✅ Extract message from the nested response structure
      // proxyToOnlineBackend returns: { success: true, data: { success: true, data: { provider, model, message: {...} } } }
      // We need to unwrap one more level to get the actual cloud backend response
      console.log('[LocalBackend] 🔍 Raw response from proxyToOnlineBackend:', JSON.stringify(response).substring(0, 300));

      let chatResponse: any = {
        success: response.success,
        error: response.error
      };

      // response.data is the cloud backend response: { success: true, data: { provider, model, message } }
      // Need to go one level deeper to get actual data
      if (response.success && response.data) {
        // The cloud backend response is nested inside response.data
        const backendResponse = response.data;
        const cloudData = backendResponse.data || backendResponse;  // Handle both cases

        console.log('[LocalBackend] 📦 Extracted data structure:', {
          hasMessage: !!cloudData?.message,
          messageType: typeof cloudData?.message,
          messagePreview: cloudData?.message ? JSON.stringify(cloudData.message).substring(0, 100) : 'MISSING',
          provider: cloudData?.provider,
          model: cloudData?.model,
          dataStructure: JSON.stringify(cloudData).substring(0, 150)
        });

        chatResponse.message = cloudData?.message;
        chatResponse.provider = cloudData?.provider;
        chatResponse.model = cloudData?.model;
      }

      console.log('[LocalBackend] ✅ Chat completion response:', {
        success: chatResponse.success,
        hasMessage: !!chatResponse.message,
        messageContent: chatResponse.message?.content?.substring(0, 100),
        provider: chatResponse.provider,
        model: chatResponse.model,
        error: chatResponse.error
      });

      return chatResponse;
    } catch (error: any) {
      console.error('[LocalBackend] ❌ Chat completion error:', error);
      return {
        success: false,
        error: error.message || 'Failed to send chat completion'
      };
    }
  }

  /**
   * Stream chat completion to API model via cloud backend
   * Public method for IPC handlers
   */
  async streamChatCompletion(payload: {
    provider: string;
    apiKey: string;
    model: string;
    messages: Array<{ role: string; content: string }>;
    contextStrategy?: string;
  }): Promise<any> {
    try {
      console.log('[LocalBackend] 🌊 Streaming chat completion:', {
        provider: payload.provider,
        model: payload.model
      });

      const response = await this.proxyToOnlineBackend(
        '/api/chat/completions',
        'POST',
        payload
      );

      return response;
    } catch (error: any) {
      console.error('[LocalBackend] ❌ Streaming chat completion error:', error);
      return {
        success: false,
        error: error.message || 'Failed to stream chat completion'
      };
    }
  }

  /**
   * Send compare mode request to cloud backend
   * Sends message to multiple models simultaneously
   * Public method for IPC handlers
   */
  async sendCompareRequest(payload: any): Promise<any> {
    try {
      const endpoint = '/api/chat/compare';

      console.log('[LocalBackend] 🔵 Sending compare mode request:', {
        endpoint,
        requestId: payload.requestId,
        modelsCount: payload.models?.length,
        messagesCount: payload.messages?.length,
        contextStrategy: payload.contextStrategy
      });

      console.log('[LocalBackend] 📋 Compare Request Payload:', {
        requestId: payload.requestId,
        mode: payload.mode,
        stream: payload.stream,
        modelsCount: payload.models?.length,
        models: payload.models?.map((m: any) => ({
          provider: m.provider,
          model: m.model,
          displayName: m.displayName
        })),
        messagesCount: payload.messages?.length,
        contextStrategy: payload.contextStrategy
      });

      // ✅ CUSTOM FETCH FOR SSE RESPONSE
      const url = `${this.onlineBackendUrl}${endpoint}`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      // ✅ Extract auth token from payload (sent by frontend) with fallback to stored token
      const authToken = payload._authToken || this.storedAuthToken;

      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
        console.log('[LocalBackend] 🔐 Auth token attached to compare request:', {
          source: payload._authToken ? 'payload' : 'stored',
          tokenLength: authToken.length,
          tokenPreview: `${authToken.substring(0, 15)}...`
        });
      } else {
        console.warn('[LocalBackend] ⚠️ No auth token found for compare request (payload nor stored)');
      }

      // ✅ Strip _authToken from payload before sending to backend
      const { _authToken, ...cleanPayload } = payload;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 90000); // 90s timeout for compare

      console.log('[LocalBackend] 📤 Sending POST request to:', url);

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(cleanPayload),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      console.log('[LocalBackend] 📥 Response received:', {
        status: response.status,
        contentType: response.headers.get('content-type'),
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Compare request failed: ${response.status} - ${errorText}`);
      }

      // ✅ PROPER SSE STREAMING PARSER
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body available');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      const modelResponses: any[] = [];
      const modelErrors: any[] = [];
      let compareComplete = false;

      console.log('[LocalBackend] 📥 Starting SSE stream parsing...');

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          console.log('[LocalBackend] 📥 Stream closed');
          break;
        }

        // Decode chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });

        // Split by double newline (SSE event separator)
        const events = buffer.split('\n\n');

        // Keep the last incomplete event in buffer
        buffer = events.pop() || '';

        // Process complete events
        for (const eventBlock of events) {
          if (!eventBlock.trim()) continue;

          let eventType: string | null = null;
          let eventData: string | null = null;

          // Parse event lines
          const lines = eventBlock.split('\n');
          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventType = line.substring(6).trim();
            } else if (line.startsWith('data:')) {
              eventData = line.substring(5).trim();
            }
          }

          // Process event based on type
          if (eventType && eventData) {
            try {
              const parsedData = JSON.parse(eventData);

              if (eventType === 'model_response') {
                // Extract successful model response
                const modelResponse = {
                  model: parsedData.response?.model || parsedData.modelId,
                  provider: parsedData.response?.provider || parsedData.provider,
                  model_display: parsedData.modelId || parsedData.model,
                  response: parsedData.response?.message?.content || parsedData.response?.content || '',
                  latency: parsedData.latency || 0,
                  tokens: {
                    prompt: parsedData.response?.usage?.promptTokens || 0,
                    completion: parsedData.response?.usage?.completionTokens || 0,
                    total: parsedData.response?.usage?.totalTokens || 0
                  }
                };

                modelResponses.push(modelResponse);

                console.log('[LocalBackend] ✅ Received model_response:', {
                  model: modelResponse.model,
                  provider: modelResponse.provider,
                  contentLength: modelResponse.response.length,
                  latency: modelResponse.latency
                });

              } else if (eventType === 'model_error') {
                // Extract model error
                const errorInfo = {
                  model: parsedData.modelId,
                  provider: parsedData.provider,
                  error: parsedData.error || 'Unknown error'
                };

                modelErrors.push(errorInfo);

                console.error('[LocalBackend] ❌ Model error:', errorInfo);

              } else if (eventType === 'compare_complete' || eventType === 'compare_done') {
                // Compare stream complete
                compareComplete = true;

                console.log('[LocalBackend] ✅ Compare stream complete:', {
                  totalModels: parsedData.totalModels,
                  completedModels: parsedData.completedModels,
                  requestId: parsedData.requestId
                });
              }

            } catch (parseError) {
              console.warn('[LocalBackend] ⚠️ Failed to parse event data:', parseError, 'Raw:', eventData.substring(0, 100));
            }
          }
        }
      }

      // Parse any remaining buffer content
      if (buffer.trim()) {
        let eventType: string | null = null;
        let eventData: string | null = null;

        const lines = buffer.split('\n');
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.substring(6).trim();
          } else if (line.startsWith('data:')) {
            eventData = line.substring(5).trim();
          }
        }

        if (eventType && eventData) {
          try {
            const parsedData = JSON.parse(eventData);

            if (eventType === 'model_response') {
              modelResponses.push({
                model: parsedData.response?.model || parsedData.modelId,
                provider: parsedData.response?.provider || parsedData.provider,
                model_display: parsedData.modelId || parsedData.model,
                response: parsedData.response?.message?.content || parsedData.response?.content || '',
                latency: parsedData.latency || 0,
                tokens: {
                  prompt: parsedData.response?.usage?.promptTokens || 0,
                  completion: parsedData.response?.usage?.completionTokens || 0,
                  total: parsedData.response?.usage?.totalTokens || 0
                }
              });
            } else if (eventType === 'compare_complete' || eventType === 'compare_done') {
              compareComplete = true;
            }
          } catch (e) {
            console.warn('[LocalBackend] ⚠️ Failed to parse final event:', e);
          }
        }
      }

      console.log('[LocalBackend] ✅ Parsed SSE responses:', {
        responsesCount: modelResponses.length,
        errorsCount: modelErrors.length,
        models: modelResponses.map(r => r.model || r.model_display),
        errors: modelErrors.map(e => `${e.provider}/${e.model}: ${e.error}`),
        compareComplete
      });

      const compareResponse: any = {
        success: modelResponses.length > 0,
        responses: modelResponses,
        errors: modelErrors,
        requestId: payload.requestId,
        totalModels: modelResponses.length,
        failedModels: modelErrors.length,
        isComplete: compareComplete
      };

      console.log('[LocalBackend] ✅ Compare request complete:', {
        success: compareResponse.success,
        responsesCount: compareResponse.responses?.length,
        isComplete: compareResponse.isComplete,
        error: compareResponse.error
      });

      return compareResponse;
    } catch (error: any) {
      console.error('[LocalBackend] ❌ Compare request error:', error);
      return {
        success: false,
        error: error.message || 'Failed to send compare request'
      };
    }
  }

  /**
   * Convert technical errors to user-friendly messages
   */
  private getUserFriendlyErrorMessage(error: any, endpoint: string): string {
    const message = error.message || 'Unknown error';
    const errorName = error.name || '';

    // Network/timeout errors - check both error.name and message
    if (errorName === 'AbortError' ||
      message.includes('AbortError') ||
      message.includes('fetch') ||
      message.includes('timeout') ||
      message.includes('network') ||
      message.includes('ENOTFOUND') ||
      message.includes('ECONNREFUSED')) {

      // ✅ Specific message for API validation timeout
      if (endpoint.includes('/external-apis/validate') || endpoint.includes('/external-apis')) {
        return 'API validation timeout. The provider is taking too long to respond. Please check your API key and try again.';
      }

      // More specific message for login endpoint
      if (endpoint.includes('/auth/signin') || endpoint.includes('/auth/login')) {
        return 'Cannot connect to server. You can continue working offline with cached data.';
      }

      return 'Unable to connect to server. Please check your internet connection.';
    }

    // Server errors
    if (message.includes('500')) {
      return 'Server error occurred. Please try again later.';
    }

    // Authentication errors
    if (message.includes('401') || message.includes('403')) {
      return 'Session expired. Please login again.';
    }

    // Sync specific errors
    if (endpoint.includes('/sync/')) {
      return 'Sync failed. Data will be synchronized when connection is restored.';
    }

    // Auth specific errors (but not network issues)
    if (endpoint.includes('/auth/')) {
      return 'Authentication failed. Please check your credentials/internet connectivity.';
    }

    // Generic fallback
    return message.includes('HTTP') ? 'Server communication failed. Please try again.' : message;
  }
}

// Export singleton instance
export default LocalBackendManager.getInstance();