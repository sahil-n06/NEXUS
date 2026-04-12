/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MICROSOFT_CLIENT_ID?: string;
  readonly VITE_MICROSOFT_REDIRECT_URI?: string;
  readonly VITE_MICROSOFT_TENANT_ID?: string;
  readonly VITE_API_URL?: string;
  // add other VITE_ vars your app uses here
  readonly [key: `VITE_${string}`]: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Electron API Types
interface ElectronAPI {
  platform?: NodeJS.Platform;
  versions?: {
    node: string;
    chrome: string;
    electron: string;
  };
  window?: {
    minimize: () => Promise<void>;
    maximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
  shell?: {
    openExternal: (url: string) => Promise<{ success: boolean; error?: string }>;
  };
  app?: {
    getInfo: () => Promise<{ name: string; version: string; platform: string }>;
    version: string;
  };
  backend?: {
    register: (data: { name: string; email: string; password: string }) => Promise<any>;
    login: (credentials: { email: string; password: string }) => Promise<any>;
    refreshToken: (refreshToken: string) => Promise<any>;
    verifyToken: (token: string) => Promise<any>;
    createSubscription: (data: { planId: string; token?: string }) => Promise<any>;
    getProfile: (token: string) => Promise<any>;
    logout: (token: string) => Promise<any>;
  };
  storage?: {
    get: (key: string) => Promise<any>;
    set: (key: string, value: any) => Promise<void>;
    delete: (key: string) => Promise<void>;
  };
  files?: {
    selectFile?: (filters?: Array<{ name: string; extensions: string[] }>) => Promise<{ success: boolean; data?: string; error?: string; metadata?: any }>;
    getFiles?: (userId: string) => Promise<{ success: boolean; data?: { files: any[]; stats: { totalStorage: number; fileCount: number } }; error?: string }>;
    uploadFile?: (request: { userId: string; filePath: string; originalName: string; mimeType: string }) => Promise<{ success: boolean; data?: any; error?: string }>;
    deleteFile?: (params: { fileId: string; deleteFromDisk: boolean }) => Promise<{ success: boolean; error?: string }>;
    openFile?: (fileId: string) => Promise<{ success: boolean; error?: string }>;
    getFileContent?: (fileId: string) => Promise<{ success: boolean; data?: string; error?: string }>;
    readFile?: (filePath: string) => Promise<{ success: boolean; data?: string; error?: string }>;
    getFileInfo?: (filePath: string) => Promise<{ success: boolean; data?: { name: string; size: number; mimeType: string; lastModified: Date; path: string }; error?: string }>;
    openExternal?: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  };
  session: {
    get: () => Promise<any>;
    save: (data: any) => Promise<any>;
    clear: () => Promise<void>;
  };
  savedPrompt?: {
    list: (userId: string, limit: number) => Promise<{ success: boolean; data?: any[]; error?: string }>;
  };
  sync?: {
    getHistory: (limit: number) => Promise<any>;
    status: () => Promise<any>;
    start: () => Promise<any>;
  };
  backup?: {
    create?: () => Promise<any>;
    restore?: () => Promise<any>;
  };
  browser?: {
    openWindow: (url: string, options?: any) => Promise<any>;
  };
  models?: {
    getCategorizedModelsUnified: () => Promise<any>;
  };
  system?: {
    getSystemInfo: () => Promise<any>;
    openPath: (path: string) => Promise<any>;
    showItemInFolder: (path: string) => Promise<any>;
    clearCache: () => Promise<any>;
    getAppVersion: () => Promise<any>;
    logError: (errorData: any) => Promise<any>;
    // Auto-update APIs
    checkForUpdates: () => Promise<any>;
    downloadUpdate: () => Promise<any>;
    installUpdate: () => Promise<any>;
    getUpdateStatus: () => Promise<any>;
    setUpdatePreferences: (prefs: any) => Promise<any>;
    // Update event listeners
    onUpdateChecking?: (callback: () => void) => () => void;
    onUpdateAvailable: (callback: (info: any) => void) => () => void;
    onUpdateNotAvailable?: (callback: (info: any) => void) => () => void;
    onUpdateProgress: (callback: (progress: any) => void) => () => void;
    onUpdateDownloaded: (callback: (info: any) => void) => () => void;
    onUpdateError?: (callback: (error: any) => void) => () => void;
    onUpdateRateLimited?: (callback: (data: any) => void) => () => void;
    onUpdateInstalling?: (callback: (data: any) => void) => () => void;
  };
  database?: {
    subscription: {
      saveCache: (data: { 
        user_id: string; 
        local_user_id: string; 
        name: string; 
        email: string; 
        subscription_data: any 
      }) => Promise<{ success: boolean; message?: string; error?: string; data?: any }>;
      getCache: (userId: string) => Promise<{ success: boolean; data?: any; error?: string }>;
      migrate: (userId: string) => Promise<{ success: boolean; message?: string; error?: string }>;
      getLicense: (userId: string) => Promise<{ success: boolean; data?: any; error?: string }>;
      isActive: (userId: string) => Promise<{ success: boolean; data?: { active: boolean }; error?: string }>;
    };
  };
  profile: {
    initialize: (userData: { 
      name: string; 
      email: string; 
      userId: string; 
      role?: string; 
      status?: string 
    }) => Promise<{ success: boolean; data?: any; error?: string }>;
    get: () => Promise<{ success: boolean; data?: any; error?: string }>;
  };
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
