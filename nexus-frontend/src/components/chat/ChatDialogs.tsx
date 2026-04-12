import React from 'react';
import { FileManagerDialog } from '@/components/chat/file-manager-dialog';
import { PromptsDialog } from '@/components/chat/prompts-dialog';
import { SettingsDialog } from '@/components/chat/settings-dialog';
import { PreferencesDialog } from '@/components/chat/preferences-dialog';
import { SavePromptDialog } from '@/components/chat/SavePromptDialog';

export interface PromptItem {
  id: string;
  title: string;
  content: string;
  shorthand?: string;
  user_id?: string;
  created_at?: number | Date;
}

interface ChatDialogsProps {
  // File Manager
  isFileManagerOpen: boolean;
  onFileManagerOpenChange: (open: boolean) => void;
  userId: string;

  // Prompts
  isPromptsOpen: boolean;
  onPromptsOpenChange: (open: boolean) => void;
  promptSearch: string;
  onPromptSearch: (search: string) => void;
  prompts: PromptItem[];
  onSelectPrompt: (prompt: PromptItem) => void;
  onCopyPrompt: (content: string) => Promise<void>;
  onEditPrompt: (id: string, title: string, content: string, shorthand: string) => Promise<void>;
  onDeletePrompt: (id: string) => Promise<void>;

  // Settings
  isSettingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  compactMode: boolean;
  onToggleCompact: () => void;
  compareMode: boolean;
  onToggleCompare: () => void;

  // Preferences
  isPreferencesOpen: boolean;
  onPreferencesOpenChange: (open: boolean) => void;

  // Save Prompt
  isSavePromptOpen: boolean;
  onSavePromptOpenChange: (open: boolean) => void;
  promptToSave: { messageId: string; content: string };
  onSavePrompt: (title: string, content: string, shorthand: string) => Promise<void>;
  savedPrompts: PromptItem[];
}

/**
 * ChatDialogs
 * Centralized component for managing all dialogs/modals
 * Keeps BaseChatInterface cleaner by extracting dialog management
 */
export const ChatDialogs: React.FC<ChatDialogsProps> = ({
  isFileManagerOpen,
  onFileManagerOpenChange,
  userId,
  isPromptsOpen,
  onPromptsOpenChange,
  promptSearch,
  onPromptSearch,
  prompts,
  onSelectPrompt,
  onCopyPrompt,
  onEditPrompt,
  onDeletePrompt,
  isSettingsOpen,
  onSettingsOpenChange,
  compactMode,
  onToggleCompact,
  compareMode,
  onToggleCompare,
  isPreferencesOpen,
  onPreferencesOpenChange,
  isSavePromptOpen,
  onSavePromptOpenChange,
  promptToSave,
  onSavePrompt,
  savedPrompts,
}) => {
  return (
    <>
      <FileManagerDialog
        open={isFileManagerOpen}
        onOpenChange={onFileManagerOpenChange}
        userId={userId}
      />

      <PromptsDialog
        open={isPromptsOpen}
        onOpenChange={onPromptsOpenChange}
        search={promptSearch}
        onSearch={onPromptSearch}
        prompts={prompts}
        onSelect={onSelectPrompt}
        onCopy={onCopyPrompt}
        onEdit={onEditPrompt}
        onDelete={onDeletePrompt}
      />

      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={onSettingsOpenChange}
        compact={compactMode}
        onToggleCompact={onToggleCompact}
        compareMode={compareMode}
        onToggleCompare={onToggleCompare}
      />

      <PreferencesDialog
        open={isPreferencesOpen}
        onOpenChange={onPreferencesOpenChange}
      />

      <SavePromptDialog
        open={isSavePromptOpen}
        onOpenChange={onSavePromptOpenChange}
        content={promptToSave.content}
        onSave={onSavePrompt}
        savedPrompts={savedPrompts}
      />
    </>
  );
};
