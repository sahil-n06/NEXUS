/**
 * Files IPC Handlers
 * Handles file operations for the frontend
 */

import { ipcMain, dialog, shell } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { promisify } from 'util';
import FileRepository from '../database/repositories/FileRepository';
import { EntitlementManager } from '../services/EntitlementManager';
import { UsageManager } from '../services/UsageManager';
import SessionManager from '../services/SessionManager';

const readFile = promisify(fs.readFile);
const writeFile = promisify(fs.writeFile);
const stat = promisify(fs.stat);

interface FileFilter {
  name: string;
  extensions: string[];
}

export function registerFilesHandlers() {
  console.log('📁 Registering file handlers...');
  const entitlementManager = EntitlementManager.getInstance();

  /**
   * Select file dialog
   */
  ipcMain.handle('files:selectFile', async (event, filters?: FileFilter[]) => {
    console.log('🔥🔥 files:selectFile handler called with filters:', filters);
    try {
      // 🛡️ Entitlement Check
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'User session not found' };
      }

      const usageManager = UsageManager.getInstance();
      
      // 1. Capability & Daily Upload Count Check
      const uploadCheck = usageManager.checkAccess(session.userId, 'features.file_upload', 'limits.file_uploads_per_day');
      if (!uploadCheck.allowed) {
        return { 
          success: false, 
          error: `Limit reached: ${uploadCheck.message || 'You have reached your daily limit for file uploads.'} Upgrade to Pro for more uploads.`
        };
      }

      const defaultFilters: FileFilter[] = [
        { name: 'Text Files', extensions: ['txt', 'md', 'json'] },
        { name: 'Documents', extensions: ['pdf', 'docx', 'doc'] },
        { name: 'Spreadsheets', extensions: ['csv', 'xlsx', 'xls'] },
        { name: 'All Files', extensions: ['*'] }
      ];

      const result = await dialog.showOpenDialog({
        title: 'Select File',
        filters: filters || defaultFilters,
        properties: ['openFile']
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No file selected' };
      }

      const filePath = result.filePaths[0];
      
      // 2. Dynamic File Size Limit Check
      const stats = await stat(filePath);
      const rawSizeLimit = EntitlementManager.getInstance().hasPermission(session.userId, 'limits', 'limits.file_size_mb');
      const mbLimit = parseInt(rawSizeLimit || '2'); // Fallback to 2MB
      const maxSize = mbLimit * 1024 * 1024; 
      
      if (stats.size > maxSize) {
        return { 
          success: false, 
          error: `File size (${Math.round(stats.size / 1024 / 1024 * 100) / 100}MB) exceeds your ${mbLimit}MB limit. Upgrade for larger file support.` 
        };
      }

      // Track the upload usage since the file is selected and validated
      usageManager.trackUsage(session.userId, 'limits.file_uploads_per_day');

      return { 
        success: true, 
        data: filePath,
        metadata: {
          name: path.basename(filePath),
          size: stats.size,
          mimeType: getMimeType(filePath),
          lastModified: stats.mtime
        }
      };
    } catch (error) {
      console.error('Error selecting file:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to select file' };
    }
  });

  /**
   * Read file content
   */
  ipcMain.handle('files:readFile', async (event, filePath: string) => {
    try {
      const content = await readFile(filePath, 'utf-8');
      return { success: true, data: content };
    } catch (error) {
      console.error('Error reading file:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to read file' };
    }
  });

  /**
   * Get file info
   */
  ipcMain.handle('files:getFileInfo', async (event, filePath: string) => {
    try {
      const stats = await stat(filePath);
      return {
        success: true,
        data: {
          name: path.basename(filePath),
          path: filePath,
          size: stats.size,
          mimeType: getMimeType(filePath),
          lastModified: stats.mtime,
          isFile: stats.isFile(),
          isDirectory: stats.isDirectory()
        }
      };
    } catch (error) {
      console.error('Error getting file info:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to get file info' };
    }
  });

  /**
   * Upload file to file manager
   */
  ipcMain.handle('files:uploadFile', async (event, request: { userId: string; filePath: string; originalName: string; mimeType: string; conversationId?: string; messageId?: string }) => {
    try {
      const { userId, filePath, originalName, mimeType, conversationId, messageId } = request;
      
      // Check if file already exists (by path and user)
      const existingFiles = FileRepository.findByUser(userId);
      const existingFile = existingFiles.find(f => 
        f.local_path === filePath && f.original_name === originalName
      );
      
      if (existingFile) {
        console.log('⚠️ File already exists, returning existing record:', originalName);
        return {
          success: true,
          data: {
            id: existingFile.id,
            name: existingFile.original_name,
            size: existingFile.file_size,
            mimeType: existingFile.mime_type || mimeType,
            uploadDate: new Date(existingFile.upload_date).toISOString(),
            userId: existingFile.user_id,
            filePath: existingFile.local_path,
            hasParsedContent: !!existingFile.parsed_content,
            originalName: existingFile.original_name
          }
        };
      }
      
      // Get file stats
      const stats = await stat(filePath);
      
      // Create file record in database
      const fileId = FileRepository.create({
        user_id: userId,
        filename: path.basename(filePath),
        original_name: originalName,
        file_type: path.extname(originalName).toLowerCase(),
        mime_type: mimeType,
        file_size: stats.size,
        local_path: filePath,
        folder_path: '/'
      });
      
      // Get the created file
      const fileRecord = FileRepository.findById(fileId);
      
      if (!fileRecord) {
        return { success: false, error: 'Failed to create file record' };
      }
      
      // Track file usage in conversation if provided
      if (conversationId) {
        FileRepository.recordUsage(fileId, conversationId, messageId);
      }
      
      console.log('📁 File uploaded to manager:', originalName, conversationId ? `(conversation: ${conversationId})` : '');
      
      return {
        success: true,
        data: {
          id: fileRecord.id,
          name: fileRecord.original_name,
          size: fileRecord.file_size,
          mimeType: fileRecord.mime_type || mimeType,
          uploadDate: new Date(fileRecord.upload_date).toISOString(),
          userId: fileRecord.user_id,
          filePath: fileRecord.local_path,
          hasParsedContent: !!fileRecord.parsed_content,
          originalName: fileRecord.original_name
        }
      };
    } catch (error) {
      console.error('Error uploading file:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to upload file' };
    }
  });

  /**
   * Get files for a user
   */
  ipcMain.handle('files:getFiles', async (event, userId: string) => {
    try {
      // Get files from database
      const fileRecords = FileRepository.findByUser(userId);
      
      // Convert to frontend format
      const files = fileRecords.map(record => ({
        id: record.id,
        name: record.original_name,
        size: record.file_size,
        mimeType: record.mime_type || 'application/octet-stream',
        uploadDate: new Date(record.upload_date).toISOString(),
        userId: record.user_id,
        filePath: record.local_path,
        hasParsedContent: !!record.parsed_content,
        originalName: record.original_name
      }));
      
      // Calculate stats
      const totalStorage = files.reduce((sum, file) => sum + file.size, 0);
      
      console.log(`📂 Retrieved ${files.length} files for user ${userId}`);
      
      return {
        success: true,
        data: {
          files,
          stats: {
            totalStorage,
            fileCount: files.length
          }
        }
      };
    } catch (error) {
      console.error('Error getting files:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to get files' };
    }
  });

  /**
   * Delete file from manager
   */
  ipcMain.handle('files:deleteFile', async (event, params: { fileId: string; deleteFromDisk: boolean }) => {
    try {
      console.log('🗑️ Attempting to delete file with ID:', params.fileId, 'Type:', typeof params.fileId);
      const fileId = params.fileId;
      const fileRecord = FileRepository.findById(fileId);
      
      if (!fileRecord) {
        console.error('❌ File not found in database with ID:', fileId);
        return { success: false, error: 'File not found' };
      }
      
      console.log('📄 Found file record:', fileRecord.original_name);
      
      // Delete from database
      FileRepository.delete(fileId);
      
      // Optionally delete from disk
      if (params.deleteFromDisk && fs.existsSync(fileRecord.local_path)) {
        fs.unlinkSync(fileRecord.local_path);
      }
      
      console.log('🗑️ File deleted from manager:', fileRecord.original_name);
      return { success: true };
    } catch (error) {
      console.error('Error deleting file:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to delete file' };
    }
  });

  /**
   * Get file content from manager
   */
  ipcMain.handle('files:getFileContent', async (event, fileId: number) => {
    try {
      // In a real implementation, you would get file path from database
      // and read the content
      return { success: false, error: 'File content not available' };
    } catch (error) {
      console.error('Error getting file content:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to get file content' };
    }
  });

  /**
   * Open file in system default application
   */
  ipcMain.handle('files:openExternal', async (event, filePath: string) => {
    try {
      await shell.openPath(filePath);
      return { success: true };
    } catch (error) {
      console.error('Error opening file:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to open file' };
    }
  });

  console.log('✅ File handlers registered successfully');
}

/**
 * Get MIME type based on file extension
 */
function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes: Record<string, string> = {
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.json': 'application/json',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.csv': 'text/csv',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml'
  };
  
  return mimeTypes[ext] || 'application/octet-stream';
}