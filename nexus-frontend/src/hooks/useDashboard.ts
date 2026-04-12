// src/hooks/useDashboard.ts

import { useState, useEffect } from 'react';

export interface DashboardStats {
  totalChats: number;
  chatsThisMonth: number;
  chatsThisWeek: number;
  avgResponseTime: number;
  favoriteModel: {
    name: string;
    usage: number;
  };
  chatVolume: Array<{ date: string; chats: number }>;
  modelUsage: Array<{ name: string; value: number }>;
  chatTimeline: Array<{ hour: string; chats: number }>;
  recentChats: Array<{
    id: string;
    title: string;
    model: string;
    timestamp: string;
  }>;
}

export const useDashboard = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        // Call Electron IPC to get dashboard stats from SQLite
        if ((window as any).electronAPI) {
          const result = await (window as any).electronAPI.dashboard.getStats();
          if (result.success) {
            setStats(result.data);
          }
        }
      } catch (error) {
        console.error('[useDashboard] Error loading stats:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadStats();
  }, []);

  return { stats, isLoading };
};
