/**
 * ========================================
 * ORGANIZATION IPC HANDLERS
 * ========================================
 * 
 * Handles organization and admin operations
 * Routes through LocalBackendManager
 */

import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';

/**
 * Register all organization IPC handlers
 */
export function registerOrganizationHandlers(): void {
  const backendManager = LocalBackendManager;

  // Get organization details
  ipcMain.handle('organization:get', async (event, orgId: string) => {
    try {
      return await backendManager.handleAuth('getOrganization', { orgId });
    } catch (error: any) {
      console.error('Organization get error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update organization
  ipcMain.handle('organization:update', async (event, orgId: string, updates: any) => {
    try {
      return await backendManager.handleAuth('updateOrganization', { orgId, updates });
    } catch (error: any) {
      console.error('Organization update error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get organization branding
  ipcMain.handle('organization:getBranding', async (event, orgId: string) => {
    try {
      return await backendManager.handleAuth('getBranding', { orgId });
    } catch (error: any) {
      console.error('Organization getBranding error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update organization branding
  ipcMain.handle('organization:updateBranding', async (event, orgId: string, branding: any) => {
    try {
      return await backendManager.handleAuth('updateBranding', { orgId, branding });
    } catch (error: any) {
      console.error('Organization updateBranding error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get organization users
  ipcMain.handle('organization:getUsers', async (event, orgId: string, page?: number, limit?: number) => {
    try {
      return await backendManager.handleAuth('getUsers', { orgId, page, limit });
    } catch (error: any) {
      console.error('Organization getUsers error:', error);
      return { success: false, error: error.message };
    }
  });

  // Add user to organization
  ipcMain.handle('organization:addUser', async (event, orgId: string, userData: any) => {
    try {
      return await backendManager.handleAuth('addUser', { orgId, userData });
    } catch (error: any) {
      console.error('Organization addUser error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update user in organization
  ipcMain.handle('organization:updateUser', async (event, userId: string, updates: any) => {
    try {
      return await backendManager.handleAuth('updateUser', { userId, updates });
    } catch (error: any) {
      console.error('Organization updateUser error:', error);
      return { success: false, error: error.message };
    }
  });

  // Remove user from organization
  ipcMain.handle('organization:removeUser', async (event, userId: string) => {
    try {
      return await backendManager.handleAuth('removeUser', { userId });
    } catch (error: any) {
      console.error('Organization removeUser error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Organization IPC handlers registered');
}