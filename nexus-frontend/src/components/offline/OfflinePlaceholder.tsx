import React, { useEffect, useState } from 'react';
import { Wifi, RefreshCw, Clock } from 'lucide-react';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

interface OfflinePlaceholderProps {
    title?: string;
    description?: string;
    icon?: React.ReactNode;
    showRetryButton?: boolean;
    onRetry?: () => void;
    isLoading?: boolean;
}

export const OfflinePlaceholder: React.FC<OfflinePlaceholderProps> = ({
    title = 'You\'re Offline',
    description = 'Plans and payments require an internet connection.',
    icon,
    showRetryButton = true,
    onRetry,
    isLoading = false,
}) => {
    const { isOnline, canReachBackend } = useNetworkStatus();
    const [pulseActive, setPulseActive] = useState(true);

    // Pulse animation for the icon
    useEffect(() => {
        if (!isOnline) {
            const interval = setInterval(() => {
                setPulseActive((prev) => !prev);
            }, 1500);
            return () => clearInterval(interval);
        }
    }, [isOnline]);

    if (isOnline) {
        return null;
    }

    return (
        <div className="w-full h-full flex items-center justify-center px-4 py-2 my-16">
            <div className="w-full max-w-5xl">
                {/* Landscape Layout - Two Columns */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-center">
                    {/* Left Side - Animated Icon */}
                    <div className="flex justify-center lg:justify-end order-2 lg:order-1 mx-auto">
                        <div className="relative w-32 h-32 lg:w-40 lg:h-40">
                            {/* Outer pulsing ring */}
                            <div
                                className={`absolute inset-0 rounded-full border-2 border-red-500 transition-all duration-1500 ${pulseActive ? 'scale-100 opacity-100' : 'scale-125 opacity-0'
                                    }`}
                            />

                            {/* Middle pulsing ring */}
                            <div
                                className={`absolute inset-2 rounded-full border-2 border-red-400 transition-all duration-1500 ${pulseActive ? 'opacity-0' : 'opacity-100'
                                    }`}
                            />

                            {/* Main icon */}
                            <div className="absolute inset-0 bg-gradient-to-br from-red-500/10 to-orange-500/10 rounded-full flex items-center justify-center border-2 border-red-500/30">
                                {icon ? (
                                    icon
                                ) : (
                                    <div className="relative">
                                        <Wifi className="w-16 h-16 lg:w-20 lg:h-20 text-red-500" strokeWidth={1.5} />
                                        {/* <div className="absolute inset-0 flex items-center justify-center">
                                            <div className="w-3 h-3 bg-red-500 rounded-full" />
                                        </div> */}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right Side - Content */}
                    <div className="order-1 lg:order-2 text-center lg:text-left">
                        {/* Title */}
                        <h2 className="text-3xl lg:text-4xl font-bold text-gray-900 dark:text-gray-100 mb-3">{title}</h2>

                        {/* Description */}
                        <p className="text-gray-600 dark:text-gray-400 mb-5 text-sm lg:text-base leading-relaxed">{description}</p>

                        {/* Waiting indicator with dots animation */}
                        <div className="flex justify-center lg:justify-start items-center gap-2 mb-5">
                            <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
                            <span className="text-xs lg:text-sm text-gray-600 dark:text-gray-500">
                                Waiting for connection
                                <span className="inline-flex gap-1 ml-2">
                                    <span
                                        className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce"
                                        style={{ animationDelay: '0s' }}
                                    />
                                    <span
                                        className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce"
                                        style={{ animationDelay: '0.2s' }}
                                    />
                                    <span
                                        className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce"
                                        style={{ animationDelay: '0.4s' }}
                                    />
                                </span>
                            </span>
                        </div>

                        {/* Info box with tips - Compact */}
                        <div className="bg-gray-100 dark:bg-gray-800/50 border border-gray-300 dark:border-gray-700 rounded-lg p-3 mb-5">
                            <div className="space-y-1.5 text-xs lg:text-sm text-gray-700 dark:text-gray-400">
                                <p className="flex items-center gap-2 justify-center lg:justify-start">
                                    <span className="text-amber-500">•</span>
                                    <span>Check your internet connection</span>
                                </p>
                                <p className="flex items-center gap-2 justify-center lg:justify-start">
                                    <span className="text-amber-500">•</span>
                                    <span>Ensure your network is active</span>
                                </p>
                                <p className="flex items-center gap-2 justify-center lg:justify-start">
                                    <span className="text-amber-500">•</span>
                                    <span>Plans will load automatically once online</span>
                                </p>
                            </div>
                        </div>

                        {/* Button + Status in Row */}
                        <div className="flex flex-col lg:flex-row gap-3 items-center lg:items-center justify-center lg:justify-start">
                            {/* Retry Button */}
                            {showRetryButton && onRetry && (
                                <button
                                    onClick={onRetry}
                                    disabled={isLoading}
                                    className="w-full lg:w-auto py-2.5 px-6 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap"
                                >
                                    {isLoading ? (
                                        <>
                                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                            Checking...
                                        </>
                                    ) : (
                                        <>
                                            <RefreshCw className="w-3.5 h-3.5" />
                                            Retry
                                        </>
                                    )}
                                </button>
                            )}

                            {/* Connection status indicator */}
                            <div className="flex items-center justify-center gap-2 p-2.5 bg-gray-100 dark:bg-gray-900/50 rounded-lg border border-gray-300 dark:border-gray-700/50 whitespace-nowrap">
                                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                <span className="text-xs text-gray-700 dark:text-gray-400">
                                    Status: <span className="text-red-600 dark:text-red-400 font-medium">Offline</span>
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default OfflinePlaceholder;
