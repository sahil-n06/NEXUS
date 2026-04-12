import React from "react";
import { Button } from "@/components/ui/button";
import { FileText, Upload } from "lucide-react";

interface AttachmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectLocal: () => void;
}

export const AttachmentDialog: React.FC<AttachmentDialogProps> = ({
  open,
  onOpenChange,
  onSelectLocal,
}) => {
  if (!open) return null;

  const handleLocalFile = () => {
    onSelectLocal();
    onOpenChange(false);
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-40" 
        onClick={() => onOpenChange(false)}
      />
      
      {/* Dropdown menu */}
      <div className="absolute bottom-12 left-0 z-50 w-56 bg-background border border-border rounded-lg shadow-lg overflow-hidden">
        {/* Local File Option */}
        <button
          onClick={handleLocalFile}
          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
            <FileText className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-left flex-1">
            <div className="font-medium text-sm">Local File</div>
            <div className="text-xs text-muted-foreground">
              Upload from device
            </div>
          </div>
        </button>

        {/* Future options placeholder */}
        <div className="border-t border-border p-3">
          <div className="text-center text-xs text-muted-foreground">
            More options coming soon
          </div>
        </div>
      </div>
    </>
  );
};