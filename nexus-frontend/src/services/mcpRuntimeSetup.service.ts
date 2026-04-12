/**
 * MCPRuntimeSetup Frontend Service
 * 
 * Handles MCP runtime setup flow from the frontend
 * Communicates with backend MCPRuntimeManager via IPC
 */

export const mcpRuntimeSetupService = {
  /**
   * Check if MCP runtime is already installed
   */
  async isRuntimeInstalled(): Promise<boolean> {
    try {
      const result = await (window as any).electronAPI.mcp.runtime.isInstalled();
      
      if (!result.success) {
        console.error('Runtime check failed:', result.error);
        return false;
      }
      
      return result.data?.installed || false;
    } catch (error) {
      console.error('Error checking runtime:', error);
      return false;
    }
  },

  /**
   * Ensure MCP runtime is installed
   * Shows progress to user
   * Returns true if successful
   */
  async ensureRuntime(): Promise<boolean> {
    try {
      console.log('🚀 Ensuring MCP runtime...');
      
      const result = await (window as any).electronAPI.mcp.runtime.ensure();
      
      if (result.success) {
        console.log('✅ MCP runtime ready:', result.message);
        return true;
      } else {
        console.error('❌ Runtime setup failed:', result.error);
        return false;
      }
    } catch (error) {
      console.error('Error ensuring runtime:', error);
      return false;
    }
  },

  /**
   * Validate that MCP runtime is functional
   */
  async validateRuntime(): Promise<boolean> {
    try {
      const result = await (window as any).electronAPI.mcp.runtime.validate();
      
      if (!result.success) {
        console.error('Runtime validation failed:', result.error);
        return false;
      }
      
      return result.data?.valid || false;
    } catch (error) {
      console.error('Error validating runtime:', error);
      return false;
    }
  },

  /**
   * Repair MCP runtime if corrupted
   */
  async repairRuntime(): Promise<boolean> {
    try {
      console.log('🔧 Attempting to repair MCP runtime...');
      
      const result = await (window as any).electronAPI.mcp.runtime.repair();
      
      if (result.success) {
        console.log('✅ MCP runtime repaired');
        return result.data?.repaired || false;
      } else {
        console.error('❌ Repair failed:', result.error);
        return false;
      }
    } catch (error) {
      console.error('Error repairing runtime:', error);
      return false;
    }
  },

  /**
   * Complete web search setup flow
   * Returns: { success: boolean, message?: string, error?: string }
   */
  async setupWebSearch(): Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }> {
    try {
      // Step 1: Check if already installed
      const alreadyInstalled = await this.isRuntimeInstalled();
      
      if (alreadyInstalled) {
        console.log('✅ Web Search already enabled');
        return {
          success: true,
          message: 'Web Search is already enabled'
        };
      }

      // Step 2: Ensure runtime is installed
      const installed = await this.ensureRuntime();
      
      if (!installed) {
        return {
          success: false,
          error: 'Failed to set up Web Search runtime. Please check your Python installation.'
        };
      }

      // Step 3: Validate runtime
      const valid = await this.validateRuntime();
      
      if (!valid) {
        console.warn('Runtime validation failed, attempting repair...');
        const repaired = await this.repairRuntime();
        
        if (!repaired) {
          return {
            success: false,
            error: 'Web Search runtime failed validation and could not be repaired.'
          };
        }
      }

      console.log('✅ Web Search setup complete');
      return {
        success: true,
        message: 'Web Search is now enabled'
      };
    } catch (error: any) {
      console.error('Web Search setup error:', error);
      return {
        success: false,
        error: error.message || 'Unexpected error during Web Search setup'
      };
    }
  }
};
