import React, { useState } from 'react';
import { useCompareStore } from '@/stores/useCompareStore';
import { MessagesPane } from '@/components/chat/MessagesPane';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';

interface CompareMessage {
  _id?: string;
  id?: string;
  message_id?: string;
  sender: "user" | "assistant" | "model" | string;
  text: string;
  model?: string;
  is_comparing?: number;
  createdAt?: string | number | Date;
  created_at?: number;
  modelName?: string;
}

interface CompareChatViewProps {
  messages: CompareMessage[];
  onRegenerate?: (modelId: string, messageId: string) => void;
  onFeedback?: (modelId: string, messageId: string, value: "up" | "down") => void;
  onSavePrompt?: (messageId: string, content: string) => Promise<void>;
}

interface ModelResponse {
  model: string;
  model_display?: string;
  response: string;
}

export const CompareChatView: React.FC<CompareChatViewProps> = ({
  messages,
  onRegenerate,
  onFeedback,
  onSavePrompt,
}) => {
  const selectedModels = useCompareStore((state) => state.selectedModels);
  const [activeTab, setActiveTab] = useState<string>('0');

  // ✅ DEBUG: Log all messages received
  console.log('🔵 [CompareChatView] RENDERING - Messages received:', {
    totalMessages: messages.length,
    selectedModels: selectedModels.length,
    messages: messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      is_comparing: (m as any).is_comparing,
      textLength: m.text?.length || 0,
      textPreview: m.text?.substring(0, 100) || 'NO TEXT'
    }))
  });

  // If no models selected, just show normal messages pane
  if (selectedModels.length === 0) {
    return (
      <MessagesPane
        messages={messages}
        onSavePrompt={onSavePrompt}
      />
    );
  }

  // Process messages and handle compare mode
  const processedMessages = messages.map((msg) => {
    // If not in compare mode, return as is
    if (!msg.is_comparing || msg.is_comparing === 0) {
      console.log('⚪ [CompareChatView] Non-compare message:', {
        id: msg.id,
        sender: msg.sender,
        is_comparing: msg.is_comparing
      });
      return [msg];
    }

    // Parse compare mode responses
    if (msg.sender === 'model' || msg.sender === 'assistant') {
      console.log('🔵 [CompareChatView] COMPARE MESSAGE DETECTED:', {
        id: msg.id,
        sender: msg.sender,
        is_comparing: msg.is_comparing,
        textPreview: msg.text?.substring(0, 100)
      });
      try {
        const responses: ModelResponse[] = JSON.parse(msg.text);
        console.log('✅ [CompareChatView] SUCCESSFULLY PARSED RESPONSES:', {
          responseCount: responses.length,
          responses: responses.map((r) => ({
            model: r.model,
            model_display: r.model_display,
            responseLength: r.response?.length || 0
          }))
        });
        // Return array of messages, one per model
        return responses.map((resp, idx) => ({
          ...msg,
          id: `${msg.id}-${resp.model}`,
          text: resp.response,
          model: resp.model,
          modelName: resp.model_display || resp.model,
        }));
      } catch (e) {
        console.error('❌ [CompareChatView] FAILED TO PARSE RESPONSES:', {
          error: (e as Error).message,
          rawText: msg.text?.substring(0, 200),
          messageId: msg.id
        });
        return [msg];
      }
    }

    return [msg];
  }).flat();

  // Get unique model names for tabs from compare responses
  const getModelTabs = (): string[] => {
    const tabs = new Set<string>();
    messages.forEach((msg) => {
      console.log('🔍 [CompareChatView] Checking message for tabs:', {
        id: msg.id,
        sender: msg.sender,
        is_comparing: msg.is_comparing,
        hasText: !!msg.text
      });
      if (msg.is_comparing === 1 && (msg.sender === 'model' || msg.sender === 'assistant')) {
        try {
          console.log('📋 [CompareChatView] Attempting to parse:', msg.text?.substring(0, 100));
          const responses: ModelResponse[] = JSON.parse(msg.text);
          console.log('✅ [CompareChatView] Found model tabs:', {
            count: responses.length,
            models: responses.map((r) => r.model_display || r.model)
          });
          responses.forEach((r) => {
            tabs.add(r.model_display || r.model);
          });
        } catch (e) {
          console.error('❌ [CompareChatView] Tab parse error:', (e as Error).message);
          // Ignore parse errors
        }
      }
    });
    const tabArray = Array.from(tabs);
    console.log('🎯 [CompareChatView] Final tabs array:', tabArray);
    return tabArray;
  };

  const modelTabs = getModelTabs();

  // If we have compare responses, show tabs view
  if (modelTabs.length > 0) {
    return (
      <div className="flex flex-col gap-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full" style={{ gridTemplateColumns: `repeat(${modelTabs.length}, 1fr)` }}>
            {modelTabs.map((tab) => (
              <TabsTrigger key={tab} value={tab} className="text-xs sm:text-sm">
                {tab}
              </TabsTrigger>
            ))}
          </TabsList>

          {modelTabs.map((tab) => (
            <TabsContent key={tab} value={tab}>
              <Card className="p-4">
                <MessagesPane
                  messages={processedMessages.filter((m) => m.modelName === tab || m.model === tab)}
                  onRegenerate={(id) => onRegenerate?.(tab, id)}
                  onFeedback={(id, value) => onFeedback?.(tab, id, value)}
                  onSavePrompt={onSavePrompt}
                />
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    );
  }

  // Fallback: show normal messages pane
  return (
    <MessagesPane
      messages={processedMessages}
      onRegenerate={(id) => onRegenerate?.(selectedModels[0]?.id, id)}
      onFeedback={(id, value) => onFeedback?.(selectedModels[0]?.id, id, value)}
      onSavePrompt={onSavePrompt}
    />
  );
};
