/**
 * Chat Service - Unified interface for chat operations
 * 
 * This service provides a consistent API for chat operations
 * and uses the Zustand stores for state management.
 * 
 * For direct store access, consider using:
 * - useConversationStore() for conversations
 * - useMessageStore() for messages
 */

// Import smart service that automatically routes to Electron IPC or REST API
import * as smartChat from "@/services/smartChat.service";

export interface ChatServiceInterface {
  listConversations: (limit?: number) => Promise<any>;
  createConversation: (data: any) => Promise<any>;
  getMessages: (conversationId: string, limit?: number) => Promise<any>;
  postMessage: (conversationId: string, data: any) => Promise<any>;
  deleteConversation: (conversationId: string) => Promise<any>;
  createSavedPrompt: (title: string, content: string) => Promise<any>;
  deleteSavedPrompt: (id: string) => Promise<any>;
  updateSavedPrompt: (id: string, data: any) => Promise<any>;
}

/**
 * User chat service implementation
 * Uses smartChat service which automatically routes to IPC or REST API
 * 
 * Note: For better state management, consider using stores directly:
 * - useConversationStore.getState().create(title)
 * - useMessageStore.getState().createMessage(conversationId, data)
 */
class UserChatService implements ChatServiceInterface {
  async listConversations(limit?: number) {
    return smartChat.listConversations(limit);
  }

  async createConversation(data: any) {
    return smartChat.createConversation(data);
  }

  async getMessages(conversationId: string, limit?: number) {
    return smartChat.getMessages(conversationId, limit);
  }

  async postMessage(conversationId: string, data: any) {
    return smartChat.postMessage(conversationId, data, data.modelId);
  }

  async deleteConversation(conversationId: string) {
    return smartChat.deleteConversation(conversationId);
  }

  async createSavedPrompt(title: string, content: string) {
    return smartChat.createSavedPrompt(title, content);
  }

  async deleteSavedPrompt(id: string) {
    return smartChat.deleteSavedPrompt(id);
  }

  async updateSavedPrompt(id: string, data: any) {
    return smartChat.updateSavedPrompt(id, data);
  }
}

export const createChatService = (): ChatServiceInterface => {
  return new UserChatService();
};

/**
 * Get model-specific suggestions for the chat interface
 */
export const getModelSuggestions = (modelName: string) => {
  const lowerName = modelName.toLowerCase();
  
  if (lowerName.includes('gemma')) {
    return {
      intro: "Gemma excels at reasoning & structured generation.",
      suggestions: [
        "Explain this algorithm step by step",
        "Help me learn new concepts",
        "Write creative content"
      ]
    };
  } else if (lowerName.includes('phi')) {
    return {
      intro: "Phi is lightweight and great for quick iterative coding tasks.",
      suggestions: [
        "Create a simple Express route",
        "Debug this code snippet",
        "Write unit tests"
      ]
    };
  } else {
    return {
      intro: "This model is great for general AI tasks.",
      suggestions: [
        "Help me with coding",
        "Explain this concept",
        "Write documentation"
      ]
    };
  }
};