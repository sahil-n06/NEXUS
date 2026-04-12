import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Cpu, HardDrive, MemoryStick, Database, Info, RefreshCw, Layers, Activity, ShieldCheck, AlertCircle } from 'lucide-react';
import { SystemInfo } from '@/hooks/useSystemInfo';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    info: SystemInfo | null;
    onRefresh: () => void;
    loading?: boolean;
}

const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

const SystemInfoDialog: React.FC<Props> = ({
    open,
    onOpenChange,
    info,
    onRefresh,
    loading,
}) => {
    // Traffic Light Logic
    const getHealthStatus = () => {
        if (!info) return { color: 'text-muted-foreground', label: 'Unknown', bg: 'bg-muted' };
        const freeGByes = info.freeRAM / (1024 ** 3);
        if (freeGByes > 8) return { color: 'text-emerald-500', label: 'Optimal', bg: 'bg-emerald-500/10', recommendation: 'Can run large/heavy models (8B+ parameter) smoothly.' };
        if (freeGByes > 4) return { color: 'text-amber-500', label: 'Moderate', bg: 'bg-amber-500/10', recommendation: 'Best suited for moderate models (3B-7B). May lag with heavy models.' };
        return { color: 'text-red-500', label: 'Critical', bg: 'bg-red-500/10', recommendation: 'Limited RAM. Use light/tiny models (Phi-3, TinyLlama) for stability.' };
    };

    const health = getHealthStatus();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl bg-background border-border text-foreground overflow-hidden">
                <DialogHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
                                <Activity className="w-5 h-5 text-primary" />
                                System Intelligence
                            </DialogTitle>
                            <DialogDescription className="text-muted-foreground mt-1">
                                Hardware Architecture: <span className="text-primary font-mono uppercase">{info?.arch || '...'}</span> ({info?.platform || '...'})
                            </DialogDescription>
                        </div>
                        {info && (
                            <div className={`px-3 py-1 rounded-full flex items-center gap-2 ${health.bg} border border-border`}>
                                <div className={`w-2 h-2 rounded-full ${health.color.replace('text', 'bg')} animate-pulse`} />
                                <span className={`text-[10px] font-bold uppercase tracking-widest ${health.color}`}>{health.label} Status</span>
                            </div>
                        )}
                    </div>
                </DialogHeader>

                {loading && !info && (
                    <div className="py-12 flex flex-col items-center justify-center gap-4 text-muted-foreground">
                        <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                        <p className="text-sm">Deep scanning hardware signature...</p>
                    </div>
                )}

                {info && (
                    <div className="space-y-6 pt-4">
                        {/* Main Stats Grid */}
                        <div className="grid grid-cols-2 gap-4 text-foreground">
                            {/* CPU Block */}
                            <div className="bg-muted/30 border border-border p-4 rounded-xl group hover:border-blue-500/30 transition-all">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        <Cpu className="w-4 h-4 text-blue-500" /> Processor
                                    </div>
                                    <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded uppercase font-mono">{info.arch}</span>
                                </div>
                                <div className="text-2xl font-bold">{info.cpuCores} <span className="text-sm font-normal text-muted-foreground">Cores</span></div>
                                <div className="mt-2 space-y-1">
                                    <div className="flex justify-between items-center text-[10px] text-muted-foreground">
                                        <span>Current Usage</span>
                                        <span className={info.cpuUsage > 80 ? 'text-red-500 font-bold' : 'text-primary'}>{info.cpuUsage ?? 0}%</span>
                                    </div>
                                    <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
                                        <div className={`h-full transition-all duration-500 ${info.cpuUsage > 80 ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${info.cpuUsage ?? 0}%` }} />
                                    </div>
                                </div>
                                <div className="text-[10px] text-muted-foreground leading-tight mt-3 italic font-medium" title={info.cpuBrand}>
                                    {info.cpuBrand}
                                </div>
                            </div>

                            {/* RAM Block */}
                            <div className="bg-muted/30 border border-border p-4 rounded-xl group hover:border-purple-500/30 transition-all">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                                    <MemoryStick className="w-4 h-4 text-purple-500" /> Architecture RAM
                                </div>
                                <div className="text-xl font-bold flex items-baseline gap-2">
                                    {formatBytes(info.freeRAM)}
                                    <span className="text-[10px] font-normal text-muted-foreground uppercase tracking-tighter">Available Signature</span>
                                </div>
                                <div className="w-full h-1.5 bg-muted rounded-full mt-3 overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-1000 ${health.color.replace('text', 'bg')}`}
                                        style={{ width: `${Math.round((info.freeRAM / info.totalRAM) * 100)}%` }}
                                    />
                                </div>
                                <div className="text-[9px] text-muted-foreground mt-2 flex justify-between">
                                    <span>Capacity: {formatBytes(info.totalRAM)}</span>
                                    <span className="font-mono">{Math.round((info.freeRAM / info.totalRAM) * 100)}% Ready</span>
                                </div>
                            </div>

                            {/* Disk Block */}
                            <div className="bg-muted/30 border border-border p-4 rounded-xl group hover:border-emerald-500/30 transition-all">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                                    <HardDrive className="w-4 h-4 text-emerald-500" /> Model Storage
                                </div>
                                <div className="text-xl font-bold">{formatBytes(info.freeDisk)}</div>
                                <div className="text-[10px] text-muted-foreground mt-1 uppercase tracking-widest leading-normal">
                                    Free GGUF/Ollama Provision
                                </div>
                            </div>

                            {/* GPU Block */}
                            <div className="bg-muted/30 border border-border p-4 rounded-xl group hover:border-orange-500/30 transition-all">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                                    <Database className="w-4 h-4 text-orange-500" /> Neural Accelerator
                                </div>
                                <div className="text-xl font-bold">
                                    {info.gpuAvailable ? 'Detected' : 'Native Core'}
                                </div>
                                <div className="text-[10px] text-muted-foreground mt-1 leading-tight uppercase font-mono line-clamp-2" title={info.gpuModel}>
                                    {info.gpuAvailable ? `${info.gpuModel} (${formatBytes(info.gpuMemory || 0)} VRAM)` : 'Fallback to CPU Threads'}
                                </div>
                            </div>
                        </div>

                        {/* AI Recommendation Layer */}
                        <div className={`p-4 rounded-xl border ${health.color.replace('text', 'border')}/20 ${health.bg} transition-colors`}>
                            <div className="flex items-center gap-2 text-sm font-bold mb-2">
                                {health.label === 'Optimal' ? <ShieldCheck className="w-4 h-4 text-emerald-500" /> : <AlertCircle className="w-4 h-4 text-amber-500" />}
                                Intelligence Recommendation
                            </div>
                            <p className="text-xs text-foreground/80 leading-relaxed italic">
                                {health.recommendation}
                            </p>
                            <div className="mt-3 flex items-center gap-4 text-[9px] uppercase tracking-widest text-muted-foreground font-bold">
                                <span className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> 8B+ Parameter Smooth</span>
                                <span className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-amber-500" /> 3B-7B Balanced</span>
                                <span className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-red-500" /> &lt; 3B Light</span>
                            </div>
                        </div>

                        <div className="flex justify-between items-center pt-2">
                            <span className="text-[9px] text-muted-foreground font-mono tracking-tighter uppercase whitespace-nowrap">Kernel Map: Nexus.Core.Hardware.Scanner</span>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={onRefresh}
                                disabled={loading}
                                className="bg-background border-border text-[10px] font-bold uppercase tracking-wider h-8 hover:bg-muted hover:text-primary transition-all duration-300 ml-4"
                            >
                                <RefreshCw className={`w-3 h-3 mr-2 ${loading ? 'animate-spin' : ''}`} />
                                {loading ? 'Analyzing...' : 'Refresh Hardware Map'}
                            </Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
};

export default SystemInfoDialog;
