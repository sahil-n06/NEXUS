import React from "react";
import { FileText, File, Image, Archive } from "lucide-react";

interface AttachedFile {
  name: string;
  size: number;
  mimeType: string;
}

interface FileAttachmentDisplayProps {
  files: AttachedFile[];
  compact?: boolean;
}

export const FileAttachmentDisplay: React.FC<FileAttachmentDisplayProps> = ({ 
  files, 
  compact = false 
}) => {
  // 🛡️ Safety check to prevent crash if 'files' is not an array (e.g., object or null)
  if (!Array.isArray(files) || files.length === 0) {
    if (files && !Array.isArray(files)) {
      console.warn('[FileAttachmentDisplay] Expected array but received:', typeof files, files);
    }
    return null;
  }

  const getFileIcon = (mimeType: string, fileName: string) => {
    if (mimeType.startsWith('image/')) {
      return <Image className="h-4 w-4" />;
    }
    if (mimeType.includes('pdf') || mimeType.includes('document') || 
        fileName.endsWith('.pdf') || fileName.endsWith('.docx') || fileName.endsWith('.doc')) {
      return <FileText className="h-4 w-4" />;
    }
    if (mimeType.includes('zip') || mimeType.includes('rar') || 
        fileName.endsWith('.zip') || fileName.endsWith('.rar')) {
      return <Archive className="h-4 w-4" />;
    }
    return <File className="h-4 w-4" />;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (compact) {
    return (
      <div className="flex flex-wrap gap-2 mb-3">
        {files.map((file, index) => (
          <div
            key={index}
            className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-md px-3 py-2 text-sm text-primary font-medium shadow-sm"
          >
            {getFileIcon(file.mimeType, file.name)}
            <span className="truncate max-w-[120px]" title={file.name}>
              {file.name}
            </span>
            <span className="text-xs opacity-70">
              ({formatFileSize(file.size)})
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2 mb-3 p-2 bg-muted/20 rounded-lg border">
      {files.map((file, index) => (
        <div
          key={index}
          className="flex items-center gap-2 bg-background rounded-md px-3 py-2 border shadow-sm min-w-0"
        >
          <div className="text-muted-foreground shrink-0">
            {getFileIcon(file.mimeType, file.name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-medium text-sm truncate" title={file.name}>
              {file.name}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatFileSize(file.size)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default FileAttachmentDisplay;