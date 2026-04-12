import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

interface SavePromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: string;
  onSave: (title: string, content: string, shorthand: string) => Promise<void>;
  savedPrompts?: any[];
}

export function SavePromptDialog({
  open,
  onOpenChange,
  content,
  onSave,
  savedPrompts = [],
}: SavePromptDialogProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState(
    content.length > 50 ? content.slice(0, 47) + "..." : content
  );
  const [shorthand, setShorthand] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) {
      toast({
        title: "Error",
        description: "Please enter a title for your prompt",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSaving(true);
      
      // Auto-generate shorthand from first letter if empty
      const finalShorthand = shorthand.trim() || title.charAt(0).toLowerCase();
      
      // Check for duplicate shorthand
      const isDuplicate = savedPrompts?.some((p: any) => 
        (p.shorthand || '').toLowerCase() === finalShorthand.toLowerCase()
      );
      
      if (isDuplicate) {
        toast({
          title: "Duplicate Shorthand",
          description: `The shorthand "/${finalShorthand}" is already in use. Please choose a different one.`,
          variant: "destructive",
        });
        setIsSaving(false);
        return;
      }
      
      await onSave(title, content, finalShorthand);
      
      // Reset form
      setTitle(content.length > 50 ? content.slice(0, 47) + "..." : content);
      setShorthand("");
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save prompt. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Save Prompt</DialogTitle>
          <DialogDescription>
            Save this prompt for quick access using slash commands (/).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Title Input */}
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              placeholder="Enter a title for your prompt"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          {/* Shorthand Input */}
          <div className="space-y-2">
            <Label htmlFor="shorthand">
              Shorthand <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <Input
              id="shorthand"
              placeholder="e.g., eod, sum, fix"
              value={shorthand}
              onChange={(e) => setShorthand(e.target.value.toLowerCase().replace(/\s/g, ''))}
              maxLength={20}
            />
            <p className="text-xs text-muted-foreground">
              Type "/{shorthand || title.charAt(0).toLowerCase()}" to quickly insert this prompt.
              {!shorthand && " If left empty, the first letter will be used."}
            </p>
          </div>

          {/* Content Preview */}
          <div className="space-y-2">
            <Label htmlFor="content">Prompt Content</Label>
            <Textarea
              id="content"
              value={content}
              readOnly
              className="min-h-[100px] resize-none bg-muted"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save Prompt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
