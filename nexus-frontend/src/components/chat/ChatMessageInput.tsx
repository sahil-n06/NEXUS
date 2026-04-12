import React, { useState } from 'react';

export interface AttachedFile {
  path: string;
  name: string;
  size: number;
  mimeType: string;
  content?: string;
}

interface ChatMessageInputProps {
  message: string;
  onMessageChange: (message: string) => void;
  onSend: (text: string, model?: string, files?: AttachedFile[]) => Promise<void>;
  isStreaming: boolean;
  isLoading: boolean;
  selectedModel: string;
  compareMode: boolean;
  onAttachFiles?: (files: AttachedFile[]) => void;
}

/**
 * ChatMessageInput
 * Handles message input and file attachments
 * Extracted from BaseChatInterface to reduce file size
 */
export const ChatMessageInput: React.FC<ChatMessageInputProps> = ({
  message,
  onMessageChange,
  onSend,
  isStreaming,
  isLoading,
  selectedModel,
  compareMode,
  onAttachFiles,
}) => {
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);

  const handleSend = async () => {
    if (!message.trim() && attachedFiles.length === 0) return;
    
    await onSend(message, selectedModel, attachedFiles);
    setAttachedFiles([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Send on Ctrl/Cmd + Enter
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="w-full border-t border-border/50 bg-background/80 backdrop-blur-sm p-4">
      {/* File Attachments Display */}
      {attachedFiles.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {attachedFiles.map((file, idx) => (
            <div
              key={idx}
              className="inline-flex items-center gap-2 px-3 py-1 bg-muted rounded-full text-sm"
            >
              <span className="truncate max-w-[200px]">{file.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFiles(attachedFiles.filter((_, i) => i !== idx))}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Message Input */}
      <div className="flex gap-3 items-end">
        <textarea
          value={message}
          onChange={(e) => onMessageChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            compareMode
              ? "Send message to compare models..."
              : selectedModel
                ? "Type your message..."
                : "Select a model first"
          }
          disabled={isLoading || isStreaming}
          className="flex-1 min-h-[44px] max-h-[200px] px-4 py-2 rounded-lg bg-input border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-primary resize-none"
        />

        <button
          onClick={handleSend}
          disabled={isLoading || isStreaming || (!message.trim() && attachedFiles.length === 0)}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isStreaming ? "Stop" : "Send"}
        </button>
      </div>
    </div>
  );
};
