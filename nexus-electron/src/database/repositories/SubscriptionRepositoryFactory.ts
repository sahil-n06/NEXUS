/**
 * =====================================================
 * SUBSCRIPTION REPOSITORY FACTORY
 * =====================================================
 * 
 * Factory to provide SubscriptionRepository instances with
 * the current database connection.
 * 
 * Since SubscriptionRepository requires a db parameter,
 * this factory ensures we always get an instance with
 * the active database connection.
 */

import DatabaseConnection from '../connection';
import SubscriptionRepository from './SubscriptionRepository';

class SubscriptionRepositoryFactory {
    private static instance: SubscriptionRepository | null = null;

    /**
     * Get a SubscriptionRepository instance with the current database connection
     */
    static getInstance(): SubscriptionRepository {
        const db = DatabaseConnection.getConnection();
        if (!db) {
            throw new Error('Database not initialized');
        }

        // Create new instance with current DB connection
        // We don't cache because DB connection might change (user switch)
        return new SubscriptionRepository(db);
    }

    /**
     * Clear the cached instance (call when database changes)
     */
    static clearInstance(): void {
        SubscriptionRepositoryFactory.instance = null;
    }
}

export default SubscriptionRepositoryFactory;