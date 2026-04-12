/**
 * Smart Chat Service - Automatic routing between Electron IPC and REST API
 * 
 * This service detects the runtime environment (Electron vs Web Browser)
 * and automatically routes chat operations to either:
 * - Local SQLite (via IPC) when running in Electron
 * - Backend API (via REST) when running in web browser
 * 
 * This allows the same frontend code to work in both environments!
 */

import * as conversationService from './conversation';
import * as savedPromptsService from './savedPrompts';
import { useSessionStore } from '../stores/useSessionStore';

// Detect if running in Electron
export const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

// Get current user ID (Unified approach)
export const getCurrentUserId = (): string => {
  // 1. Try Zustand store first (Modern UI state)
  const sessionUser = useSessionStore.getState().session?.user;
  if (sessionUser?.id) {
    console.log('[smartChat.getCurrentUserId] ✅ Got ID from Zustand:', sessionUser.id);
    return sessionUser.id;
  }

  // 2. Fallback to localStorage (Legacy/Bridge compatibility)
  try {
    const authProfileStr = localStorage.getItem('authProfile');
    if (authProfileStr) {
      const authProfile = JSON.parse(authProfileStr);
      const id = authProfile.user?.id || authProfile.user?._id;
      if (id) {
        console.log('[smartChat.getCurrentUserId] ✅ Got ID from localStorage:', id);
        return id;
      }
    }
  } catch (error) {
    console.warn('[smartChat] Failed to parse authProfile:', error);
  }

  // ❌ NO FALLBACK - Kill the "error-no-user" chain
  console.error('[smartChat.getCurrentUserId] ❌ CRITICAL: No user ID found!');
  throw new Error('User session expired. Please log in again.');
};

/**
 * Get auth token from localStorage
 * Used for backend API authentication
 */
export const getAuthToken = (): string => {
  try {
    const authProfileStr = localStorage.getItem('authProfile');
    if (authProfileStr) {
      const authProfile = JSON.parse(authProfileStr);
      const token = authProfile.token || authProfile.accessToken || authProfile.auth_token;
      if (token) {
        console.log('[smartChat.getAuthToken] ✅ Got auth token, length:', token.length);
        return token;
      }
    }
  } catch (error) {
    console.warn('[smartChat] Failed to get auth token from localStorage:', error);
  }
  
  console.warn('[smartChat.getAuthToken] ⚠️ No auth token found');
  return '';
};

/**
 * Send compare request with proper authentication
 * Attaches auth token to payload for backend authentication
 */
export async function sendCompareRequest(payload: any): Promise<any> {
  console.log('🔥 [smartChat.sendCompareRequest] Called:', {
    requestId: payload.requestId,
    modelsCount: payload.models?.length,
    messagesCount: payload.messages?.length,
    timestamp: new Date().toISOString()
  });
  
  if (isElectron()) {
    try {
      // ✅ Get auth token for backend authentication
      const authToken = getAuthToken();
      
      // ✅ Enhance payload with auth token
      const enhancedPayload = {
        ...payload,
        _authToken: authToken // Prefix with underscore to mark as internal
      };
      
      console.log('🔥 [smartChat.sendCompareRequest] Payload enhanced with auth:', {
        hasAuthToken: !!authToken,
        tokenLength: authToken ? authToken.length : 0,
        tokenPreview: authToken ? `${authToken.substring(0, 15)}...` : 'none'
      });
      
      // ✅ Call IPC with enhanced payload
      const result = await (window as any).electronAPI!.chat.sendCompareMessage(enhancedPayload);
      
      if (!result.success) {
        console.error('🔥 [smartChat.sendCompareRequest] Request failed:', result.error);
        throw new Error(result.error || 'Compare request failed');
      }
      
      console.log('🔥 [smartChat.sendCompareRequest] ✅ Request successful');
      return result;
    } catch (error: any) {
      console.error('[smartChat.sendCompareRequest] ❌ Error:', error.message);
      throw error;
    }
  } else {
    throw new Error('sendCompareRequest not implemented for web yet');
  }
}

/**
 * ========================================
 * CONVERSATION OPERATIONS
 * ========================================
 */

export async function listConversations(limit = 50) {
  if (isElectron()) {
    const userId = getCurrentUserId(); // Used for API compatibility only
    console.log('[smartChat] Loading all conversations (single-user desktop app)...');
    
    const result = await (window as any).electronAPI!.conversation.list(userId, limit);
    console.log('[smartChat] Loaded conversations:', result.data?.length || 0);
    if (!result.success) {
      throw new Error(result.error || 'Failed to list conversations');
    }
    return result.data;
  } else {
    return conversationService.listConversations(limit);
  }
}

export async function createConversation(title?: string) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    const result = await (window as any).electronAPI!.conversation.create(userId, title);
    if (!result.success) {
      throw new Error(result.error || 'Failed to create conversation');
    }
    // Map conversation_id to _id for frontend compatibility
    const conversation = result.data;
    return {
      ...conversation,
      _id: conversation.conversation_id || conversation._id
    };
  } else {
    return conversationService.createConversation(title);
  }
}

export async function getConversation(conversationId: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.conversation.get(conversationId);
    if (!result.success) {
      throw new Error(result.error || 'Failed to get conversation');
    }
    return result.data;
  } else {
    // For web, we might need to implement this endpoint or use list + filter
    const conversations = await conversationService.listConversations(1000);
    return conversations.find((c: any) => c._id === conversationId);
  }
}

export async function updateConversation(conversationId: string, title: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.conversation.update(conversationId, title);
    if (!result.success) {
      throw new Error(result.error || 'Failed to update conversation');
    }
    return result.data;
  } else {
    // For web, implement via backend API
    throw new Error('Update conversation not implemented for web yet');
  }
}

export async function deleteConversation(conversationId: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.conversation.delete(conversationId);
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete conversation');
    }
    return { success: true };
  } else {
    return conversationService.deleteConversation(conversationId);
  }
}

export async function searchConversations(query: string) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    const result = await (window as any).electronAPI!.conversation.search(userId, query);
    if (!result.success) {
      throw new Error(result.error || 'Failed to search conversations');
    }
    return result.data;
  } else {
    // For web, implement client-side search or backend endpoint
    const conversations = await conversationService.listConversations(1000);
    return conversations.filter((c: any) => 
      c.title?.toLowerCase().includes(query.toLowerCase())
    );
  }
}

/**
 * ========================================
 * MESSAGE OPERATIONS
 * ========================================
 */

export async function getMessages(conversationId: string, limit = 100) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.message.list(conversationId, limit);
    if (!result.success) {
      throw new Error(result.error || 'Failed to get messages');
    }
    return result.data;
  } else {
    return conversationService.getMessages(conversationId, limit);
  }
}

/**
 * Post a USER message to conversation
 * Saves message with sender='user'
 */
export async function postMessage(conversationId: string, content: string, model?: string, attachedFiles?: any[], compareModels?: any[]) {
  console.log('🔥 [smartChat.postMessage] Called - USER MESSAGE:', {
    conversationId,
    content: content?.substring(0, 50) + '...',
    model,
    compareModels: compareModels?.map(m => ({ id: m.id, name: m.name, display_name: m.display_name })) || null,
    attachedFiles: attachedFiles?.length || 0,
    timestamp: new Date().toISOString()
  });
  
  if (isElectron()) {
    const userId = getCurrentUserId();
    const isComparing = compareModels && compareModels.length > 0;
    const messageData = {
      conversation_id: conversationId,
      user_id: userId,
      sender: 'user' as const,
      text: content,
      model: isComparing ? JSON.stringify(compareModels) : (model || ''),
      is_comparing: isComparing ? 1 : 0,
      status: 'done' as const,
      ...(attachedFiles && attachedFiles.length > 0 ? { attached_files: JSON.stringify(attachedFiles) } : {}),
    };
    
    console.log('🔥 [smartChat.postMessage] Calling IPC message:create with:', {
      conversationId: messageData.conversation_id,
      sender: messageData.sender,
      text: messageData.text?.substring(0, 50) + '...',
      isComparing: messageData.is_comparing,
      model: messageData.model,
      timestamp: new Date().toISOString()
    });
    
    const result = await (window as any).electronAPI!.message.create(messageData);
    if (!result.success) {
      throw new Error(result.error || 'Failed to post message');
    }
    return result.data;
  } else {
    return conversationService.postMessage(conversationId, content, model);
  }
}

/**
 * Post an ASSISTANT/MODEL message to conversation
 * Saves message with sender='assistant' 
 * Used for API model responses and Ollama responses
 */
export async function postAssistantMessage(
  conversationId: string, 
  content: string, 
  model?: string, 
  isComparing?: boolean
) {
  console.log('🔥 [smartChat.postAssistantMessage] Called - ASSISTANT MESSAGE:', {
    conversationId,
    content: content?.substring(0, 50) + '...',
    model,
    isComparing: isComparing || false,
    timestamp: new Date().toISOString()
  });
  
  if (isElectron()) {
    const userId = getCurrentUserId();
    const messageData: any = {
      conversation_id: conversationId,
      user_id: userId,
      sender: 'model' as const,
      text: content,
      model: model || '',  // Will be JSON array for compare mode
      model_name: model || '',  // Will be JSON array for compare mode
      is_comparing: isComparing ? 1 : 0,  // ✅ Store compare mode flag
      status: 'done' as const,
    };
    
    console.log('🔥 [smartChat.postAssistantMessage] Calling IPC message:create with:', {
      conversationId: messageData.conversation_id,
      sender: messageData.sender,
      text: messageData.text?.substring(0, 50) + '...',
      model: typeof messageData.model === 'string' && messageData.model.startsWith('[') 
        ? 'JSON Array (' + (JSON.parse(messageData.model)?.length || 0) + ' items)' 
        : messageData.model,
      model_name: messageData.model_name?.substring(0, 50),
      is_comparing: messageData.is_comparing,
      timestamp: new Date().toISOString()
    });
    
    const result = await (window as any).electronAPI!.message.create(messageData);
    if (!result.success) {
      throw new Error(result.error || 'Failed to post assistant message');
    }
    return result.data;
  } else {
    // For web, use a different endpoint or handle differently
    throw new Error('postAssistantMessage not implemented for web yet');
  }
}

export async function updateMessageStatus(
  messageId: string,
  status: 'pending' | 'streaming' | 'done' | 'error',
  error?: string
) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.message.updateStatus(messageId, status, error);
    if (!result.success) {
      throw new Error(result.error || 'Failed to update message status');
    }
    return result.data;
  } else {
    // For web, messages are managed by backend
    console.warn('updateMessageStatus not available in web mode');
  }
}

/**
 * Post an ERROR message to conversation
 * Saves error response with sender='model', status='error', and error field populated
 * Used when API/Ollama calls fail to maintain message pairing
 */
export async function postErrorMessage(conversationId: string, errorMessage: string, model?: string) {
  console.log('🔥 [smartChat.postErrorMessage] Called - ERROR MESSAGE:', {
    conversationId,
    errorMessage,
    model,
    timestamp: new Date().toISOString()
  });
  
  if (isElectron()) {
    const userId = getCurrentUserId();
    const messageData = {
      conversation_id: conversationId,
      user_id: userId,
      sender: 'model' as const,
      text: `❌ Error: ${errorMessage}`,
      model: model || '',
      model_name: model || '',  // ✅ Store model display name (same as model for API models)
      status: 'error' as const,
      error: errorMessage,
    };
    
    console.log('🔥 [smartChat.postErrorMessage] Calling IPC message:create with:', {
      conversationId: messageData.conversation_id,
      sender: messageData.sender,
      status: messageData.status,
      error: messageData.error,
      model_name: messageData.model_name,
      timestamp: new Date().toISOString()
    });
    
    const result = await (window as any).electronAPI!.message.create(messageData);
    if (!result.success) {
      throw new Error(result.error || 'Failed to post error message');
    }
    return result.data;
  } else {
    // For web, use a different endpoint or handle differently
    throw new Error('postErrorMessage not implemented for web yet');
  }
}

export async function updateMessageText(messageId: string, text: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.message.updateText(messageId, text);
    if (!result.success) {
      throw new Error(result.error || 'Failed to update message text');
    }
    return result.data;
  } else {
    // For web, messages are managed by backend
    console.warn('updateMessageText not available in web mode');
  }
}

export async function deleteMessage(messageId: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.message.delete(messageId);
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete message');
    }
    return { success: true };
  } else {
    // For web, implement via backend API
    throw new Error('Delete message not implemented for web yet');
  }
}

export async function searchMessages(query: string, limit = 50) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    const result = await (window as any).electronAPI!.message.search(userId, query, limit);
    if (!result.success) {
      throw new Error(result.error || 'Failed to search messages');
    }
    return result.data;
  } else {
    // For web, implement via backend API
    throw new Error('Search messages not implemented for web yet');
  }
}

/**
 * ========================================
 * SAVED PROMPT OPERATIONS
 * ========================================
 */

export async function createSavedPrompt(title: string, content: string, category?: string) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    const promptData = {
      user_id: userId,
      title,
      content,  // Send as 'content' field to match actual database schema
      category,
    };
    console.log('[smartChat] Saving prompt with data:', promptData);
    const result = await (window as any).electronAPI!.savedPrompt.create(promptData);
    if (!result.success) {
      throw new Error(result.error || 'Failed to create saved prompt');
    }
    console.log('[smartChat] Prompt saved successfully:', result.data);
    return result.data;
  } else {
    return savedPromptsService.createSavedPrompt(title, content);
  }
}

export async function listSavedPrompts(limit = 100) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    console.log('[smartChat] Listing prompts for userId:', userId, 'limit:', limit);
    const result = await (window as any).electronAPI!.savedPrompt.list(userId, limit);
    console.log('[smartChat] List result:', result);
    if (!result.success) {
      throw new Error(result.error || 'Failed to list saved prompts');
    }
    console.log('[smartChat] Loaded prompts:', result.data?.length || 0);
    return result.data;
  } else {
    // Use existing service (which goes to backend)
    throw new Error('List saved prompts not fully implemented for web yet');
  }
}

export async function deleteSavedPrompt(promptId: string) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.savedPrompt.delete(promptId);
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete saved prompt');
    }
    return { success: true };
  } else {
    return savedPromptsService.deleteSavedPrompt(promptId);
  }
}

export async function updateSavedPrompt(promptId: string, updates: any) {
  if (isElectron()) {
    const result = await (window as any).electronAPI!.savedPrompt.update(promptId, updates);
    if (!result.success) {
      throw new Error(result.error || 'Failed to update saved prompt');
    }
    return result.data;
  } else {
    return savedPromptsService.updateSavedPrompt(promptId, updates);
  }
}

export async function searchSavedPrompts(query: string, limit = 50) {
  if (isElectron()) {
    const userId = getCurrentUserId();
    const result = await (window as any).electronAPI!.savedPrompt.search(userId, query, limit);
    if (!result.success) {
      throw new Error(result.error || 'Failed to search saved prompts');
    }
    return result.data;
  } else {
    // For web, implement client-side search or backend endpoint
    throw new Error('Search saved prompts not implemented for web yet');
  }
}

/**
 * ========================================
 * HELPER FUNCTIONS
 * ========================================
 */

export function getEnvironmentInfo() {
  return {
    isElectron: isElectron(),
    platform: isElectron() ? (window as any).electronAPI!.platform : 'web',
    storage: isElectron() ? 'local-sqlite' : 'remote-mongodb',
  };
}

// Export for debugging
if (typeof window !== 'undefined') {
  (window as any).__chatEnvironment = getEnvironmentInfo();
  console.log('💡 Chat Environment:', getEnvironmentInfo());
}
