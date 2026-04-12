import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Paperclip, Send, X, FileText, Globe, Lock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fileService } from "@/services/files.service";
import { ensurePlatformWebSearchReady } from "@/services/macWebSearchSetup.service";
import { AttachmentDialog } from "./AttachmentDialog";
import { CommandPalettePortal, CommandPaletteItem } from "./CommandPalettePortal";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useEntitlement } from "@/hooks/useEntitlement";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { isMac } from "@/utils/platform";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface AttachedFile {
  path: string;
  name: string;
  size: number;
  mimeType: string;
  content?: string;
}

interface Props {
  onSend: (text: string, model?: string, files?: AttachedFile[], enableWebSearch?: boolean) => Promise<void> | void;
  selectedModel: string;
  onModelChange?: (model: string) => void;
  userId?: string;
  conversationId?: string;
  savedPrompts?: any[];
  compareMode?: boolean;
  onSetAddFileRef?: (addFileFn: (file: AttachedFile) => void) => void;
}

export const Composer: React.FC<Props> = ({ onSend, selectedModel, userId, conversationId, savedPrompts = [], compareMode = false, onSetAddFileRef }) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { canAccess } = useEntitlement();
  const hasFileUploadAccess = canAccess('features.file_upload');
  const hasWebSearchAccess = canAccess('features.web_search');

  const [text, setText] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const [isAttaching, setIsAttaching] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [mcpEnabled, setMcpEnabled] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [showMacWebSearchConfirm, setShowMacWebSearchConfirm] = useState(false);
  const [isPreparingMacWebSearch, setIsPreparingMacWebSearch] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { isOnline } = useNetworkStatus();

  // Disable web search when offline
  useEffect(() => {
    if (!isOnline && mcpEnabled) {
      setMcpEnabled(false);
    }
  }, [isOnline, mcpEnabled]);

  // Register setAttachedFiles callback with parent component
  useEffect(() => {
    if (onSetAddFileRef) {
      onSetAddFileRef((file: AttachedFile) => {
        setAttachedFiles(prev => [...prev, file]);
      });
    }
  }, [onSetAddFileRef]);

  // Slash command state
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [commandItems, setCommandItems] = useState<CommandPaletteItem[]>([]);
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
  const [slashStartIndex, setSlashStartIndex] = useState(-1);
  const [palettePosition, setPalettePosition] = useState({ top: 0, left: 0, width: 0 });

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // Close command palette when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        showCommandPalette &&
        textareaRef.current &&
        !textareaRef.current.contains(event.target as Node) &&
        !(event.target as Element).closest('[data-command-palette]')
      ) {
        setShowCommandPalette(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showCommandPalette]);

  const send = async () => {
    const t = text.trim();
    if (!t && attachedFiles.length === 0) return;

    // Capture files before clearing
    const filesToSend = [...attachedFiles];

    // Clear input immediately for responsive UX (don't wait for model to finish)
    setText("");
    setAttachedFiles([]);
    setShowCommandPalette(false);

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    // Set searching state if web search is enabled
    if (mcpEnabled) {
      setIsSearching(true);
    }

    try {
      await onSend(t, selectedModel, filesToSend, mcpEnabled);
    } finally {
      setIsSearching(false);
    }
  };

  // Detect slash command and show palette
  const detectSlashCommand = (newText: string, cursorPos: number) => {
    const beforeCursor = newText.substring(0, cursorPos);
    const lastSlashIndex = beforeCursor.lastIndexOf('/');

    // No slash found
    if (lastSlashIndex === -1) {
      if (showCommandPalette) {
        setShowCommandPalette(false);
      }
      return;
    }

    // Check slash is at start or after space (not in middle of word)
    const isAtStart = lastSlashIndex === 0;
    const hasSpaceBefore = lastSlashIndex > 0 && /\s/.test(beforeCursor[lastSlashIndex - 1]);

    if (!isAtStart && !hasSpaceBefore) {
      setShowCommandPalette(false);
      return;
    }

    // Get text after slash (up to cursor)
    const textAfterSlash = beforeCursor.substring(lastSlashIndex + 1);

    // Don't show if there's a space after slash OR if slash is not the last word
    if (textAfterSlash.includes(' ')) {
      if (showCommandPalette) {
        setShowCommandPalette(false);
      }
      return;
    }

    // Valid slash command - filter prompts
    const query = textAfterSlash.toLowerCase();
    setSlashStartIndex(lastSlashIndex);

    // Filter saved prompts by shorthand, title, or content
    if (!savedPrompts || savedPrompts.length === 0) {
      setShowCommandPalette(false);
      return;
    }

    const filtered = savedPrompts
      .filter((p: any) => {
        if (!query) return true; // Show all if just "/"

        const shorthand = (p.shorthand || '').toLowerCase();
        const title = (p.title || '').toLowerCase();

        return shorthand.startsWith(query) || title.toLowerCase().includes(query);
      })
      .slice(0, 10)
      .map((p: any) => ({
        _id: p._id || p.id,
        title: p.title,
        prompt: p.content || p.prompt || '',
        shorthand: p.shorthand
      }));

    if (filtered.length > 0) {
      // SIMPLE position calculation - always above textarea
      if (textareaRef.current) {
        const rect = textareaRef.current.getBoundingClientRect();

        // Position just above textarea (close proximity)
        const paletteHeight = 300; // Estimated palette height
        const gap = 8; // Small gap between palette and textarea
        const top = Math.max(10, rect.top - paletteHeight - gap);

        setPalettePosition({
          top: top,
          left: rect.left,
          width: rect.width
        });
      }

      setCommandItems(filtered);
      setSelectedCommandIndex(0);
      setShowCommandPalette(true);
    } else {
      setShowCommandPalette(false);
    }
  };

  // Handle prompt selection - replace /shorthand with full prompt
  const handleCommandSelect = (item: CommandPaletteItem) => {
    if (slashStartIndex === -1 || !textareaRef.current) return;

    const before = text.substring(0, slashStartIndex);
    const after = text.substring(textareaRef.current.selectionStart);

    // Replace /shorthand with the full prompt content
    const newText = before + item.prompt + after;
    setText(newText);
    setShowCommandPalette(false);
    setSlashStartIndex(-1);

    // Focus and position cursor after inserted text
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const cursorPos = before.length + item.prompt.length;
        textareaRef.current.setSelectionRange(cursorPos, cursorPos);

        // Auto-resize
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
      }
    }, 0);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Handle command palette navigation
    if (showCommandPalette && commandItems.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCommandIndex(prev =>
          prev < commandItems.length - 1 ? prev + 1 : 0
        );
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCommandIndex(prev =>
          prev > 0 ? prev - 1 : commandItems.length - 1
        );
        return;
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (commandItems[selectedCommandIndex]) {
          handleCommandSelect(commandItems[selectedCommandIndex]);
        }
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowCommandPalette(false);
        return;
      }
    }

    // Normal enter to send (when palette closed)
    if (e.key === 'Enter' && !e.shiftKey && !showCommandPalette) {
      e.preventDefault();
      void send();
    }
  };

  const handleAttachClick = () => {
    if (attachedFiles.length >= 2) {
      alert('Maximum 2 files allowed');
      return;
    }
    setShowDialog(true);
  };

  const handleLocalFileSelect = async () => {
    setIsAttaching(true);
    try {
      // Try Electron file dialog first
      if ((window as any).electronAPI?.files?.selectFile) {
        const result = await (window as any).electronAPI.files.selectFile([
          { name: 'Text Files', extensions: ['txt', 'md'] },
          { name: 'Documents', extensions: ['pdf', 'docx', 'doc'] },
          { name: 'All Files', extensions: ['*'] },
        ]);

        if (result.success && result.data) {
          const fileInfo = await (window as any).electronAPI.files?.getFileInfo?.(result.data);

          if (fileInfo?.success) {
            const file: AttachedFile = {
              path: result.data,
              name: fileInfo.data.name,
              size: fileInfo.data.size,
              mimeType: fileInfo.data.mimeType
            };

            // Read content for text files
            if (fileInfo.data.mimeType.startsWith('text/') || fileInfo.data.mimeType.includes('json')) {
              const contentResult = await (window as any).electronAPI.files?.readFile?.(result.data);
              if (contentResult?.success) {
                file.content = contentResult.data;
              }
            }

            // Save file to file manager if userId is available
            if (userId) {
              try {
                await fileService.uploadFile({
                  userId,
                  filePath: result.data,
                  originalName: fileInfo.data.name,
                  mimeType: fileInfo.data.mimeType,
                  conversationId,
                });
                console.log('📁 File saved to file manager:', fileInfo.data.name);
              } catch (saveError) {
                console.warn('⚠️ Failed to save file to manager:', saveError);
              }
            }

            setAttachedFiles(prev => [...prev, file]);
          }
        } else if (result.error && !result.error.includes('No file selected')) {
          alert(result.error);
        }
      } else {
        // Fallback to web file input
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.txt,.md,.json,.pdf,.docx,.doc';
        input.onchange = async (e: any) => {
          const fileList = e.target.files as FileList;
          if (fileList && fileList.length > 0) {
            const file = fileList[0];

            if (file.size > 2 * 1024 * 1024) {
              alert('File size exceeds 2MB limit');
              return;
            }

            const reader = new FileReader();
            reader.onload = async (event) => {
              const attachedFile: AttachedFile = {
                path: file.name,
                name: file.name,
                size: file.size,
                mimeType: file.type || 'application/octet-stream',
                content: event.target?.result as string
              };

              setAttachedFiles(prev => [...prev, attachedFile]);
            };

            if (file.type.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.md') || file.name.endsWith('.json')) {
              reader.readAsText(file);
            } else {
              reader.readAsDataURL(file);
            }
          }
        };
        input.click();
      }
    } catch (error) {
      console.error('Error attaching file:', error);
      alert('Failed to attach file');
    } finally {
      setIsAttaching(false);
      setShowDialog(false);
    }
  };

  const removeFile = (index: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleMacWebSearchEnable = async () => {
    setShowMacWebSearchConfirm(false);
    setIsPreparingMacWebSearch(true);

    const result = await ensurePlatformWebSearchReady();

    if (result.success) {
      setMcpEnabled(true);
      toast({
        title: "Web Search Enabled",
        description: "Done, enjoy web search with internet.",
      });
    } else {
      toast({
        title: "Web Search Setup Failed",
        description: result.error || "Unable to enable web search right now.",
        variant: "destructive",
      });
    }

    setIsPreparingMacWebSearch(false);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="p-4 space-y-2 relative">
      {/* Attached Files and Model Info Bar */}
      {(attachedFiles.length > 0 || selectedModel) && (
        <div className="flex items-center gap-2 px-1 overflow-x-auto scrollbar-hide">
          {selectedModel && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
              <span>{compareMode ? "mode:" : "using:"}</span>
              <Badge variant={compareMode ? "default" : "outline"} className="text-xs font-normal">
                {compareMode ? "Compare Mode" : selectedModel}
              </Badge>
            </div>
          )}

          {attachedFiles.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Files:</span>
              {attachedFiles.map((file, index) => (
                <div
                  key={index}
                  className="flex items-center gap-1 bg-muted/50 border rounded-md px-2 py-1 text-xs whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3 w-3 text-muted-foreground" />
                  <span className="font-medium">{file.name}</span>
                  <span className="text-muted-foreground">({formatFileSize(file.size)})</span>
                  <button
                    onClick={() => removeFile(index)}
                    className="text-muted-foreground hover:text-foreground ml-1"
                    title="Remove file"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unified Input Container */}
      <div className="relative flex flex-col border border-input rounded-md px-3 py-2 bg-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">

        {/* Text Input */}
        <textarea
          ref={textareaRef}
          className="resize-none bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none min-h-[20px] max-h-[200px] w-full overflow-auto"
          placeholder="Send a message. Type / for prompts. Shift+Enter for newline."
          value={text}
          onChange={(e) => {
            const newText = e.target.value;
            setText(newText);

            const cursorPos = e.target.selectionStart || 0;
            detectSlashCommand(newText, cursorPos);

            // Auto-resize
            if (textareaRef.current) {
              textareaRef.current.style.height = 'auto';
              textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
            }
          }}
          onKeyDown={onKeyDown}
          onClick={(e) => {
            // Update palette position when clicking in textarea
            if (showCommandPalette && textareaRef.current) {
              setTimeout(() => {
                const cursorPos = textareaRef.current?.selectionStart || 0;
                detectSlashCommand(text, cursorPos);
              }, 0);
            }
          }}
        // rows={1}
        />

        <div className="flex justify-between items-center gap-2">
          <div className="flex gap-2">
            {/* Attach Button */}
            <div className="relative shrink-0">
              <button
                onClick={() => {
                  handleAttachClick();
                }}
                disabled={(isAttaching || attachedFiles.length >= 2)}
                title={attachedFiles.length >= 2 ? "Maximum 2 files allowed" : "Attach file (max 2MB)"}
                className={`text-muted-foreground hover:text-foreground transition-colors p-1 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-accent`}
              >
                <div className="relative">
                  <Paperclip className={`h-5 w-5 ${isAttaching ? 'animate-pulse' : ''} ${!hasFileUploadAccess ? 'opacity-40' : ''} mt-1`} />
                </div>
              </button>

              <AttachmentDialog
                open={showDialog}
                onOpenChange={setShowDialog}
                onSelectLocal={handleLocalFileSelect}
              />
            </div>

            {/* MCP Web Search Toggle */}
            <button
              onClick={() => {
                if (!isOnline) {
                  return;
                }

                if (isMac && !mcpEnabled) {
                  setShowMacWebSearchConfirm(true);
                  return;
                }

                setMcpEnabled(prev => !prev);
              }}
              disabled={(!isOnline && hasWebSearchAccess) || isPreparingMacWebSearch}
              aria-pressed={mcpEnabled}
              className={`
                  flex items-center gap-2 py-1 px-3 shrink-0 rounded-full 
                  transition-all duration-200 border 
                  focus:outline-none focus:ring-2 focus:ring-primary/40
                  ${!isOnline
                  ? 'text-muted-foreground opacity-50 cursor-not-allowed border-muted'
                  : mcpEnabled
                    ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                    : 'bg-transparent text-muted-foreground border-muted hover:bg-muted/40 hover:text-foreground'
                }
`}
            >
              {isPreparingMacWebSearch ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Globe className="h-4 w-4" />
              )}
              Search
            </button>
          </div>

          {/* Send Button */}
          <button
            onClick={send}
            disabled={!text.trim() && attachedFiles.length === 0}
            className="shrink-0 p-2 rounded-md btn-brand text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            title="Send message"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Command Palette Portal - Shows saved prompts when / is typed */}
      {showCommandPalette && commandItems.length > 0 && (
        <CommandPalettePortal
          items={commandItems}
          selectedIndex={selectedCommandIndex}
          onSelect={handleCommandSelect}
          position={palettePosition}
        />
      )}

      <AlertDialog open={showMacWebSearchConfirm} onOpenChange={setShowMacWebSearchConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enable Web Search?</AlertDialogTitle>
            <AlertDialogDescription>
              We will prepare web search services in the background. This can take a few moments on first run.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleMacWebSearchEnable}>
              Proceed
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};