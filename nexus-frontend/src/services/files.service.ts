/**
 * File Management Service
 * Handles file operations via Electron IPC ONLY
 * This is a completely OFFLINE feature - NO HTTP calls
 */

// NO axios import - this is offline only!
// import { axiosInstance } from './axios-instance';

export interface FileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadDate: string;
  userId: string;
  filePath: string;
  hasParsedContent: boolean;
  parsedContent?: string;
  originalName: string;
}

export interface FileUploadRequest {
  userId: string;
  filePath: string;
  originalName: string;
  mimeType: string;
  conversationId?: string;
  messageId?: string;
}

export interface FileManagerStats {
  totalStorage: number;
  fileCount: number;
}

class FileService {
  /**
   * Get all files for a user - OFFLINE ONLY via Electron IPC
   */
  async getFiles(userId: string): Promise<{ files: FileItem[], stats: FileManagerStats }> {
    try {
      console.log('[FileService] getFiles called for userId:', userId);

      if (!(window as any).electronAPI?.files?.getFiles) {
        console.error('[FileService] Electron API not available!');
        return {
          files: [],
          stats: { totalStorage: 0, fileCount: 0 }
        };
      }

      console.log('[FileService] Using Electron IPC for getFiles');
      const result = await (window as any).electronAPI.files.getFiles(userId);
      console.log('[FileService] IPC result:', result);

      if (result.success) {
        return {
          files: result.data.files || [],
          stats: result.data.stats || { totalStorage: 0, fileCount: 0 }
        };
      }

      throw new Error(result.error || 'Failed to get files');
    } catch (error) {
      console.error('[FileService] Error getting files:', error);
      return {
        files: [],
        stats: { totalStorage: 0, fileCount: 0 }
      };
    }
  }

  /**
   * Upload a file - OFFLINE ONLY via Electron IPC
   */
  async uploadFile(request: FileUploadRequest): Promise<FileItem> {
    try {
      console.log('[FileService] uploadFile called with request:', request);

      if (!(window as any).electronAPI?.files?.uploadFile) {
        throw new Error('Electron API not available - this is an offline-only feature');
      }

      console.log('[FileService] Using Electron IPC for uploadFile');
      const result = await (window as any).electronAPI.files.uploadFile(request);
      console.log('[FileService] IPC result:', result);

      if (result.success) {
        return result.data;
      }

      throw new Error(result.error || 'Failed to upload file');
    } catch (error) {
      console.error('[FileService] Error uploading file:', error);
      throw error;
    }
  }

  /**
   * Delete a file - OFFLINE ONLY via Electron IPC
   */
  async deleteFile(fileId: string, deleteFromDisk: boolean = false): Promise<void> {
    try {
      if (!(window as any).electronAPI?.files?.deleteFile) {
        throw new Error('Electron API not available');
      }

      const result = await (window as any).electronAPI.files.deleteFile({ fileId, deleteFromDisk });
      if (!result.success) {
        throw new Error(result.error || 'Failed to delete file');
      }
    } catch (error) {
      console.error('[FileService] Error deleting file:', error);
      throw error;
    }
  }

  /**
   * Open a file - OFFLINE ONLY via Electron IPC
   */
  async openFile(fileId: string): Promise<void> {
    try {
      if (!(window as any).electronAPI?.files?.openFile) {
        throw new Error('Electron API not available');
      }

      const result = await (window as any).electronAPI.files.openFile(fileId);
      if (!result.success) {
        throw new Error(result.error || 'Failed to open file');
      }
    } catch (error) {
      console.error('[FileService] Error opening file:', error);
      throw error;
    }
  }

  /**
   * Get file content - OFFLINE ONLY via Electron IPC
   */
  async getFileContent(fileId: string): Promise<string | null> {
    try {
      if (!(window as any).electronAPI?.files?.getFileContent) {
        console.warn('[FileService] Electron API not available');
        return null;
      }

      const result = await (window as any).electronAPI.files.getFileContent(fileId);
      if (result.success) {
        return result.data;
      }

      console.warn('[FileService] Failed to get file content:', result.error);
      return null;
    } catch (error) {
      console.error('[FileService] Error getting file content:', error);
      return null;
    }
  }
}

// Export singleton instance
export const fileService = new FileService();