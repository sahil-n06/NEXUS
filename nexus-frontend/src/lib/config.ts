// API Configuration
export const API_CONFIG = {
    baseURL: import.meta.env.VITE_API_URL,
    endpoints: {
        adminModels: '/api/admin/models',
        auth: '/api/auth',
        conversations: '/api/conversations',
        files: '/api/files',
        savedPrompts: '/api/saved-prompts'
    }
};

// Helper function to build full API URL
export const buildApiUrl = (endpoint: string): string => {
    return `${API_CONFIG.baseURL}${endpoint}`;
};