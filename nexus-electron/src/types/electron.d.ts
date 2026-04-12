/**
 * TypeScript definitions for electronAPI exposed to renderer
 * Provides autocomplete and type safety in frontend code
 */

export interface ElectronAPI {
  platform: NodeJS.Platform;
  versions: {
    node: string;
    chrome: string;
    electron: string;
  };
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
  shell: {
    openExternal: (url: string) => Promise<{ success: boolean; error?: string }>;
  };
  app: {
    getInfo: () => Promise<{ name: string; version: string; platform: string }>;
    version: string;
  };
  backend: {
    register: (data: { name: string; email: string; password: string }) => Promise<any>;
    login: (credentials: { email: string; password: string }) => Promise<any>;
    refreshToken: (refreshToken: string) => Promise<any>;
    verifyToken: (token: string) => Promise<any>;
    createSubscription: (data: { planId: string; token?: string }) => Promise<any>;
    getProfile: (token: string) => Promise<any>;
    logout: (token: string) => Promise<any>;
  };
  storage: {
    get: (key: string) => Promise<any>;
    set: (key: string, value: any) => Promise<void>;
    delete: (key: string) => Promise<void>;
  };
  files: {
    // File selection dialogs
    selectFile: (filters?: Array<{ name: string; extensions: string[] }>) => Promise<{ success: boolean; data?: string; metadata?: any; error?: string }>;
    selectFolder: () => Promise<{ success: boolean; data?: string; error?: string }>;
    
    // File information and content - REQUIRED FOR ATTACHMENT FLOW
    getFileInfo: (filePath: string) => Promise<{ success: boolean; data?: { name: string; path: string; size: number; mimeType: string; lastModified: Date; isFile: boolean; isDirectory: boolean }; error?: string }>;
    readFile: (filePath: string) => Promise<{ success: boolean; data?: string; error?: string }>;
    
    // File manager operations
    upload: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    uploadFile: (request: { userId: string; filePath: string; originalName: string; mimeType: string; conversationId?: string; messageId?: string }) => Promise<{ success: boolean; data?: any; error?: string }>;
    list: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    getFiles: (userId: string) => Promise<{ success: boolean; data?: { files: any[]; stats: { totalStorage: number; fileCount: number } }; error?: string }>;
    get: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    rename: (args: any) => Promise<{ success: boolean; error?: string }>;
    move: (args: any) => Promise<{ success: boolean; error?: string }>;
    delete: (args: any) => Promise<{ success: boolean; error?: string }>;
    deleteFile: (params: { fileId: number; deleteFromDisk: boolean }) => Promise<{ success: boolean; error?: string }>;
    search: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    folders: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    parse: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    content: (args: any) => Promise<{ success: boolean; data?: any; error?: string }>;
    getFileContent: (fileId: number) => Promise<{ success: boolean; data?: string; error?: string }>;
    openFile: (args: any) => Promise<{ success: boolean; error?: string }>;
    openDialog: () => Promise<{ success: boolean; data?: string; error?: string }>;
    saveDialog: (defaultPath?: string) => Promise<{ success: boolean; data?: string; error?: string }>;
  };
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};
