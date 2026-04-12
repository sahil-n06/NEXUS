import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { CheckCircle, Download, Settings, AlertCircle, Loader2, Globe, ArrowLeft, Package, Database, Cpu } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { isMac, isWindows } from '@/utils/platform';
import telemetryService from '@/services/telemetry';
import onboardingService, {
  OllamaStatus,
  ConfigCheck,
  ModelDetails
} from '@/services/onboarding';

// Helper function to format bytes to human-readable size 
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
};

const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // State for different steps
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus | null>(null);
  const [configStatus, setConfigStatus] = useState<ConfigCheck | null>(null);

  // New Native Download State
  const [isDownloadingNative, setIsDownloadingNative] = useState(false);
  const [nativeDownloadProgress, setNativeDownloadProgress] = useState(0);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    loadConfigStatus();
    performInitialOllamaCheck();

    // Listen for native download events
    const unsubscribeDownloadProgress = (window as any).electronAPI?.download?.onProgress((data: any) => {
      setNativeDownloadProgress(data.percent);
    });

    const unsubscribeDownloadCompleted = (window as any).electronAPI?.download?.onCompleted((data: any) => {
      setIsDownloadingNative(false);
      setIsInstalling(true);
      handleRunInstaller(data.filePath);
    });

    const unsubscribeDownloadError = (window as any).electronAPI?.download?.onError((message: string) => {
      setIsDownloadingNative(false);
      toast({
        title: 'Download Failed',
        description: message,
        variant: 'destructive',
      });
    });

    return () => {
      if (unsubscribeDownloadProgress) unsubscribeDownloadProgress();
      if (unsubscribeDownloadCompleted) unsubscribeDownloadCompleted();
      if (unsubscribeDownloadError) unsubscribeDownloadError();
    };
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isInstalling) {
      interval = setInterval(async () => {
        const status = await onboardingService.checkOllama();
        if (status.installed) {
          setIsInstalling(false);
          setOllamaStatus(status);
          toast({
            title: 'Ollama Installed',
            description: 'We detected Ollama is now installed on your system.',
          });
          clearInterval(interval);
        }
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [isInstalling]);

  const loadConfigStatus = async () => {
    try {
      const status = await onboardingService.getConfigStatus();
      setConfigStatus(status);
    } catch (err) {
      setError('Failed to load configuration status');
    }
  };

  const performInitialOllamaCheck = async () => {
    setLoading(true);
    try {
      const status = await onboardingService.checkOllama();
      setOllamaStatus(status);

      // Track ollama detection
      if (status.installed) {
        await telemetryService.trackPhase('ollama_detected', {
          version: status.version,
          running: status.running,
          modelsCount: status.models?.length || 0
        });
      }
    } catch (err) {
      // Silently fail initial check
      await telemetryService.trackError('ollama_check', 'Initial ollama check failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOllama = async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await onboardingService.checkOllama();
      setOllamaStatus(status);
      if (!status.installed) {
        setError('Ollama is not installed on your system.');
        await telemetryService.trackError('ollama_setup', 'Ollama not installed');
      } else if (status.installed && !status.running) {
        await telemetryService.track({
          phase: 'ollama_setup',
          status: 'in_progress',
          metadata: { reason: 'Ollama installed but not running' }
        });
        handleStartOllama();
      } else {
        await telemetryService.trackPhase('ollama_setup', {
          version: status.version,
          modelsCount: status.models?.length || 0
        });
      }
    } catch (err: any) {
      setError(`Failed to check Ollama: ${err.message || 'Unknown error'}`);
      await telemetryService.trackError('ollama_setup', err.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const handleStartOllama = async () => {
    setLoading(true);
    try {
      const result = await onboardingService.startOllama();
      if (result.success) {
        setTimeout(handleCheckOllama, 3000);
      } else {
        setError('Failed to start Ollama service. Please start it manually.');
      }
    } catch (err) {
      setError('Error starting Ollama service');
    } finally {
      setLoading(false);
    }
  };

  const handleNativeDownload = async () => {
    setIsDownloadingNative(true);
    setNativeDownloadProgress(0);
    setError(null);
    try {
      // ✅ FIXED: Determine download URL based on OS
      const downloadUrl = isMac
        ? 'https://ollama.com/download/Ollama.dmg'
        : 'https://ollama.com/download/OllamaSetup.exe';

      const result = await (window as any).electronAPI.download.url(downloadUrl);
      if (!result.success) throw new Error(result.error);
    } catch (err: any) {
      setIsDownloadingNative(false);
      setError(`Download failed: ${err.message}`);
    }
  };

  const handleDetectEngine = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await (window as any).electronAPI.download.detectInstaller();
      if (!result.success) throw new Error(result.error);

      if (result.data.exists) {
        toast({
          title: 'Engine Detected',
          description: `Found installer in ${result.data.location === 'primary' ? 'app data' : 'downloads'}. Starting installation...`,
        });
        setIsInstalling(true);
        handleRunInstaller(result.data.filePath);
      } else {
        toast({
          title: 'Not Found',
          description: 'Could not find the Ollama installer in primary or secondary locations.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      setError(`Detection failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRunInstaller = async (filePath: string) => {
    try {
      const result = await (window as any).electronAPI.download.runInstaller(filePath);
      if (!result.success) throw new Error(result.error);
    } catch (err: any) {
      toast({ title: 'Installer Failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleOpenOllamaDownloadSite = async () => {
    try {
      await (window as any).electronAPI.browser.openWindow('https://ollama.com/download');
    } catch (err) {
      setError('Failed to open download site');
    }
  };

  const handleOpenDownloadsFolder = async () => {
    try {
      if (isMac) {
        // macOS: Open Downloads folder
        await (window as any).electronAPI.shell.openPath(`${process.env.HOME}/Downloads`);
      } else {
        // Windows: Open Downloads folder
        await (window as any).electronAPI.shell.openPath(`${process.env.USERPROFILE}\\Downloads`);
      }
    } catch (err: any) {
      toast({
        title: 'Could not open Downloads folder',
        description: 'Please navigate to your Downloads folder manually and double-click the Ollama installer.',
        variant: 'destructive',
      });
    }
  };

  const handleReloadApp = () => {
    window.location.reload();
  };

  const handleProceedToChat = async () => {
    // Track onboarding completion
    await telemetryService.trackPhase('onboarding_completed', {
      ollamaInstalled: ollamaStatus?.installed,
      ollamaRunning: ollamaStatus?.running,
      modelsAvailable: ollamaStatus?.models?.length || 0
    });
    
    // Navigate to chat and force a full page reload to ensure 
    // all systems (like Ollama detection) are freshly initialized
    window.location.href = '/chat';
  };
  const handleBrowseMoreModels = () => (window as any).electronAPI.shell.openExternal('https://ollama.com/library');
  const handleBackStep = () => navigate(-1);

  const renderModelCard = (model: ModelDetails) => (
    <Card key={model.name} className="hover:shadow-lg transition-all duration-300 relative overflow-hidden">
      <CardHeader className="pb-3 text-left">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-blue-500" />
            <CardTitle className="text-lg">{model.name}</CardTitle>
          </div>
          <Badge variant="outline">{model.details.family}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1">
            <Database className="w-4 h-4 text-gray-400" />
            <span>{formatBytes(model.size)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Cpu className="w-4 h-4 text-gray-400" />
            <span>{model.details.parameter_size}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-6">
            {(isDownloadingNative || isInstalling) && (
              <Card className="border-2 border-blue-500 bg-blue-50/10 dark:bg-blue-900/10">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center justify-center gap-2 text-left">
                    <Download className={isDownloadingNative ? 'animate-bounce' : ''} />
                    {isDownloadingNative ? 'Downloading Ollama...' : 'Installing Ollama...'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isDownloadingNative && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Progress</span>
                        <span>{nativeDownloadProgress}%</span>
                      </div>
                      <Progress value={nativeDownloadProgress} />
                    </div>
                  )}
                  {isInstalling && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 p-3 bg-blue-500/10 rounded-md">
                        <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                        <p className="text-sm font-medium">Detecting installation (every 5s)...</p>
                      </div>

                      {/* Manual Installation Guide */}
                      <Card className="bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800">
                        <CardHeader>
                          <CardTitle className="text-base flex items-center gap-2 text-amber-900 dark:text-amber-200">
                            <Settings className="w-4 h-4" />
                            Manual Installation Guide
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="space-y-3 text-sm text-amber-950 dark:text-amber-100">
                            <p className="font-semibold">If you already have the installer downloaded:</p>

                            <div className="bg-white dark:bg-gray-800 p-3 rounded-md space-y-2">
                              <p className="font-mono text-xs bg-gray-100 dark:bg-gray-900 p-2 rounded">
                                {isMac
                                  ? '📂 ~/Downloads/Ollama.dmg'
                                  : '📂 C:\\Users\\YourUsername\\Downloads\\OllamaSetup.exe'}
                              </p>

                              <ol className="list-decimal list-inside space-y-1">
                                <li>Open <strong>{isMac ? 'Finder' : 'File Explorer'}</strong></li>
                                <li>Go to <strong>Downloads folder</strong></li>
                                <li>Look for <strong>{isMac ? 'Ollama.dmg' : 'OllamaSetup.exe'}</strong></li>
                                <li>
                                  {isMac
                                    ? 'Double-click the .dmg file and follow the installation wizard'
                                    : 'Double-click the .exe file and follow the installation wizard'}
                                </li>
                                <li>After installation, close the installer</li>
                                <li>Restart NexusApp to detect</li>
                              </ol>
                            </div>

                            {/* <div className="pt-2 flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleOpenDownloadsFolder}
                              >
                                Open Downloads Folder
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleReloadApp}
                              >
                                Reload After Install
                              </Button>
                            </div> */}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {!ollamaStatus?.installed && !isDownloadingNative && !isInstalling && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="cursor-pointer hover:border-blue-500 transition-colors" onClick={handleNativeDownload}>
                  <CardHeader>
                    <Download className="w-8 h-8 mb-2 text-blue-500" />
                    <CardTitle>Download & Install</CardTitle>
                    <CardDescription>Automatic setup for {isMac ? 'macOS' : 'Windows'}</CardDescription>
                  </CardHeader>
                </Card>
                <Card className="cursor-pointer hover:border-gray-400 transition-colors" onClick={handleOpenOllamaDownloadSite}>
                  <CardHeader>
                    <Globe className="w-8 h-8 mb-2 text-gray-400" />
                    <CardTitle>Manual Download</CardTitle>
                    <CardDescription>Visit official website</CardDescription>
                  </CardHeader>
                </Card>
                <Button
                  onClick={handleDetectEngine}
                  variant="outline"
                  className="md:col-span-2 w-full py-6 border-dashed hover:border-blue-400"
                  disabled={loading}
                >
                  {loading ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Settings className="mr-2 h-4 w-4" />}
                  Detect Engine (if already downloaded)
                </Button>
              </div>
            )}

            {ollamaStatus && (
              <Card className="border-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="w-5 h-5 text-blue-500" />
                    Running Status
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center justify-center gap-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                      {ollamaStatus.installed ? <CheckCircle className="text-green-500" /> : <AlertCircle className="text-red-500" />}
                      <span>{ollamaStatus.installed ? 'Installed' : 'Not Found'}</span>
                    </div>
                    <div className="flex items-center justify-center gap-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                      {ollamaStatus.running ? <CheckCircle className="text-green-500" /> : <AlertCircle className="text-yellow-500" />}
                      <span>{ollamaStatus.running ? 'Running' : 'Stopped'}</span>
                    </div>
                  </div>
                  {ollamaStatus.installed && !ollamaStatus.running && (
                    <Button onClick={handleStartOllama} className="w-full" disabled={loading}>
                      {loading ? <Loader2 className="animate-spin mr-2" /> : null}
                      Start Service
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {ollamaStatus?.running && ollamaStatus.models.length > 0 && (
              <div className="space-y-4">
                <h4 className="font-semibold text-left">Your Models</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ollamaStatus.models.map(renderModelCard)}
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={handleBrowseMoreModels} className="flex-1">Browse More</Button>
                  <Button onClick={handleProceedToChat} className="flex-1 bg-green-600 hover:bg-green-700">Continue to Chat</Button>
                </div>
              </div>
            )}

            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

            {!ollamaStatus?.running && !isDownloadingNative && !isInstalling && (
              <Button onClick={handleCheckOllama} variant="outline" className="w-full mt-4" disabled={loading}>
                {loading && <Loader2 className="animate-spin mr-2 h-4 w-4" />}
                Refresh Status
              </Button>
            )}
          </div>
        );
      case 1:
        return (
          <div className="text-center space-y-6 py-8">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600">
              <CheckCircle className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-xl font-bold">You're All Set!</h3>
              <p className="text-gray-500">Your AI environment is ready to use.</p>
            </div>
            <Button onClick={handleProceedToChat} className="w-full py-6 text-lg">Start Conversing</Button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-900 overflow-y-auto">
      <div className="p-4 md:p-8 max-w-4xl mx-auto w-full flex-grow flex flex-col justify-center space-y-8">
        <div className="flex justify-between items-center text-left">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Setup Environment</h1>
            <p className="text-gray-500">Configure your local AI engine</p>
          </div>
          <Button variant="ghost" onClick={handleBackStep} className="shrink-0">
            <ArrowLeft className="mr-2 h-4 w-4" />Back
          </Button>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 md:p-10 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700">
          {renderStepContent()}
        </div>

        <div className="text-center text-xs text-gray-400">
          Nexus uses your local hardware for privacy-first intelligence.
        </div>
      </div>
    </div>
  );
};

export default OnboardingPage;
