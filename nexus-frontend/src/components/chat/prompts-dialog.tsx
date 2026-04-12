import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Search, Copy, Edit2, Trash2, Check, X } from "lucide-react";
import { useEntitlement } from "@/hooks/useEntitlement";
import { Progress } from "@/components/ui/progress";

export interface PromptItem {
  id: string;         // Maps to _id or prompt_id from database
  title: string;
  content: string;    // Maps to prompt field from database
  prompt?: string;    // Alternative field name from database
  shorthand?: string; // Optional shorthand for slash commands
}

interface PromptsDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  search: string;
  onSearch: (v: string) => void;
  prompts: PromptItem[];
  savedCount?: number | null;
  onSelect: (p: PromptItem) => void;
  onCopy?: (content: string) => void;
  onEdit?: (id: string, title: string, content: string, shorthand: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const PromptsDialog: React.FC<PromptsDialogProps> = ({
  open,
  onOpenChange,
  search,
  onSearch,
  prompts,
  savedCount,
  onSelect,
  onCopy,
  onEdit,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editShorthand, setEditShorthand] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const { getUsage, refreshUsage } = useEntitlement();
  const usage = getUsage('limits.prompts_saved');

  // Refresh usage when dialog opens
  useEffect(() => {
    if (open) {
      refreshUsage();
    }
  }, [open, refreshUsage]);

  // Debug: Log incoming prompts data
  React.useEffect(() => {
    console.log('📋 [PromptsDialog] Component - prompts.length:', prompts.length);
    console.log('📋 [PromptsDialog] Full prompts object:', prompts);
    if (prompts.length > 0) {
      console.log('📋 [PromptsDialog] Prompts breakdown:');
      prompts.forEach((p, idx) => {
        console.log(`  [${idx}] id=${p.id}, title=${p.title}, shorthand=${p.shorthand}`);
      });
    }
  }, [prompts]);

  const handleCopy = async (content: string, promptId: string) => {
    try {
      const textToCopy = content || '';
      if (onCopy) {
        onCopy(textToCopy);
      } else {
        await navigator.clipboard.writeText(textToCopy);
      }
      setCopiedId(promptId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  const handleEdit = (prompt: PromptItem) => {
    setEditingId(prompt.id);
    setEditTitle(prompt.title);
    setEditContent(prompt.content || prompt.prompt || '');
    setEditShorthand(prompt.shorthand || '');
  };

  const handleSaveEdit = async () => {
    if (editingId && onEdit) {
      // Check for duplicate shorthand (excluding current prompt)
      const isDuplicate = prompts.some((p: PromptItem) => 
        p.id !== editingId && 
        (p.shorthand || '').toLowerCase() === editShorthand.toLowerCase()
      );
      
      if (isDuplicate) {
        setEditError(`Shorthand "/${editShorthand}" is already in use`);
        return;
      }
      
      try {
        setEditError(null);
        await onEdit(editingId, editTitle, editContent, editShorthand);
        setEditingId(null);
        setEditTitle("");
        setEditContent("");
        setEditShorthand("");
      } catch (error) {
        console.error("Failed to edit prompt:", error);
        setEditError("Failed to save changes");
      }
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditTitle("");
    setEditContent("");
    setEditShorthand("");
    setEditError(null);
  };

  const handleDelete = async (promptId: string) => {
    if (onDelete) {
      setDeletingId(promptId);
      try {
        await onDelete(promptId);
      } catch (error) {
        console.error("Failed to delete prompt:", error);
      } finally {
        setDeletingId(null);
      }
    }
  };
  const filtered = prompts.filter(
    (p) => {
      const content = p.content || p.prompt || '';
      return (
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        content.toLowerCase().includes(search.toLowerCase())
      );
    }
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Saved Prompts</DialogTitle>
          <DialogDescription>
            <span className="block mb-2">Manage your personal saved prompts.</span>
            {usage && (
              <div className="bg-muted/30 p-2 rounded-md border border-border/50">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                    Storage: {usage.current} / {usage.limit} prompts
                  </span>
                  <span className="text-[10px] font-mono font-bold text-primary">
                    {Math.round((usage.current / usage.limit) * 100)}%
                  </span>
                </div>
                <Progress 
                  value={(usage.current / usage.limit) * 100} 
                  className={`h-1 ${usage.current >= usage.limit ? 'bg-destructive/20' : ''}`}
                />
                {usage.current >= usage.limit && (
                  <p className="text-[11px] text-red-500 dark:text-red-400 mt-2 font-semibold italic animate-pulse">
                    Limit reached. Delete old prompts to save new ones.
                  </p>
                )}
              </div>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="relative">
            <Input
              placeholder="Search prompts..."
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              className="pl-8"
            />
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-2 max-h-60 overflow-auto pr-1 thin-scrollbar">
            {prompts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">
                No saved prompts yet.
              </p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                No results for your search.
              </p>
            ) : (
              filtered.map((p) => (
                <Card key={p.id} className=" transition group">
                  {editingId === p.id ? (
                    <CardContent className="p-3 space-y-3">
                      <Input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Prompt title..."
                        className="text-sm"
                      />
                      <Input
                        value={editShorthand}
                        onChange={(e) => setEditShorthand(e.target.value.toLowerCase().replace(/\s/g, ''))}
                        placeholder="Shorthand (e.g., eod, sum)..."
                        className="text-sm"
                        maxLength={20}
                      />
                      {editError && (
                        <p className="text-xs text-destructive">{editError}</p>
                      )}
                      <Textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        placeholder="Prompt content..."
                        className="text-sm resize-none"
                        rows={3}
                      />
                      <div className="flex items-center gap-2 justify-end">
                        <Button
                          size="sm"
                          onClick={handleSaveEdit}
                          className="h-7 px-3"
                        >
                          <Check className="h-3 w-3 mr-1" />
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleCancelEdit}
                          className="h-7 px-3"
                        >
                          <X className="h-3 w-3 mr-1" />
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  ) : (
                    <CardContent className="p-3 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="flex-1 cursor-pointer"
                          onClick={() => {
                            onSelect(p);
                            onOpenChange(false);
                          }}
                        >
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium leading-none truncate">
                              {p.title}
                            </p>
                            {p.shorthand && (
                              <span className="text-xs font-mono font-bold text-primary-foreground bg-primary px-2 py-0.5 rounded whitespace-nowrap">
                                /{p.shorthand}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                            {p.content || p.prompt || 'No content'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopy(p.content || p.prompt || '', p.id);
                            }}
                            className="h-6 w-6 p-0"
                            title="Copy content"
                          >
                            {copiedId === p.id ? (
                              <Check className="h-3 w-3 text-green-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(p);
                            }}
                            className="h-6 w-6 p-0"
                            title="Edit prompt"
                          >
                            <Edit2 className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(p.id);
                            }}
                            className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                            title="Delete prompt"
                            disabled={deletingId === p.id}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
