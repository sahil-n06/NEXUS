import { api } from "@/lib/api";

export interface Conversation {
  _id: string;
  title: string;
  user_id?: string;
  updated_at?: string;
}

export interface Message {
  _id?: string;
  sender: "user" | "model";
  text: string;
  created_at?: string;
  model_name?: string;
}

/**
 * List conversations using unified API layer
 * Automatically routes to IPC (Electron) or REST API (Web)
 */
export async function listConversations(limit = 50) {
  return api.conversation.getAll(limit);
}

/**
 * Create a new conversation
 */
export async function createConversation(title?: string) {
  return api.conversation.create(title);
}

/**
 * Get messages for a conversation
 */
export async function getMessages(conversationId: string, limit = 100) {
  return api.message.getAll(conversationId, limit);
}

/**
 * Post a new message to a conversation
 */
export async function postMessage(
  conversationId: string,
  content: string,
  model?: string
) {
  return api.message.create({
    conversation_id: conversationId,
    sender: 'user',
    text: content,
    model: model,
    status: 'done',
  });
}

/**
 * Delete a conversation
 */
export async function deleteConversation(conversationId: string) {
  return api.conversation.delete(conversationId);
}
