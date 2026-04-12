/**
 * File Manager Hook
 * Manages file operations and state for the file manager dialog
 */

import { useState, useCallback } from 'react';
import { fileService, type FileItem, type FileUploadRequest, type FileManagerStats } from '@/services/files.service';

export { type FileItem } from '@/services/files.service';

interface UseFileManagerReturn {
  // State
  files: FileItem[];
  loading: boolean;
  totalStorage: number;
  fileCount: number;
  
  // Actions
  loadFiles: () => Promise<void>;
  uploadFile: (request: FileUploadRequest) => Promise<void>;
  deleteFile: (fileId: string, deleteFromDisk?: boolean) => Promise<void>;
  openFile: (fileId: string) => Promise<void>;
  getFileContent: (fileId: string) => Promise<string | null>;
}

export function useFileManager(userId: string): UseFileManagerReturn {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<FileManagerStats>({ totalStorage: 0, fileCount: 0 });

  const loadFiles = useCallback(async () => {
    if (!userId) return;
    
    setLoading(true);
    try {
      const { files: fileList, stats: fileStats } = await fileService.getFiles(userId);
      setFiles(fileList);
      setStats(fileStats);
    } catch (error) {
      console.error('Failed to load files:', error);
      setFiles([]);
      setStats({ totalStorage: 0, fileCount: 0 });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const uploadFile = useCallback(async (request: FileUploadRequest) => {
    setLoading(true);
    try {
      const newFile = await fileService.uploadFile(request);
      setFiles(prev => [...prev, newFile]);
      setStats(prev => ({
        totalStorage: prev.totalStorage + newFile.size,
        fileCount: prev.fileCount + 1
      }));
    } catch (error) {
      console.error('Failed to upload file:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteFile = useCallback(async (fileId: string, deleteFromDisk: boolean = false) => {
    setLoading(true);
    try {
      const fileToDelete = files.find(f => String(f.id) === fileId);
      await fileService.deleteFile(fileId, deleteFromDisk);
      
      setFiles(prev => prev.filter(f => String(f.id) !== fileId));
      if (fileToDelete) {
        setStats(prev => ({
          totalStorage: Math.max(0, prev.totalStorage - fileToDelete.size),
          fileCount: Math.max(0, prev.fileCount - 1)
        }));
      }
    } catch (error) {
      console.error('Failed to delete file:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [files]);

  const openFile = useCallback(async (fileId: string) => {
    try {
      await fileService.openFile(fileId);
    } catch (error) {
      console.error('Failed to open file:', error);
      throw error;
    }
  }, []);

  const getFileContent = useCallback(async (fileId: string) => {
    try {
      return await fileService.getFileContent(fileId);
    } catch (error) {
      console.error('Failed to get file content:', error);
      return null;
    }
  }, []);

  return {
    // State
    files,
    loading,
    totalStorage: stats.totalStorage,
    fileCount: stats.fileCount,
    
    // Actions
    loadFiles,
    uploadFile,
    deleteFile,
    openFile,
    getFileContent,
  };
}