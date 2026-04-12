/**
 * ========================================
 * STORAGE MANAGER
 * ========================================
 * 
 * Manages application storage directories and files
 * Handles:
 * - Exported chats
 * - User avatars
 * - Cache management
 * - Logs
 * - Model metadata
 * - Downloaded model files
 */

import fs from 'fs';
import path from 'path';
import { app } from 'electron';

class StorageManager {
  private static instance: StorageManager;
  private userDataPath: string;
  private storagePath: string;

  private constructor() {
    this.userDataPath = app.getPath('userData');
    this.storagePath = path.join(this.userDataPath, 'storage');
  }

  /**
   * Get singleton instance
   */
  static getInstance(): StorageManager {
    if (!StorageManager.instance) {
      StorageManager.instance = new StorageManager();
    }
    return StorageManager.instance;
  }

  /**
   * Initialize storage directories
   */
  async initialize(): Promise<void> {
    try {
      const directories = [
        this.storagePath,
        this.getExportsPath(),
        this.getAvatarsPath(),
        this.getCachePath(),
        this.getLogsPath(),
        this.getModelsMetadataPath(),
        this.getDownloadedModelsPath()
      ];

      for (const dir of directories) {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
          console.log(`[StorageManager] Created directory: ${dir}`);
        }
      }

      console.log('[StorageManager] Initialized successfully');
    } catch (error) {
      console.error('[StorageManager] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Get exported chats directory
   */
  getExportsPath(): string {
    return path.join(this.storagePath, 'exports');
  }

  /**
   * Get user avatars directory
   */
  getAvatarsPath(): string {
    return path.join(this.storagePath, 'avatars');
  }

  /**
   * Get cache directory
   */
  getCachePath(): string {
    return path.join(this.storagePath, 'cache');
  }

  /**
   * Get logs directory
   */
  getLogsPath(): string {
    return path.join(this.storagePath, 'logs');
  }

  /**
   * Get model metadata directory
   */
  getModelsMetadataPath(): string {
    return path.join(this.storagePath, 'models-metadata');
  }

  /**
   * Get downloaded models directory
   */
  getDownloadedModelsPath(): string {
    return path.join(this.storagePath, 'downloaded-models');
  }

  /**
   * Export chat conversation
   */
  async exportChat(conversationId: string, data: any, format: 'json' | 'txt' | 'md' = 'json'): Promise<string> {
    try {
      const exportsPath = this.getExportsPath();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `chat_${conversationId}_${timestamp}.${format}`;
      const filePath = path.join(exportsPath, fileName);

      let content: string;

      switch (format) {
        case 'json':
          content = JSON.stringify(data, null, 2);
          break;
        case 'txt':
          content = this.formatChatAsText(data);
          break;
        case 'md':
          content = this.formatChatAsMarkdown(data);
          break;
        default:
          throw new Error(`Unsupported format: ${format}`);
      }

      fs.writeFileSync(filePath, content, 'utf8');
      console.log(`[StorageManager] Chat exported: ${filePath}`);
      
      return filePath;
    } catch (error) {
      console.error('[StorageManager] Failed to export chat:', error);
      throw error;
    }
  }

  /**
   * Format chat as plain text
   */
  private formatChatAsText(data: any): string {
    let text = `Chat Export - ${new Date().toLocaleString()}\n`;
    text += `Title: ${data.title || 'Untitled'}\n`;
    text += `Conversation ID: ${data.conversation_id}\n`;
    text += `\n${'='.repeat(50)}\n\n`;

    if (data.messages && Array.isArray(data.messages)) {
      data.messages.forEach((msg: any) => {
        const sender = msg.sender === 'user' ? 'You' : 'AI';
        text += `${sender}:\n${msg.text}\n\n`;
      });
    }

    return text;
  }

  /**
   * Format chat as markdown
   */
  private formatChatAsMarkdown(data: any): string {
    let md = `# ${data.title || 'Untitled Chat'}\n\n`;
    md += `**Conversation ID:** ${data.conversation_id}\n`;
    md += `**Exported:** ${new Date().toLocaleString()}\n\n`;
    md += `---\n\n`;

    if (data.messages && Array.isArray(data.messages)) {
      data.messages.forEach((msg: any) => {
        const sender = msg.sender === 'user' ? '**You**' : '**AI**';
        md += `### ${sender}\n\n${msg.text}\n\n`;
      });
    }

    return md;
  }

  /**
   * Save user avatar
   */
  async saveAvatar(userId: string, imageData: Buffer | string, ext: string = 'png'): Promise<string> {
    try {
      const avatarsPath = this.getAvatarsPath();
      const fileName = `avatar_${userId}.${ext}`;
      const filePath = path.join(avatarsPath, fileName);

      if (typeof imageData === 'string') {
        // If base64, decode it
        const base64Data = imageData.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');
        fs.writeFileSync(filePath, buffer);
      } else {
        fs.writeFileSync(filePath, imageData);
      }

      console.log(`[StorageManager] Avatar saved: ${filePath}`);
      return filePath;
    } catch (error) {
      console.error('[StorageManager] Failed to save avatar:', error);
      throw error;
    }
  }

  /**
   * Get avatar path
   */
  getAvatarPath(userId: string): string | null {
    const avatarsPath = this.getAvatarsPath();
    const extensions = ['png', 'jpg', 'jpeg', 'gif', 'webp'];

    for (const ext of extensions) {
      const filePath = path.join(avatarsPath, `avatar_${userId}.${ext}`);
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    }

    return null;
  }

  /**
   * Clear cache directory
   */
  async clearCache(): Promise<void> {
    try {
      const cachePath = this.getCachePath();
      
      if (fs.existsSync(cachePath)) {
        const files = fs.readdirSync(cachePath);
        
        for (const file of files) {
          const filePath = path.join(cachePath, file);
          fs.unlinkSync(filePath);
        }
        
        console.log('[StorageManager] Cache cleared');
      }
    } catch (error) {
      console.error('[StorageManager] Failed to clear cache:', error);
      throw error;
    }
  }

  /**
   * Get cache size in bytes
   */
  getCacheSize(): number {
    try {
      const cachePath = this.getCachePath();
      let totalSize = 0;

      if (fs.existsSync(cachePath)) {
        const files = fs.readdirSync(cachePath);
        
        for (const file of files) {
          const filePath = path.join(cachePath, file);
          const stats = fs.statSync(filePath);
          totalSize += stats.size;
        }
      }

      return totalSize;
    } catch (error) {
      console.error('[StorageManager] Failed to get cache size:', error);
      return 0;
    }
  }

  /**
   * Write log file
   */
  async writeLog(logName: string, content: string): Promise<void> {
    try {
      const logsPath = this.getLogsPath();
      const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      const fileName = `${logName}_${timestamp}.log`;
      const filePath = path.join(logsPath, fileName);

      const logEntry = `[${new Date().toISOString()}] ${content}\n`;
      
      fs.appendFileSync(filePath, logEntry, 'utf8');
    } catch (error) {
      console.error('[StorageManager] Failed to write log:', error);
    }
  }

  /**
   * Save model metadata
   */
  async saveModelMetadata(modelId: string, metadata: any): Promise<void> {
    try {
      const metadataPath = this.getModelsMetadataPath();
      const fileName = `${modelId}.json`;
      const filePath = path.join(metadataPath, fileName);

      fs.writeFileSync(filePath, JSON.stringify(metadata, null, 2), 'utf8');
      console.log(`[StorageManager] Model metadata saved: ${filePath}`);
    } catch (error) {
      console.error('[StorageManager] Failed to save model metadata:', error);
      throw error;
    }
  }

  /**
   * Get model metadata
   */
  async getModelMetadata(modelId: string): Promise<any | null> {
    try {
      const metadataPath = this.getModelsMetadataPath();
      const fileName = `${modelId}.json`;
      const filePath = path.join(metadataPath, fileName);

      if (fs.existsSync(filePath)) {
        const data = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(data);
      }

      return null;
    } catch (error) {
      console.error('[StorageManager] Failed to get model metadata:', error);
      return null;
    }
  }

  /**
   * Get storage info
   */
  getStorageInfo(): any {
    return {
      userDataPath: this.userDataPath,
      storagePath: this.storagePath,
      exportsPath: this.getExportsPath(),
      avatarsPath: this.getAvatarsPath(),
      cachePath: this.getCachePath(),
      logsPath: this.getLogsPath(),
      modelsMetadataPath: this.getModelsMetadataPath(),
      downloadedModelsPath: this.getDownloadedModelsPath(),
      cacheSize: this.getCacheSize()
    };
  }
}

export default StorageManager;
