// src/hooks/useProfile.ts

import { useState, useEffect } from 'react';

/**
 * Default system prompt for AI models
 * Instructs models to use conversation history for context
 */
const DEFAULT_SYSTEM_PROMPT = `You are a helpful AI assistant with access to conversation history. 

IMPORTANT INSTRUCTIONS:
- When a user asks about previous messages, information, or context from earlier in the conversation, carefully search through the chat history provided above.
- Always prioritize and reference information from the conversation history when answering questions about past interactions.
- If the user mentions something they said before, look for it in the previous messages.
- Maintain consistency with information shared earlier in the conversation.
- If you find relevant information in the chat history, use it confidently in your response.`;

/**
 * Migrate old flat preferences structure to new nested structure
 */
function migratePreferences(oldPrefs: any): UserProfile['preferences'] {
  // If already migrated and has systemPrompt, return as-is
  if (oldPrefs.ui && oldPrefs.notifications && oldPrefs.contextWindow && oldPrefs.systemPrompt) {
    return oldPrefs;
  }

  // If partially migrated but missing systemPrompt, add it
  if (oldPrefs.ui && oldPrefs.notifications && oldPrefs.contextWindow) {
    return {
      ...oldPrefs,
      systemPrompt: {
        enabled: true,
        content: DEFAULT_SYSTEM_PROMPT,
      },
    };
  }

  // Migrate from old flat structure
  return {
    ui: {
      theme: oldPrefs.theme || 'system',
      compactMode: oldPrefs.compactMode || false,
      soundEffects: oldPrefs.soundEffects || false,
    },
    notifications: {
      emailNotifications: oldPrefs.emailNotifications || false,
    },
    contextWindow: {
      mode: 'smart',
      ollamaContextWindow: {
        messagesSize: 4,  // Smart mode default for local (Ollama/GGUF)
      },
      apiContextWindow: {
        messagesSize: 4,   // Smart mode default for API
      },
    },
    systemPrompt: {
      enabled: true,
      content: DEFAULT_SYSTEM_PROMPT,
    },
  };
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatar?: string;
  createdAt: string;
  totalChats: number;
  preferences: {
    ui: {
      theme: 'light' | 'dark' | 'system';
      compactMode: boolean;
      soundEffects: boolean;
    };
    notifications: {
      emailNotifications: boolean;
    };
    contextWindow: {
      mode: 'smart' | 'custom';
      ollamaContextWindow: {
        messagesSize: number;
      };
      apiContextWindow: {
        messagesSize: number;
      };
    };
    systemPrompt: {
      enabled: boolean;
      content: string;
    };
  };
}

export const useProfile = () => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ✅ Function to load profile from database
  const loadProfile = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      console.log('[useProfile] 🔄 Loading profile from database...');
      
      // Call Electron IPC to get profile from SQLite
      if ((window as any).electronAPI?.profile?.get) {
        const result = await (window as any).electronAPI.profile.get();
        console.log('[useProfile] 📦 Profile API result:', {
          success: result?.success,
          hasData: !!result?.data,
          name: result?.data?.name,
          email: result?.data?.email
        });
        
        if (result.success && result.data) {
          // Migrate preferences structure if needed
          const migratedProfile = {
            ...result.data,
            preferences: migratePreferences(result.data.preferences),
          };
          
          console.log('[useProfile] ✅ Profile loaded successfully:', {
            id: migratedProfile.id,
            name: migratedProfile.name,
            email: migratedProfile.email
          });
          
          setProfile(migratedProfile);
          setError(null);
          
          // If migration happened, save it back to database
          const wasMigrated = JSON.stringify(migratedProfile.preferences) !== JSON.stringify(result.data.preferences);
          if (wasMigrated) {
            console.log('[useProfile] 🔄 Migrating old preferences structure...');
            if ((window as any).electronAPI?.profile?.update) {
              await (window as any).electronAPI.profile.update({ preferences: migratedProfile.preferences });
              console.log('[useProfile] ✅ Preferences migrated and saved');
            }
          }
        } else {
          console.warn('[useProfile] ⚠️ No profile data received, keeping null until data available');
          setError(result.error || 'No profile data');
          // DON'T set default profile - keep it null so UI can show loading state
        }
      } else {
        console.warn('[useProfile] ⚠️ Electron API not available yet, waiting...');
        setError('Electron API not available');
        // DON'T set default profile - keep it null
      }
    } catch (error) {
      console.error('[useProfile] ❌ Error loading profile:', error);
      setError(error instanceof Error ? error.message : 'Unknown error');
      // DON'T set default profile - keep it null
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Load profile immediately on mount
    loadProfile();
    
    // Also listen for profile changes from other windows/processes
    const handleProfileUpdate = () => {
      console.log('[useProfile] Profile update event received, reloading...');
      loadProfile();
    };
    
    // Setup listener if available
    if ((window as any).electronAPI?.profile?.onUpdate) {
      (window as any).electronAPI.profile.onUpdate(handleProfileUpdate);
    }
    
    return () => {
      // Cleanup listener if available
      if ((window as any).electronAPI?.profile?.offUpdate) {
        (window as any).electronAPI.profile.offUpdate(handleProfileUpdate);
      }
    };
  }, []);

  const updateProfile = async (updates: Partial<UserProfile>) => {
    try {
      console.log('[useProfile] Updating profile:', updates);
      
      if ((window as any).electronAPI?.profile?.update) {
        const result = await (window as any).electronAPI.profile.update(updates);
        
        if (result.success) {
          setProfile(prev => {
            if (!prev) return null;
            
            // Deep merge for nested preferences
            if (updates.preferences && prev.preferences) {
              return {
                ...prev,
                preferences: {
                  ui: { ...prev.preferences.ui, ...updates.preferences.ui },
                  notifications: { ...prev.preferences.notifications, ...updates.preferences.notifications },
                  contextWindow: {
                    mode: updates.preferences.contextWindow?.mode ?? prev.preferences.contextWindow.mode,
                    ollamaContextWindow: {
                      messagesSize: updates.preferences.contextWindow?.ollamaContextWindow?.messagesSize ?? 
                        prev.preferences.contextWindow.ollamaContextWindow.messagesSize
                    },
                    apiContextWindow: {
                      messagesSize: updates.preferences.contextWindow?.apiContextWindow?.messagesSize ?? 
                        prev.preferences.contextWindow.apiContextWindow.messagesSize
                    }
                  },
                  systemPrompt: {
                    enabled: updates.preferences.systemPrompt?.enabled ?? prev.preferences.systemPrompt.enabled,
                    content: updates.preferences.systemPrompt?.content ?? prev.preferences.systemPrompt.content
                  }
                }
              };
            }
            
            return { ...prev, ...updates };
          });
          console.log('[useProfile] ✅ Profile updated successfully');
        } else {
          console.error('[useProfile] ❌ Failed to update profile:', result.error);
        }
        
        return result;
      } else {
        console.error('[useProfile] ❌ Electron API not available');
        return { success: false, error: 'Electron API not available' };
      }
    } catch (error) {
      console.error('[useProfile] ❌ Error updating profile:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  };

  return { profile, isLoading, error, updateProfile, refreshProfile: loadProfile };
};
