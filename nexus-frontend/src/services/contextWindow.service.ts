/**
 * ========================================
 * SMART CONTEXT WINDOW SERVICE
 * ========================================
 * 
 * Intelligently manages conversation context by:
 * 1. Tracking token usage
 * 2. Implementing dynamic context window sizing
 * 3. Summarizing old conversations when needed
 * 4. Maintaining semantic relevance
 * 5. Respecting model context limits
 */

export interface ContextMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: Date;
  tokenCount?: number;
}

export interface ContextWindowConfig {
  model: string;
  maxContextTokens: number;      // Total context window size
  reservedTokens: number;         // Tokens reserved for response
  recentMessageWeight: number;    // % of context for recent messages (0-1)
  enableSummarization: boolean;   // Auto-summarize old messages
  summaryThreshold: number;       // When to trigger summarization (% of max)
  enableSemanticPruning: boolean; // Remove less relevant old messages
  minContextMessages: number;     // Minimum messages to keep
}

export interface TokenCount {
  input: number;
  output: number;
  estimated: boolean;
}

/**
 * Context Window Service - Smart context management
 */
export class ContextWindowService {
  private config: ContextWindowConfig;
  private tokenCache: Map<string, number> = new Map();
  private messageHistory: ContextMessage[] = [];

  constructor(config: Partial<ContextWindowConfig> = {}) {
    this.config = {
      model: config.model || 'llama2',
      maxContextTokens: config.maxContextTokens || 4096,
      reservedTokens: config.reservedTokens || 512,
      recentMessageWeight: config.recentMessageWeight || 0.4,
      enableSummarization: config.enableSummarization !== false,
      summaryThreshold: config.summaryThreshold || 0.8,
      enableSemanticPruning: config.enableSemanticPruning !== false,
      minContextMessages: config.minContextMessages || 2,
    };
  }

  /**
   * Update configuration for different models
   */
  updateConfig(updates: Partial<ContextWindowConfig>): void {
    this.config = { ...this.config, ...updates };
    console.log('[ContextWindow] Configuration updated:', this.config);
  }

  /**
   * Estimate token count for a message
   * Uses approximate calculation (can be replaced with actual tokenizer)
   */
  private estimateTokenCount(text: string): number {
    // Rough estimation: ~1 token per 4 characters
    // More sophisticated tokenizers can be integrated later
    const baseEstimate = Math.ceil(text.length / 4);
    return Math.max(1, baseEstimate);
  }

  /**
   * Get actual or estimated token count
   */
  getTokenCount(text: string, cached = true): number {
    if (cached && this.tokenCache.has(text)) {
      return this.tokenCache.get(text)!;
    }

    const count = this.estimateTokenCount(text);
    this.tokenCache.set(text, count);
    return count;
  }

  /**
   * Calculate total tokens used by messages
   */
  calculateTotalTokens(messages: ContextMessage[]): TokenCount {
    let total = 0;
    for (const msg of messages) {
      if (msg.tokenCount !== undefined) {
        total += msg.tokenCount;
      } else {
        total += this.getTokenCount(msg.content);
      }
    }

    return {
      input: total,
      output: 0,
      estimated: true,
    };
  }

  /**
   * Get available tokens for new content
   */
  getAvailableTokens(currentMessages: ContextMessage[]): number {
    const used = this.calculateTotalTokens(currentMessages);
    return Math.max(0, this.config.maxContextTokens - this.config.reservedTokens - used.input);
  }

  /**
   * Prioritize messages for context window
   * Recent messages get higher priority, old messages can be summarized/removed
   */
  private prioritizeMessages(
    messages: ContextMessage[],
    availableTokens: number
  ): {
    included: ContextMessage[];
    excluded: ContextMessage[];
    needsSummarization: boolean;
  } {
    if (messages.length === 0) {
      return { included: [], excluded: [], needsSummarization: false };
    }

    const recentCount = Math.max(
      Math.ceil(messages.length * this.config.recentMessageWeight),
      this.config.minContextMessages
    );

    // Keep recent messages
    const recentMessages = messages.slice(-recentCount);
    const olderMessages = messages.slice(0, -recentCount);

    let currentTokens = this.calculateTotalTokens(recentMessages).input;
    let included: ContextMessage[] = [...recentMessages];
    let excluded: ContextMessage[] = [...olderMessages];

    // Add older messages if space available
    for (let i = olderMessages.length - 1; i >= 0; i--) {
      const msgTokens = this.getTokenCount(olderMessages[i].content);
      if (currentTokens + msgTokens <= availableTokens) {
        included.unshift(olderMessages[i]);
        excluded.shift();
        currentTokens += msgTokens;
      } else {
        break;
      }
    }

    const needsSummarization =
      excluded.length > 0 &&
      this.config.enableSummarization &&
      currentTokens / this.config.maxContextTokens > this.config.summaryThreshold;

    return { included, excluded, needsSummarization };
  }

  /**
   * Build optimized context for model input
   */
  buildContextWindow(
    messages: ContextMessage[],
    options?: {
      includeSystemPrompt?: boolean;
      systemPrompt?: string;
      maxMessages?: number;
    }
  ): {
    context: ContextMessage[];
    excluded: ContextMessage[];
    metadata: {
      totalTokens: number;
      messagesIncluded: number;
      needsSummarization: boolean;
      availableForResponse: number;
    };
  } {
    const availableTokens = this.getAvailableTokens(messages);
    const { included, excluded, needsSummarization } = this.prioritizeMessages(
      messages,
      availableTokens
    );

    let finalContext: ContextMessage[] = [];

    // Add system prompt if provided
    if (options?.includeSystemPrompt && options?.systemPrompt) {
      finalContext.push({
        role: 'system',
        content: options.systemPrompt,
        timestamp: new Date(),
      });
    }

    // Add prioritized messages
    finalContext = [...finalContext, ...included];

    // Respect max messages limit
    if (options?.maxMessages && finalContext.length > options.maxMessages) {
      finalContext = finalContext.slice(-options.maxMessages);
    }

    const totalTokens = this.calculateTotalTokens(finalContext).input;

    return {
      context: finalContext,
      excluded,
      metadata: {
        totalTokens,
        messagesIncluded: finalContext.length,
        needsSummarization,
        availableForResponse: Math.max(0, this.config.maxContextTokens - totalTokens),
      },
    };
  }

  /**
   * Generate a summary prompt for excluded messages
   */
  generateSummaryPrompt(excludedMessages: ContextMessage[]): string {
    if (excludedMessages.length === 0) return '';

    const messageContent = excludedMessages.map((m) => `${m.role}: ${m.content}`).join('\n\n');

    return `Previous conversation summary:
${messageContent}

---
Please keep the above context in mind for follow-up questions. The previous discussion was important.`;
  }

  /**
   * Add messages to context window tracking
   */
  addMessages(messages: ContextMessage[]): void {
    this.messageHistory = [...this.messageHistory, ...messages];
  }

  /**
   * Clear context window
   */
  clearContext(): void {
    this.messageHistory = [];
    this.tokenCache.clear();
  }

  /**
   * Get context statistics
   */
  getStatistics() {
    const built = this.buildContextWindow(this.messageHistory);
    return {
      totalMessages: this.messageHistory.length,
      contextMessages: built.metadata.messagesIncluded,
      excludedMessages: built.excluded.length,
      totalTokens: built.metadata.totalTokens,
      availableTokens: built.metadata.availableForResponse,
      contextPercentage: (built.metadata.totalTokens / this.config.maxContextTokens) * 100,
      needsSummarization: built.metadata.needsSummarization,
    };
  }

  /**
   * Smart message selection based on relevance
   * Can be enhanced with semantic similarity in future
   */
  selectRelevantMessages(
    messages: ContextMessage[],
    query: string,
    maxMessages: number = 5
  ): ContextMessage[] {
    // For now, return recent messages (can add semantic search later)
    const scored = messages.map((msg, idx) => ({
      msg,
      relevance: this.calculateRelevance(msg.content, query, idx, messages.length),
    }));

    return scored.sort((a, b) => b.relevance - a.relevance).slice(0, maxMessages).map((s) => s.msg);
  }

  /**
   * Calculate relevance score for a message
   */
  private calculateRelevance(content: string, query: string, index: number, total: number): number {
    let score = 0;

    // Recent messages get higher score
    score += (index / total) * 50;

    // Keyword matching
    const queryWords = query.toLowerCase().split(' ');
    const contentLower = content.toLowerCase();
    for (const word of queryWords) {
      if (word.length > 3 && contentLower.includes(word)) {
        score += 30;
      }
    }

    // Length preference (not too short)
    if (content.length > 50) score += 10;

    return Math.min(score, 100);
  }
}

/**
 * Create context window service with model defaults
 */
export function createContextWindowService(
  model: string,
  customConfig?: Partial<ContextWindowConfig>
): ContextWindowService {
  // Model-specific defaults
  const modelDefaults: Record<string, Partial<ContextWindowConfig>> = {
    'llama2': { maxContextTokens: 4096, reservedTokens: 512 },
    'llama2:7b': { maxContextTokens: 4096, reservedTokens: 512 },
    'llama2:13b': { maxContextTokens: 8000, reservedTokens: 1024 },
    'gemma': { maxContextTokens: 8192, reservedTokens: 1024 },
    'phi': { maxContextTokens: 2048, reservedTokens: 256 },
    'mistral': { maxContextTokens: 8192, reservedTokens: 1024 },
    'neural-chat': { maxContextTokens: 4096, reservedTokens: 512 },
  };

  const baseConfig = modelDefaults[model] || { maxContextTokens: 4096, reservedTokens: 512 };

  return new ContextWindowService({
    model,
    ...baseConfig,
    ...customConfig,
  });
}

// Export singleton instance (can be extended for multi-instance support)
let instance: ContextWindowService | null = null;

export function getContextWindowService(
  model: string = 'llama2',
  customConfig?: Partial<ContextWindowConfig>
): ContextWindowService {
  if (!instance) {
    instance = createContextWindowService(model, customConfig);
  }
  return instance;
}

export function resetContextWindowService(): void {
  instance = null;
}
