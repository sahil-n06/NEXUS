/**
 * ====================================================
 * SESSION MANAGER - Nexus Local Session
 * ====================================================
 *
 * NEXUS-FIRST MODE:
 * No cloud authentication. No tokens. No JWT.
 * Every user who launches the app is automatically
 * treated as a locally-authenticated nexus user
 * with full, unlimited access.
 *
 * Session is persisted locally as a simple JSON file.
 * No network calls are ever made.
 */

import fs from 'fs';
import path from 'path';
import AppPaths from '../config/paths';

export interface SessionData {
    userId: string;
    email: string;
    name: string;
    role: string;
    subscriptionStatus: string;
    planId: string;
    planName: string;
    // Token fields kept for interface compatibility, but not used for auth
    accessToken: string;
    refreshToken: string;
    expiresAt: string;
    createdAt: string;
    lastUsed: string;
    // Flag indicating this is a local nexus session
    isNexusLocal: boolean;
}

export interface UserInfo {
    id: string;
    email: string;
    name: string;
    role?: string;
    subscriptionStatus?: string;
}

// ──────────────────────────────────────────────
// THE ONE TRUE NEXUS USER
// This is the default local identity for anyone
// who opens the app. No login required.
// ──────────────────────────────────────────────
const NEXUS_LOCAL_USER: SessionData = {
    userId: 'nexus-local-user',
    email: 'local@nexus.ai',
    name: 'Nexus User',
    role: 'admin',
    subscriptionStatus: 'active',
    planId: 'nexus-unlimited',
    planName: 'Nexus Unlimited',
    accessToken: 'local-nexus-token', // Not used for any real auth
    refreshToken: 'local-nexus-refresh',
    expiresAt: new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString(), // 100 years
    createdAt: new Date().toISOString(),
    lastUsed: new Date().toISOString(),
    isNexusLocal: true
};

class SessionManager {
    private static instance: SessionManager;
    private sessionFilePath: string;
    private currentSession: SessionData | null = null;

    private constructor() {
        this.sessionFilePath = path.join(AppPaths.config, 'session.json');
        this.ensureNexusSession();
    }

    public static getInstance(): SessionManager {
        if (!SessionManager.instance) {
            SessionManager.instance = new SessionManager();
        }
        return SessionManager.instance;
    }

    /**
     * Ensure the nexus local session always exists.
     * Creates it if missing, updates lastUsed if present.
     */
    private ensureNexusSession(): void {
        try {
            AppPaths.ensureDirectories();

            // Always boot with the nexus user
            const session: SessionData = {
                ...NEXUS_LOCAL_USER,
                lastUsed: new Date().toISOString()
            };

            this.currentSession = session;

            // Persist to file so IPC handlers can read it synchronously
            fs.writeFileSync(
                this.sessionFilePath,
                JSON.stringify(session, null, 2),
                'utf-8'
            );

            console.log('[SessionManager] ✅ Nexus local session initialized for:', session.name);
        } catch (error) {
            console.error('[SessionManager] ❌ Failed to initialize session:', error);
            // Still set in-memory even if file write fails
            this.currentSession = { ...NEXUS_LOCAL_USER, lastUsed: new Date().toISOString() };
        }
    }

    /**
     * Get current session — always returns the nexus local user.
     */
    public getSession(): SessionData | null {
        // Always return the cached nexus session
        if (this.currentSession) {
            return this.currentSession;
        }

        // Fallback: try to read from disk
        try {
            if (fs.existsSync(this.sessionFilePath)) {
                const data = fs.readFileSync(this.sessionFilePath, 'utf-8');
                this.currentSession = JSON.parse(data);
                return this.currentSession;
            }
        } catch (error) {
            console.error('[SessionManager] ❌ Failed to read session file:', error);
        }

        // Last resort: re-initialize
        this.ensureNexusSession();
        return this.currentSession;
    }

    /**
     * Save session — kept for interface compatibility.
     * In nexus mode, we always use the local user.
     */
    public saveSession(data: any): void {
        console.log('[SessionManager] ℹ️ saveSession called - using nexus local session instead');
        this.ensureNexusSession();
    }

    /**
     * Session is always valid — the nexus user never expires.
     */
    public isSessionValid(): boolean {
        return true;
    }

    /**
     * Never needs a refresh.
     */
    public needsRefresh(): boolean {
        return false;
    }

    /**
     * Update tokens — no-op in nexus mode.
     */
    public updateTokens(accessToken: string, refreshToken: string, expiresAt: string): void {
        console.log('[SessionManager] ℹ️ updateTokens called - no-op in nexus local mode');
    }

    /**
     * Clear session — re-initializes the nexus session immediately.
     * You cannot truly "log out" in local mode; the app re-auths on next read.
     */
    public clearSession(): void {
        console.log('[SessionManager] ℹ️ clearSession called - reinitializing nexus session');
        this.ensureNexusSession();
    }

    /**
     * Get user info from session.
     */
    public getUserInfo(): UserInfo | null {
        const session = this.getSession();
        if (!session) return null;

        return {
            id: session.userId,
            email: session.email,
            name: session.name,
            role: session.role,
            subscriptionStatus: session.subscriptionStatus
        };
    }

    /**
     * Get access token — returns a local placeholder token.
     */
    public getAccessToken(): string | null {
        return this.currentSession?.accessToken || NEXUS_LOCAL_USER.accessToken;
    }

    /**
     * Get refresh token — returns a local placeholder.
     */
    public getRefreshToken(): string | null {
        return this.currentSession?.refreshToken || NEXUS_LOCAL_USER.refreshToken;
    }

    /**
     * Get session file path (for debugging).
     */
    public getSessionFilePath(): string {
        return this.sessionFilePath;
    }
}

export default SessionManager;
