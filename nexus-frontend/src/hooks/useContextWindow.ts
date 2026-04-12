/**
 * ========================================
 * USE CONTEXT WINDOW HOOK
 * ========================================
 * 
 * React hook for managing smart context windows in chat
 * Automatically handles context building, summarization, and optimization
 */

import { useMemo, useCallback, useState, useEffect } from 'react';
import {
  ContextWindowService,
  ContextMessage,
  ContextWindowConfig,
  getContextWindowService,
  resetContextWindowService,
} from '@/services/contextWindow.service';

interface UseContextWindowArgs {
  model: string;
  messages: Array<{ role: string; content: string; timestamp?: Date }>;
  customConfig?: Partial<ContextWindowConfig>;
  enableAutoSummarization?: boolean;
  onSummarizationNeeded?: (summaryPrompt: string) => void;
}

interface ContextWindowState {
  service: ContextWindowService;
  contextMessages: ContextMessage[];
  excludedMessages: ContextMessage[];
  statistics: ReturnType<ContextWindowService['getStatistics']>;
  needsSummarization: boolean;
  summaryPrompt: string;
  availableTokens: number;
}

/**
 * Hook for intelligent context window management
 */
export function useContextWindow({
  model,
  messages,
  customConfig,
  enableAutoSummarization = true,
  onSummarizationNeeded,
}: UseContextWindowArgs): ContextWindowState {
  const [service] = useState(() => {
    resetContextWindowService();
    return getContextWindowService(model, customConfig);
  });

  const [summaryPrompt, setSummaryPrompt] = useState('');

  // Update service config if model changes
  useEffect(() => {
    service.updateConfig({ model, ...customConfig });
  }, [model, customConfig, service]);

  // Build context window from messages
  const contextState = useMemo(() => {
    // Convert messages to ContextMessage format
    const contextMessages: ContextMessage[] = messages.map((msg) => ({
      role: msg.role as 'user' | 'assistant' | 'system',
      content: msg.content,
      timestamp: msg.timestamp || new Date(),
    }));

    // Build optimized context
    const windowData = service.buildContextWindow(contextMessages, {
      includeSystemPrompt: false,
      maxMessages: 20, // Keep reasonable message count
    });

    // Check if summarization is needed
    let needsSummarization = windowData.metadata.needsSummarization;
    let summary = '';

    if (needsSummarization && enableAutoSummarization) {
      summary = service.generateSummaryPrompt(windowData.excluded);
      if (onSummarizationNeeded) {
        onSummarizationNeeded(summary);
      }
    }

    setSummaryPrompt(summary);

    return {
      contextMessages: windowData.context,
      excludedMessages: windowData.excluded,
      statistics: service.getStatistics(),
      needsSummarization,
      availableTokens: windowData.metadata.availableForResponse,
    };
  }, [messages, service, enableAutoSummarization, onSummarizationNeeded]);

  return {
    service,
    ...contextState,
    summaryPrompt,
  };
}

/**
 * Hook for managing conversation history with context awareness
 */
export function useContextAwareHistory(model: string, enableContextWindow = true) {
  const [history, setHistory] = useState<ContextMessage[]>([]);
  const [contextService] = useState(() => {
    resetContextWindowService();
    return getContextWindowService(model);
  });

  const addMessage = useCallback(
    (role: 'user' | 'assistant', content: string) => {
      const message: ContextMessage = {
        role,
        content,
        timestamp: new Date(),
        tokenCount: contextService.getTokenCount(content),
      };

      setHistory((prev) => [...prev, message]);
      return message;
    },
    [contextService]
  );

  const getContextualHistory = useCallback(
    (maxTokens?: number) => {
      if (!enableContextWindow) {
        return history;
      }

      const { context } = contextService.buildContextWindow(history, {
        maxMessages: 20,
      });

      return context;
    },
    [history, contextService, enableContextWindow]
  );

  const getRelevantMessages = useCallback(
    (query: string, limit = 5) => {
      if (!enableContextWindow) {
        return history.slice(-limit);
      }

      return contextService.selectRelevantMessages(history, query, limit);
    },
    [history, contextService, enableContextWindow]
  );

  const clear = useCallback(() => {
    setHistory([]);
    contextService.clearContext();
  }, [contextService]);

  const getStats = useCallback(() => contextService.getStatistics(), [contextService]);

  return {
    history,
    addMessage,
    getContextualHistory,
    getRelevantMessages,
    clear,
    getStats,
    service: contextService,
  };
}

/**
 * Hook to build messages array for model with context
 */
export function useBuildModelInput(
  messages: ContextMessage[],
  systemPrompt?: string,
  model = 'llama2'
) {
  return useMemo(() => {
    const [service] = useState(() => getContextWindowService(model));

    // Build context with system prompt
    const result = service.buildContextWindow(messages, {
      includeSystemPrompt: !!systemPrompt,
      systemPrompt,
      maxMessages: 20,
    });

    return {
      modelInput: result.context,
      tokenInfo: {
        used: result.metadata.totalTokens,
        available: result.metadata.availableForResponse,
        percentUsed: (result.metadata.totalTokens / 4096) * 100,
      },
      summaryInfo: {
        needsSummarization: result.metadata.needsSummarization,
        excludedCount: result.excluded.length,
      },
    };
  }, [messages, systemPrompt, model]);
}

/**
 * Utility hook for monitoring context window health
 */
export function useContextWindowMonitor(
  model: string,
  messages: ContextMessage[],
  warningThreshold = 0.8,
  criticalThreshold = 0.95
) {
  const [health, setHealth] = useState<{
    status: 'healthy' | 'warning' | 'critical';
    percentage: number;
    availableTokens: number;
    message: string;
  }>({
    status: 'healthy',
    percentage: 0,
    availableTokens: 0,
    message: 'Context window healthy',
  });

  useEffect(() => {
    const service = getContextWindowService(model);
    const stats = service.getStatistics();
    const percentage = stats.contextPercentage / 100;

    let status: 'healthy' | 'warning' | 'critical' = 'healthy';
    let message = 'Context window healthy';

    if (percentage >= criticalThreshold) {
      status = 'critical';
      message = `⚠️ Critical: Context ${(percentage * 100).toFixed(1)}% full`;
    } else if (percentage >= warningThreshold) {
      status = 'warning';
      message = `⚠️ Warning: Context ${(percentage * 100).toFixed(1)}% full`;
    }

    setHealth({
      status,
      percentage,
      availableTokens: stats.availableTokens,
      message,
    });
  }, [model, messages, warningThreshold, criticalThreshold]);

  return health;
}
