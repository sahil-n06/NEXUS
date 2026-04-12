import DatabaseConnection from '../connection';

/**
 * Dashboard Statistics Interface
 */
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

/**
 * DashboardRepository - Analytics and statistics
 * 
 * Provides dashboard data from conversations, messages, and model usage
 */
export class DashboardRepository {
  private db: any;

  constructor() {
    this.db = DatabaseConnection.getConnection();
  }

  /**
   * Get comprehensive dashboard statistics
   */
  getStats(): DashboardStats {
    try {
      const totalChats = this.getTotalChats();
      const chatsThisMonth = this.getChatsThisMonth();
      const chatsThisWeek = this.getChatsThisWeek();
      const favoriteModel = this.getFavoriteModel();
      const chatVolume = this.getChatVolume();
      const modelUsage = this.getModelUsage();
      const chatTimeline = this.getChatTimeline();
      const recentChats = this.getRecentChats();

      return {
        totalChats,
        chatsThisMonth,
        chatsThisWeek,
        avgResponseTime: 2.4, // Placeholder for now
        favoriteModel,
        chatVolume,
        modelUsage,
        chatTimeline,
        recentChats,
      };
    } catch (error) {
      console.error('[DashboardRepo] Get stats failed:', error);
      throw error;
    }
  }

  /**
   * Get total number of conversations
   */
  private getTotalChats(): number {
    try {
      const stmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM conversations
      `);
      const result = stmt.get() as { count: number };
      return result.count;
    } catch (error) {
      console.error('[DashboardRepo] Get total chats failed:', error);
      return 0;
    }
  }

  /**
   * Get number of chats created this month
   */
  private getChatsThisMonth(): number {
    try {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const timestamp = startOfMonth.getTime();

      const stmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM conversations 
        WHERE created_at >= ?
      `);
      const result = stmt.get(timestamp) as { count: number };
      return result.count;
    } catch (error) {
      console.error('[DashboardRepo] Get chats this month failed:', error);
      return 0;
    }
  }

  /**
   * Get number of chats created this week
   */
  private getChatsThisWeek(): number {
    try {
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      startOfWeek.setHours(0, 0, 0, 0);
      const timestamp = startOfWeek.getTime();

      const stmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM conversations 
        WHERE created_at >= ?
      `);
      const result = stmt.get(timestamp) as { count: number };
      return result.count;
    } catch (error) {
      console.error('[DashboardRepo] Get chats this week failed:', error);
      return 0;
    }
  }

  /**
   * Get most used model
   */
  private getFavoriteModel(): { name: string; usage: number } {
    try {
      const stmt = this.db.prepare(`
        SELECT model, COUNT(*) as count 
        FROM messages 
        WHERE model IS NOT NULL 
        GROUP BY model 
        ORDER BY count DESC 
        LIMIT 1
      `);
      const result = stmt.get() as { model: string; count: number } | undefined;

      if (!result) {
        return { name: 'N/A', usage: 0 };
      }

      // Calculate percentage
      const totalStmt = this.db.prepare(`SELECT COUNT(*) as total FROM messages WHERE model IS NOT NULL`);
      const total = (totalStmt.get() as { total: number }).total;
      const percentage = total > 0 ? Math.round((result.count / total) * 100) : 0;

      return { name: result.model, usage: percentage };
    } catch (error) {
      console.error('[DashboardRepo] Get favorite model failed:', error);
      return { name: 'N/A', usage: 0 };
    }
  }

  /**
   * Get chat volume for last 7 days
   */
  private getChatVolume(): Array<{ date: string; chats: number }> {
    try {
      const result: Array<{ date: string; chats: number }> = [];
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        const startTimestamp = date.getTime();
        const endTimestamp = startTimestamp + (24 * 60 * 60 * 1000);

        const stmt = this.db.prepare(`
          SELECT COUNT(*) as count FROM conversations 
          WHERE created_at >= ? AND created_at < ?
        `);
        const row = stmt.get(startTimestamp, endTimestamp) as { count: number };

        result.push({
          date: days[date.getDay()],
          chats: row.count,
        });
      }

      return result;
    } catch (error) {
      console.error('[DashboardRepo] Get chat volume failed:', error);
      return [];
    }
  }

  /**
   * Get model usage distribution
   */
  private getModelUsage(): Array<{ name: string; value: number }> {
    try {
      const stmt = this.db.prepare(`
        SELECT model, COUNT(*) as count 
        FROM messages 
        WHERE model IS NOT NULL 
        GROUP BY model 
        ORDER BY count DESC 
        LIMIT 5
      `);
      const results = stmt.all() as Array<{ model: string; count: number }>;

      return results.map(row => ({
        name: row.model,
        value: row.count,
      }));
    } catch (error) {
      console.error('[DashboardRepo] Get model usage failed:', error);
      return [];
    }
  }

  /**
   * Get chat timeline (hourly distribution for today)
   */
  private getChatTimeline(): Array<{ hour: string; chats: number }> {
    try {
      const result: Array<{ hour: string; chats: number }> = [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayTimestamp = today.getTime();

      for (let hour = 0; hour < 24; hour += 3) {
        const hourStart = todayTimestamp + (hour * 60 * 60 * 1000);
        const hourEnd = hourStart + (3 * 60 * 60 * 1000);

        const stmt = this.db.prepare(`
          SELECT COUNT(*) as count FROM messages 
          WHERE created_at >= ? AND created_at < ?
        `);
        const row = stmt.get(hourStart, hourEnd) as { count: number };

        result.push({
          hour: `${hour.toString().padStart(2, '0')}:00`,
          chats: row.count,
        });
      }

      return result;
    } catch (error) {
      console.error('[DashboardRepo] Get chat timeline failed:', error);
      return [];
    }
  }

  /**
   * Get recent conversations
   */
  private getRecentChats(): Array<{
    id: string;
    title: string;
    model: string;
    timestamp: string;
  }> {
    try {
      const stmt = this.db.prepare(`
        SELECT 
          c.conversation_id as id,
          c.title,
          m.model,
          c.updated_at
        FROM conversations c
        LEFT JOIN (
          SELECT conversation_id, model 
          FROM messages 
          WHERE model IS NOT NULL 
          GROUP BY conversation_id
        ) m ON c.conversation_id = m.conversation_id
        ORDER BY c.updated_at DESC
        LIMIT 4
      `);
      const results = stmt.all() as Array<{
        id: string;
        title: string;
        model: string | null;
        updated_at: number;
      }>;

      return results.map(row => ({
        id: row.id,
        title: row.title || 'Untitled Conversation',
        model: row.model || 'Unknown',
        timestamp: this.formatTimestamp(row.updated_at),
      }));
    } catch (error) {
      console.error('[DashboardRepo] Get recent chats failed:', error);
      return [];
    }
  }

  /**
   * Format timestamp to relative time
   */
  private formatTimestamp(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 60) return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
    if (hours < 24) return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
    return `${days} day${days !== 1 ? 's' : ''} ago`;
  }
}

export default DashboardRepository;
