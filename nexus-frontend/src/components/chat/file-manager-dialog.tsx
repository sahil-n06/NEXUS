import React, { useEffect, useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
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
import { Folder, Search, Upload, FileText, Trash2, Eye, Loader2, CheckCircle2, AlertCircle, Plus } from "lucide-react";
import { useFileManager, type FileItem } from "@/hooks/useFileManager";
import { useEntitlement } from "@/hooks/useEntitlement";
import { Progress } from "@/components/ui/progress";

interface FileManagerDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string;
  onSelectFile?: (file: FileItem) => void;
}

export const FileManagerDialog: React.FC<FileManagerDialogProps> = ({
  open,
  onOpenChange,
  userId,
  onSelectFile,
}) => {
  const [search, setSearch] = useState("");
  const {
    files,
    loading,
    totalStorage,
    fileCount,
    loadFiles,
    uploadFile,
    deleteFile,
    openFile,
    getFileContent,
  } = useFileManager(userId);

  const { getUsage, refreshUsage, getLimit } = useEntitlement();
  const usage = getUsage('limits.file_uploads_per_day');
  const sizeLimitMb = getLimit('limits.file_size_mb', 2);

  // Load files when dialog opens
  useEffect(() => {
    if (open && userId) {
      loadFiles();
      refreshUsage();
    }
  }, [open, userId, loadFiles, refreshUsage]);

  // File upload with dropzone
  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    for (const file of acceptedFiles) {
      const result = await (window as any).electronAPI?.files?.selectFile();

      if (result?.success && result.data) {
        await uploadFile({
          userId,
          filePath: result.data,
          originalName: file.name,
          mimeType: file.type
        });
      }
    }
  }, [userId, uploadFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    noClick: true, // We'll handle click manually
  });

  const handleUploadClick = async () => {
    const result = await (window as any).electronAPI?.files?.selectFile([
      { name: 'Documents', extensions: ['docx', 'doc', 'txt', 'md'] },
      { name: 'Spreadsheets', extensions: ['csv', 'xlsx', 'xls'] },
      { name: 'All Files', extensions: ['*'] }
    ]);

    if (result?.success && result.data) {
      const fileName = result.data.split(/[/\\]/).pop() || 'file';
      await uploadFile({
        userId,
        filePath: result.data,
        originalName: fileName,
        mimeType: 'application/octet-stream'
      });
    }
  };

  const handleDelete = async (fileId: string) => {
    if (confirm('Are you sure you want to delete this file?')) {
      await deleteFile(fileId, false);
    }
  };

  const handleView = async (file: FileItem) => {
    if (file.hasParsedContent) {
      const content = await getFileContent(file.id);
      if (content) {
        // Show content in modal or pass to parent
        console.log('File content:', content);
      }
    } else {
      // Open file in system default app
      await openFile(file.id);
    }
  };

  const handleSelect = (file: FileItem) => {
    if (onSelectFile) {
      onSelectFile(file);
      onOpenChange(false);
    }
  };

  const filteredFiles = files.filter((f) =>
    f.name.toLowerCase().includes(search.toLowerCase())
  );

  const fmtSize = (n: number) => {
    if (n <= 0) return "0 Bytes";
    const units = ["Bytes", "KB", "MB", "GB", "TB"];
    let i = 0;
    let val = n;
    while (val >= 1024 && i < units.length - 1) {
      val /= 1024;
      i++;
    }
    return `${val.toFixed(val < 10 ? 2 : 1)} ${units[i]}`;
  };

  const getFileIcon = (file: FileItem) => {
    if (file.hasParsedContent) {
      return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    }
    return <FileText className="h-4 w-4 text-gray-400" />;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>File Manager</DialogTitle>
          <DialogDescription>
            <span className="block mb-2">Manage your uploaded files • {fileCount} file{fileCount === 1 ? "" : "s"} • {fmtSize(totalStorage)} total</span>
            {usage && (
              <div className="bg-muted/30 p-2 rounded-md border border-border/50">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                    Daily Uploads: {usage.current} / {usage.limit} files
                  </span>
                  <span className="text-[10px] text-muted-foreground font-medium">
                    Max size: {sizeLimitMb}MB per file
                  </span>
                </div>
                <Progress
                  value={(usage.current / usage.limit) * 100}
                  className={`h-1 ${usage.current >= usage.limit ? 'bg-destructive/20' : ''}`}
                />
                {usage.current >= usage.limit && (
                  <p className="text-[11px] text-red-500 dark:text-red-400 mt-2 font-semibold italic animate-pulse flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    Daily upload limit reached. Come back tomorrow for more.
                  </p>
                )}
              </div>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Upload Area */}
          {/* <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
            onClick={handleUploadClick}
          >
            <input {...getInputProps()} />
            <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm font-medium">
              {isDragActive ? 'Drop files here' : 'Click to upload or drag and drop'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              DOCX, TXT, CSV, XLSX, MD supported
            </p>
          </div> */}

          {/* Search */}
          <div className="relative">
            <Input
              placeholder="Search files..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          </div>

          {/* Files List */}
          {loading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : files.length === 0 ? (
            <div className="border rounded-md p-8 flex flex-col items-center justify-center text-center gap-2 text-muted-foreground">
              <Folder className="h-10 w-10 opacity-40" />
              <p className="text-sm">No files uploaded</p>
              <p className="text-xs">Upload some files to get started</p>
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="border rounded-md p-8 flex flex-col items-center justify-center text-center gap-2 text-muted-foreground">
              <Folder className="h-10 w-10 opacity-40" />
              <p className="text-sm">No results for your search</p>
              <p className="text-xs">Try another term</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-auto pr-1 thin-scrollbar">
              {filteredFiles.map((file, idx) => (
                <div
                  key={`file-${file.id}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-accent/40 transition text-sm"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {getFileIcon(file)}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {fmtSize(file.size)}
                        {file.uploadDate && (
                          <span className="ml-2">
                            • {new Date(file.uploadDate).toLocaleDateString()}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSelect(file)}
                      className="gap-2 flex items-center"
                      title="Add file to message"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(file.id)}
                      className="text-red-500 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
