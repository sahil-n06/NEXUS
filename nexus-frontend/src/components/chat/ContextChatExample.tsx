/**
 * ========================================
 * CONTEXT-AWARE CHAT COMPONENT EXAMPLE
 * ========================================
 * 
 * This is a practical example showing how to integrate
 * the smart context window feature into your chat UI.
 * 
 * Copy this as a reference for your actual implementation.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useContextWindow, useContextAwareHistory } from '@/hooks/useContextWindow';
import type { ContextMessage } from '@/services/contextWindow.service';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isSkeleton?: boolean;
  isStreaming?: boolean;
}

interface ContextChatExampleProps {
  selectedModel: string;
  onModelChange?: (model: string) => void;
}

/**
 * Context Status Indicator Component
 */
function ContextStatusIndicator({ 
  totalTokens, 
  availableTokens, 
  messageCount,
  needsSummarization 
}: {
  totalTokens: number;
  availableTokens: number;
  messageCount: number;
  needsSummarization: boolean;
}) {
  const percentage = (totalTokens / 4096) * 100; // Assuming 4K context
  
  let statusColor = 'text-green-600';
  let bgColor = 'bg-green-100';
  let statusLabel = '✓ Healthy';

  if (percentage > 95) {
    statusColor = 'text-red-600';
    bgColor = 'bg-red-100';
    statusLabel = '⚠️ Critical';
  } else if (percentage > 80) {
    statusColor = 'text-yellow-600';
    bgColor = 'bg-yellow-100';
    statusLabel = '⚠️ Warning';
  }

  return (
    <div className={`${bgColor} p-2 rounded text-sm ${statusColor}`}>
      <div className="flex justify-between items-center">
        <span>{statusLabel}</span>
        <span>{Math.round(percentage)}% full</span>
      </div>
      <div className="text-xs mt-1 opacity-75">
        {messageCount} messages • {availableTokens} tokens available
        {needsSummarization && ' • 🔄 Summarization pending'}
      </div>
    </div>
  );
}

/**
 * Simple Example: Basic Integration
 * Use this if you want a straightforward approach
 */
export function BasicContextChatExample({ selectedModel }: ContextChatExampleProps) {
  const [displayMessages, setDisplayMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Initialize context window
  const context = useContextWindow({
    model: selectedModel,
    messages: displayMessages.map((m) => ({
      role: m.role,
      content: m.content,
      timestamp: m.timestamp,
    })),
    enableAutoSummarization: true,
    onSummarizationNeeded: (summary) => {
      console.log('Context window full, summary available:', summary);
    },
  });

  const handleSendMessage = useCallback(async () => {
    if (!inputText.trim()) return;

    setIsLoading(true);

    // Add user message
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: inputText,
      timestamp: new Date(),
    };

    setDisplayMessages((prev) => [...prev, userMsg]);
    setInputText('');

    // Add skeleton for assistant response
    const assistantSkeleton: ChatMessage = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isSkeleton: true,
      isStreaming: true,
    };

    setDisplayMessages((prev) => [...prev, assistantSkeleton]);

    try {
      // Use smart context for API call
      const response = await fetch('/api/ollama/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          messages: context.contextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await response.json();

      // Update assistant response
      setDisplayMessages((prev) =>
        prev.map((m) =>
          m.id === assistantSkeleton.id
            ? {
                ...m,
                content: data.content,
                isSkeleton: false,
                isStreaming: false,
              }
            : m
        )
      );
    } catch (error) {
      console.error('Chat error:', error);
      setDisplayMessages((prev) =>
        prev.map((m) =>
          m.id === assistantSkeleton.id
            ? {
                ...m,
                content: 'Error: Failed to get response',
                isSkeleton: false,
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [inputText, selectedModel, context.contextMessages]);

  return (
    <div className="flex flex-col h-full gap-4 p-4">
      {/* Context Status */}
      <ContextStatusIndicator
        totalTokens={context.statistics.totalTokens}
        availableTokens={context.availableTokens}
        messageCount={context.statistics.totalMessages}
        needsSummarization={context.needsSummarization}
      />

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {displayMessages.map((msg) => (
          <div
            key={msg.id}
            className={`p-3 rounded ${
              msg.role === 'user'
                ? 'bg-blue-100 ml-8 text-right'
                : 'bg-gray-100 mr-8'
            } ${msg.isSkeleton ? 'animate-pulse' : ''}`}
          >
            {msg.content || (msg.isStreaming ? 'Thinking...' : '')}
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
          placeholder="Type your message..."
          className="flex-1 px-3 py-2 border rounded"
          disabled={isLoading}
        />
        <button
          onClick={handleSendMessage}
          disabled={isLoading || !inputText.trim()}
          className="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
        >
          {isLoading ? 'Sending...' : 'Send'}
        </button>
      </div>
    </div>
  );
}

/**
 * Advanced Example: Full-Featured with History Management
 * Use this if you want maximum control and monitoring
 */
export function AdvancedContextChatExample({ 
  selectedModel,
  onModelChange 
}: ContextChatExampleProps) {
  const [displayMessages, setDisplayMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showStats, setShowStats] = useState(false);

  // Advanced history management
  const history = useContextAwareHistory(selectedModel, true);

  // Rebuild context when messages change
  useEffect(() => {
    displayMessages.forEach((msg) => {
      // Don't re-add messages, just update service
      history.addMessage(msg.role, msg.content);
    });
  }, [selectedModel, history]);

  const handleSendMessage = useCallback(async () => {
    if (!inputText.trim()) return;

    setIsLoading(true);
    const userInput = inputText;
    setInputText('');

    // Add user message locally
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: userInput,
      timestamp: new Date(),
    };

    setDisplayMessages((prev) => [...prev, userMsg]);
    history.addMessage('user', userInput);

    // Add skeleton for streaming response
    const assistantId = `assistant-${Date.now()}`;
    const assistantSkeleton: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isSkeleton: true,
      isStreaming: true,
    };

    setDisplayMessages((prev) => [...prev, assistantSkeleton]);

    try {
      // Get smart context from history
      const contextMessages = history.getContextualHistory();

      console.log('📤 Sending request with:');
      console.log('  - Messages in context:', contextMessages.length);
      console.log('  - Stats:', history.getStats());

      // Stream response
      const response = await fetch('/api/ollama/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          messages: contextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        fullContent += chunk;

        // Update skeleton message
        setDisplayMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: fullContent,
                  isSkeleton: false,
                  isStreaming: true,
                }
              : m
          )
        );
      }

      // Mark as complete
      setDisplayMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, isStreaming: false }
            : m
        )
      );

      // Add to history
      history.addMessage('assistant', fullContent);
    } catch (error) {
      console.error('Chat error:', error);
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';

      setDisplayMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: `Error: ${errorMsg}`,
                isSkeleton: false,
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [inputText, selectedModel, history]);

  const stats = history.getStats();

  return (
    <div className="flex flex-col h-full gap-4 p-4">
      {/* Header with Model & Stats */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">Model:</label>
          <select
            value={selectedModel}
            onChange={(e) => onModelChange?.(e.target.value)}
            className="px-2 py-1 border rounded text-sm"
          >
            <option>llama2</option>
            <option>Choose Model</option>
            <option>mistral</option>
            <option>phi</option>
          </select>
        </div>
        <button
          onClick={() => setShowStats(!showStats)}
          className="text-sm px-2 py-1 bg-gray-200 rounded hover:bg-gray-300"
        >
          {showStats ? 'Hide' : 'Show'} Stats
        </button>
      </div>

      {/* Context Status */}
      <ContextStatusIndicator
        totalTokens={stats.totalTokens}
        availableTokens={stats.availableTokens}
        messageCount={stats.totalMessages}
        needsSummarization={stats.needsSummarization}
      />

      {/* Statistics Panel */}
      {showStats && (
        <div className="bg-blue-50 p-3 rounded text-xs space-y-1">
          <div><strong>Total Messages:</strong> {stats.totalMessages}</div>
          <div><strong>Context Usage:</strong> {stats.contextPercentage.toFixed(1)}%</div>
          <div><strong>Tokens:</strong> {stats.totalTokens} / 4096</div>
          <div><strong>Available:</strong> {stats.availableTokens} tokens</div>
          <div><strong>Needs Summarization:</strong> {stats.needsSummarization ? '✓ Yes' : '✗ No'}</div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-2">
        {displayMessages.map((msg) => (
          <div
            key={msg.id}
            className={`p-3 rounded transition ${
              msg.role === 'user'
                ? 'bg-blue-100 ml-8 text-right'
                : 'bg-gray-100 mr-8'
            } ${msg.isSkeleton ? 'animate-pulse opacity-70' : ''}`}
          >
            {msg.content || (msg.isStreaming ? '⏳ Thinking...' : '')}
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
          placeholder={isLoading ? 'Waiting for response...' : 'Type your message...'}
          className="flex-1 px-3 py-2 border rounded"
          disabled={isLoading}
        />
        <button
          onClick={handleSendMessage}
          disabled={isLoading || !inputText.trim()}
          className="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50 hover:bg-blue-600"
        >
          {isLoading ? 'Loading...' : 'Send'}
        </button>
      </div>
    </div>
  );
}

/**
 * Export the example component
 * Replace with Advanced version for production
 */
export default BasicContextChatExample;
