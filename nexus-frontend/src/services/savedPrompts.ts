import { api } from "@/lib/api";

export interface SavedPrompt {
  _id: string;
  user_id: string;
  title: string;
  prompt: string;
  shorthand?: string;  // Unique shorthand for slash commands (e.g., "eod" for "/eod")
  created_at: string;
}

/**
 * Create a new saved prompt using unified API layer
 * Automatically routes to IPC (Electron) or REST API (Web)
 */
export async function createSavedPrompt(
  title: string,
  prompt: string
): Promise<SavedPrompt> {
  return api.savedPrompt.create({ title, content: prompt });
}

/**
 * Get all saved prompts for a user
 */
export async function getUserSavedPrompts(
  userId: string
): Promise<SavedPrompt[]> {
  console.log(`[savedPrompts] Fetching prompts for user: ${userId}`);
  const result = await api.savedPrompt.getAll(100);
  console.log(
    `[savedPrompts] Received ${
      Array.isArray(result) ? result.length : "non-array"
    } prompts:`,
    result
  );
  return result;
}

/**
 * Delete a saved prompt
 */
export async function deleteSavedPrompt(promptId: string): Promise<void> {
  return api.savedPrompt.delete(promptId);
}

/**
 * Update a saved prompt
 */
export async function updateSavedPrompt(
  promptId: string,
  updates: { title?: string; prompt?: string; shorthand?: string }
): Promise<SavedPrompt> {
  // Map 'prompt' to 'content' for API compatibility
  const apiUpdates: any = {};
  if (updates.title) apiUpdates.title = updates.title;
  if (updates.prompt) apiUpdates.content = updates.prompt;
  if (updates.shorthand !== undefined) apiUpdates.shorthand = updates.shorthand;
  
  return api.savedPrompt.update(promptId, apiUpdates);
}

/**
 * Find saved prompt by exact shorthand match
 * Used when executing a slash command
 */
export async function findPromptByShorthand(
  userId: string,
  shorthand: string
): Promise<SavedPrompt | null> {
  return api.savedPrompt.findByShorthand(userId, shorthand);
}

/**
 * Search prompts by shorthand prefix
 * Used for autocomplete dropdown when typing slash commands
 */
export async function searchPromptsByShorthand(
  userId: string,
  prefix: string,
  limit: number = 10
): Promise<SavedPrompt[]> {
  return api.savedPrompt.searchByShorthand(userId, prefix, limit);
}
