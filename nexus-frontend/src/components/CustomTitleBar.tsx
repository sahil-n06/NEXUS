import { useEffect, useState } from 'react';
import { Minus, Square, X, Circle, Info, RotateCw, Cpu, HardDrive, MemoryStick, RefreshCw, Activity } from 'lucide-react';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { isMac } from '@/utils/platform';
import { useSystemInfo } from '@/hooks/useSystemInfo';
import SystemInfoDialog from './chat/SystemInfoDialog';
import { detectModelEngines, EngineDetectionResult } from '@/services/modelSources.service';

interface ConnectionStatus {
  status: 'online' | 'offline' | 'configuring';
  label: string;
}

const CustomTitleBar = () => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [appInfo, setAppInfo] = useState({ name: 'NexusApp', version: '1.0.0' });
  const { isOnline, canReachBackend } = useNetworkStatus();
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    status: 'online',
    label: 'Online'
  });
  const [showTooltip, setShowTooltip] = useState(false);
  const [showReloadTooltip, setShowReloadTooltip] = useState(false);

  // System Health Hooks
  const { info: systemInfo, loading: systemLoading, refresh: refreshSystemInfo } = useSystemInfo();
  const [showSystemDialog, setShowSystemDialog] = useState(false);
  const [showSystemTooltip, setShowSystemTooltip] = useState(false);

  // Ollama Detection State
  const [ollamaStatus, setOllamaStatus] = useState<EngineDetectionResult['ollama'] | null>(null);

  useEffect(() => {
    // Check if running in Electron
    if (!(window as any).electronAPI) return;

    // Get app info
    (window as any).electronAPI.app.getInfo().then((info) => {
      setAppInfo({ name: info.name, version: info.version });
    });

    // Check initial maximize state
    (window as any).electronAPI.window.isMaximized().then(setIsMaximized);

    // Initial Ollama Detection
    const detectOllama = async () => {
      try {
        const result = await detectModelEngines();
        setOllamaStatus(result.ollama);
      } catch (err) {
        console.warn('[CustomTitleBar] Ollama detection failed:', err);
      }
    };

    detectOllama();

    // Check every 30 seconds
    const interval = setInterval(detectOllama, 30000);
    return () => clearInterval(interval);
  }, []);

  // Update connection status based on network hook
  useEffect(() => {
    if (isOnline && canReachBackend) {
      setConnectionStatus({ status: 'online', label: 'Online' });
    } else if (isOnline && !canReachBackend) {
      setConnectionStatus({ status: 'configuring', label: 'Limited' });
    } else {
      setConnectionStatus({ status: 'offline', label: 'Offline' });
    }
  }, [isOnline, canReachBackend]);

  const handleMinimize = async () => {
    if ((window as any).electronAPI) {
      await (window as any).electronAPI.window.minimize();
    }
  };

  const handleMaximize = async () => {
    if ((window as any).electronAPI) {
      const maximized = await (window as any).electronAPI.window.maximize();
      setIsMaximized(maximized);
    }
  };

  const handleClose = async () => {
    if ((window as any).electronAPI) {
      await (window as any).electronAPI.window.close();
    }
  };

  const handleReload = () => {
    window.location.reload();
  };

  const handleOpenDevTools = () => {
    if ((window as any).electronAPI?.openDevTools) {
      (window as any).electronAPI.openDevTools();
    }
  };

  const statusColors = {
    online: 'bg-green-500',
    offline: 'bg-red-500',
    configuring: 'bg-yellow-500'
  };

  // Don't render title bar if not in Electron
  if (!(window as any).electronAPI) {
    return null;
  }

  return (
    <div
      className={`h-8 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between select-none flex-shrink-0 transition-colors duration-200 ${isMac
        ? 'z-[100] pl-20 backdrop-blur-md'
        : 'z-55'
        }`}
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* Left Side: Logo + App Name + Status */}
      <div className={`flex items-center gap-3 ${isMac ? 'px-2' : 'px-4'}`}>
        {/* Logo */}
        <div className="flex items-center gap-2">
          <img
            src="./Logos/Nexus-Square.png"
            alt="Nexus Logo"
            className="w-6 h-6 rounded-md"
          />
          <span className="text-sm font-semibold text-gray-900 dark:text-white">
            {appInfo.name}
          </span>
        </div>

        {/* Status Indicator */}
        <div className="flex items-center gap-2 ml-2">
          <div className="relative flex items-center justify-center">
            {/* Outer ring animation for online status */}
            {connectionStatus.status === 'online' && (
              <div className="absolute w-4 h-4 rounded-full border-2 border-green-500 animate-pulse" style={{ opacity: 0.3 }} />
            )}

            {/* Main indicator dot */}
            <div className={`w-2 h-2 rounded-full ${statusColors[connectionStatus.status]} transition-all duration-300 shadow-lg`}
              style={{
                boxShadow: connectionStatus.status === 'online' ? '0 0 8px rgba(34, 197, 94, 0.6)' :
                  connectionStatus.status === 'offline' ? '0 0 8px rgba(239, 68, 68, 0.6)' :
                    '0 0 8px rgba(234, 179, 8, 0.6)'
              }}
            />
          </div>
          <span className={`text-xs font-medium transition-colors duration-300 ${connectionStatus.status === 'online' ? 'text-green-400' :
            connectionStatus.status === 'offline' ? 'text-red-400' :
              'text-yellow-400'
            }`}>
            {connectionStatus.label}
          </span>

          {/* Info Icon with Tooltip */}
          <div className="relative" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
            <button
              onMouseEnter={() => setShowTooltip(true)}
              onMouseLeave={() => setShowTooltip(false)}
              className="ml-1 p-0.5 rounded hover:bg-gray-700 dark:hover:bg-gray-600 transition-colors duration-150 cursor-help"
              title="Offline Mode Information"
            >
              <Info className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-100" />
            </button>

            {/* Tooltip */}
            {showTooltip && (
              <div className="absolute left-0 top-full mt-2 w-64 bg-gray-800 border border-gray-700 rounded-lg shadow-xl p-3 z-50 text-xs">
                <div className="font-semibold text-white mb-2">Offline Mode Limitations:</div>
                <ul className="space-y-1 text-gray-300">
                  <li className="flex items-start gap-1.5">
                    <span className="text-red-400 mt-0.5">•</span>
                    <span>Cloud API models unavailable (GPT, Claude, Gemini)</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-red-400 mt-0.5">•</span>
                    <span>Compare mode disabled</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-red-400 mt-0.5">•</span>
                    <span>Subscription and payment features disabled</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-green-400 mt-0.5">•</span>
                    <span>Local Ollama models work normally</span>
                  </li>
                </ul>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Right Side: Window Controls */}
      <div
        className="flex items-center h-full gap-0.5"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        {/* System Info Dialog Portal */}
        <SystemInfoDialog
          open={showSystemDialog}
          onOpenChange={setShowSystemDialog}
          info={systemInfo}
          onRefresh={refreshSystemInfo}
          loading={systemLoading}
        />

        {/* Ollama Status Indicator */}
        {ollamaStatus?.installed && (
          <div 
            className="relative h-full flex items-center px-1"
            style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
          >
            <div
              className={`h-full px-2 flex items-center gap-1.5 transition-all duration-300 border-x border-transparent ${
                ollamaStatus.available ? 'opacity-100' : 'opacity-40 grayscale'
              }`}
              title={ollamaStatus.available ? `Ollama Active (${ollamaStatus.version})` : 'Ollama Service Not Running'}
            >
              <img
                src="/Logos/ollama.png"
                alt="Ollama"
                className={`w-3 h-3.5`}
              />
              <div className="flex flex-col items-start -space-y-1 hidden lg:flex">
                <span className="text-[9px] text-gray-600 dark:text-gray-400 font-bold uppercase tracking-tighter">
                  OLLAMA
                </span>
                <span
                  className={`text-[7px] font-black uppercase tracking-widest ${
                    ollamaStatus.available ? 'text-primary' : 'text-red-500'
                  }`}
                >
                  {ollamaStatus.available ? 'ACTIVE' : 'OFFLINE'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* System Health Icon (Right Side) */}
        <div className="relative h-full flex items-center px-1">
          <button
            onMouseEnter={() => setShowSystemTooltip(true)}
            onMouseLeave={() => setShowSystemTooltip(false)}
            onClick={() => setShowSystemDialog(true)}
            className="h-full px-2 hover:bg-gray-200 dark:hover:bg-gray-800 transition-all duration-300 flex items-center gap-1.5 border-x border-transparent hover:border-gray-700/50 group"
          >
            <div className="relative">
              <Cpu className={`w-3.5 h-3.5 transition-all group-hover:scale-110 ${systemInfo?.gpuAvailable
                ? 'text-primary group-hover:text-primary/80'
                : 'text-blue-500 dark:text-blue-400 group-hover:text-blue-700 dark:group-hover:text-blue-200'
                }`} />
              {systemLoading && (
                <div className="absolute -top-1 -right-1 w-2 h-2 rounded-full border border-gray-900 bg-primary animate-pulse" />
              )}
            </div>
            {systemInfo && (
              <div className="flex flex-col items-start -space-y-1 hidden xl:flex">
                <span className="text-[9px] text-gray-600 dark:text-gray-400 font-bold uppercase tracking-tighter">
                  {(systemInfo.freeRAM / 1024 ** 3).toFixed(1)}GB
                </span>
                <span className={`text-[7px] font-black uppercase tracking-widest ${(systemInfo.freeRAM / (1024 ** 3)) > 8 ? 'text-green-600 dark:text-green-500' :
                  (systemInfo.freeRAM / (1024 ** 3)) > 4 ? 'text-yellow-600 dark:text-yellow-500' : 'text-red-600 dark:text-red-500'
                  }`}>
                  Free
                </span>
              </div>
            )}
          </button>

          {/* System Health Tooltip */}
          {showSystemTooltip && systemInfo && (() => {
            const freeGB = systemInfo.freeRAM / (1024 ** 3);
            const status = freeGB > 8 ? { color: 'text-green-600 dark:text-green-400', label: 'EFFICIENT', bg: 'bg-green-100 dark:bg-green-900/40' } :
              freeGB > 4 ? { color: 'text-yellow-600 dark:text-yellow-400', label: 'MODERATE', bg: 'bg-yellow-100 dark:bg-yellow-900/40' } :
                { color: 'text-red-600 dark:text-red-400', label: 'LOW SPACE', bg: 'bg-red-100 dark:bg-red-900/40' };

            return (
              <div className="absolute right-0 top-full mt-2 w-64 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg shadow-2xl p-3 z-[110] text-xs animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    <Activity className="w-3 h-3 text-teal-500 dark:text-teal-400" /> Hardware Health
                  </div>
                  <div className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-widest border border-white/5 ${status.bg} ${status.color}`}>
                    {status.label}
                  </div>
                </div>
                <div className="space-y-2 text-gray-700 dark:text-gray-300">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 dark:text-gray-400 flex items-center gap-1.5"><Cpu className="w-2.5 h-2.5" /> Cores:</span>
                    <span className="text-gray-900 dark:text-white font-mono">{systemInfo.cpuCores} ({systemInfo.arch?.toUpperCase() || 'ARM64'})</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-gray-600 dark:text-gray-500 pl-4">Usage:</span>
                    <span className={`font-mono ${systemInfo.cpuUsage > 80 ? 'text-red-600 dark:text-red-400' : 'text-primary'}`}>{systemInfo.cpuUsage}%</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 dark:text-gray-500 flex items-center gap-1.5"><MemoryStick className="w-2.5 h-2.5" /> Context RAM:</span>
                    <span className={`font-mono font-bold ${(systemInfo.freeRAM / (1024 ** 3)) > 8 ? 'text-green-600 dark:text-green-400' : (systemInfo.freeRAM / (1024 ** 3)) > 4 ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'}`}>
                      {(systemInfo.freeRAM / 1024 ** 3).toFixed(1)}GB Free
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-gray-600 dark:text-gray-500 pl-4">Usage:</span>
                    <span className="text-gray-600 dark:text-gray-400 font-mono">{systemInfo.ramUsage}%</span>
                  </div>
                  <div className="text-[10px] mt-2 bg-black/10 dark:bg-black/20 p-1.5 rounded border border-gray-300 dark:border-white/5 italic text-gray-700 dark:text-gray-400 line-clamp-1">
                    {systemInfo.gpuAvailable ? systemInfo.gpuModel : systemInfo.cpuBrand}
                  </div>
                </div>
                <div className="mt-3 pt-2 border-t border-gray-300 dark:border-gray-700/50 flex justify-between items-center">
                  <span className="text-[10px] text-gray-600 dark:text-gray-500">Auto-Optimization</span>
                  <span className="text-[10px] text-primary font-bold uppercase tracking-wider">Expand Intelligence</span>
                </div>
                <div className="absolute top-0 right-4 -mt-1 w-2 h-2 bg-gray-800 border-l border-t border-gray-700 rotate-45"></div>
              </div>
            );
          })()}
        </div>

        {/* Beta Reload Button */}
        <div className="relative h-full flex items-center">
          <button
            onClick={handleReload}
            onMouseEnter={() => setShowReloadTooltip(true)}
            onMouseLeave={() => setShowReloadTooltip(false)}
            className="h-full px-3 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150 flex items-center justify-center group"
          >
            <RotateCw className="w-3.5 h-3.5 text-gray-600 dark:text-gray-400 group-hover:text-gray-800 dark:group-hover:text-blue-300 group-active:rotate-180 transition-all duration-300" />
            <span className="ml-1.5 text-[10px] uppercase font-bold text-gray-600 dark:text-gray-500 group-hover:text-gray-800 dark:group-hover:text-blue-300">Beta Reload</span>
          </button>

          {/* Inspect Button (Debug Only) */}
          {/* <button
              onClick={handleOpenDevTools}
              className="h-full px-2 hover:bg-red-900/40 transition-colors duration-150 flex items-center justify-center group border-l border-gray-700/50"
              title="Open DevTools (Debug)"
            >
              <div className="w-2 h-2 rounded-full bg-red-500/50 border border-red-400 group-hover:bg-red-400 transition-all shadow-[0_0_8px_rgba(239,68,68,0.4)]" />
            </button> */}

          {/* Reload Tooltip */}
          {showReloadTooltip && (
            <div className={`absolute right-0 top-full mt-2 w-72 bg-gray-800 border border-blue-900/40 rounded-lg shadow-2xl p-3 z-[110] text-xs pointer-events-none`}>
              <div className="flex items-center gap-2 font-semibold text-blue-400 mb-2">
                <RotateCw className="w-3 h-3" />
                Nexus Sync Utility (Beta)
              </div>
              <ul className="space-y-1.5 text-gray-300">
                <li className="flex items-start gap-1.5">
                  <span className="text-blue-400 mt-0.5">•</span>
                  <span>Instant synchronization with secure cloud account state</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-blue-400 mt-0.5">•</span>
                  <span>Hot-reload workspace entitlements and model access</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-blue-400 mt-0.5">•</span>
                  <span>Ensure real-time accurate billing and quota verification</span>
                </li>
              </ul>
              <div className="absolute top-0 right-10 -mt-1 b-1 w-2 h-2 bg-gray-800 border-l border-t border-blue-900/40 rotate-45"></div>
            </div>
          )}
        </div>

        {!isMac && (
          <>
            {/* Minimize Button */}
            <button
              onClick={handleMinimize}
              className="h-full px-4 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150 flex items-center justify-center group"
              title="Minimize"
            >
              <Minus className="w-4 h-4 text-gray-600 dark:text-gray-400 group-hover:text-gray-800 dark:group-hover:text-white" />
            </button>

            {/* Maximize/Restore Button */}
            <button
              onClick={handleMaximize}
              className="h-full px-4 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors duration-150 flex items-center justify-center group"
              title={isMaximized ? 'Restore' : 'Maximize'}
            >
              <Square className={`w-3.5 h-3.5 text-gray-600 dark:text-gray-400 group-hover:text-gray-800 dark:group-hover:text-white transition-colors ${isMaximized ? 'scale-90' : ''}`} />
            </button>

            {/* Close Button */}
            <button
              onClick={handleClose}
              className="h-full px-4 hover:bg-red-600 dark:hover:bg-red-700 transition-colors duration-150 flex items-center justify-center group"
              title="Close"
            >
              <X className="w-4 h-4 text-gray-600 dark:text-gray-400 group-hover:text-white" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default CustomTitleBar;
