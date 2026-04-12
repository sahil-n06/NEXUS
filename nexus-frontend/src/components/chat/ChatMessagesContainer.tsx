import React, { useRef, useEffect, useState } from 'react';
import { MessagesPane } from '@/components/chat/MessagesPane';
import { CompareChatView } from '@/components/Compare/CompareChatView';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  modelName?: string;
  status?: "streaming" | "done" | "error" | "finalizing";
  error?: string;
  attachedFiles?: any[];
  is_comparing?: number;
  isSkeleton?: boolean;
  isStreaming?: boolean;
  isTemporary?: boolean;
}

interface ChatMessagesContainerProps {
  messages: Message[];
  compareMode: boolean;
  isStreaming: boolean;
  onSavePrompt?: (messageId: string, content: string) => Promise<void>;
  onRegenerate?: (modelId: string, messageId: string) => void;
  onFeedback?: (modelId: string, messageId: string, value: "up" | "down") => void;
}

/**
 * ChatMessagesContainer
 * Handles display of messages in either compare mode (tabs) or single mode
 * Manages scroll behavior and scroll-to-bottom button visibility
 */
export const ChatMessagesContainer: React.FC<ChatMessagesContainerProps> = ({
  messages,
  compareMode,
  isStreaming,
  onSavePrompt,
  onRegenerate,
  onFeedback,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages.length]);

  // Detect scroll position to show/hide scroll-to-bottom button
  useEffect(() => {
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      // Show button if user scrolled up even slightly (more than 50px from bottom)
      const shouldShow = distanceFromBottom > 50;
      setShowScrollButton(shouldShow);
    };

    scrollContainer.addEventListener('scroll', handleScroll);
    handleScroll(); // Check initial position

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
    };
  }, [messages.length]);

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth'
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 w-full relative">
      {/* Messages Container */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(156, 163, 175, 0.5) transparent' }}
      >
        <div className="w-full">
          {compareMode ? (
            <CompareChatView
              messages={messages.map(msg => ({
                ...msg,
                sender: msg.role,
                text: msg.content
              }))}
              onRegenerate={onRegenerate}
              onFeedback={onFeedback}
              onSavePrompt={onSavePrompt}
            />
          ) : (
            <MessagesPane
              messages={messages.map(msg => ({
                ...msg,
                sender: msg.role,
                text: msg.content
              }))}
              onSavePrompt={onSavePrompt}
            />
          )}
        </div>
        <div ref={bottomAnchorRef} />
      </div>

      {/* Scroll to Bottom Button */}
      {showScrollButton && (
        <div className="absolute bottom-4 right-4 z-10">
          <Button
            variant="outline"
            size="icon"
            onClick={scrollToBottom}
            className="rounded-full shadow-lg hover:shadow-xl transition-all"
            title="Scroll to bottom"
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
};
