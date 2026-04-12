import { useState, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface PlansFilterNavProps {
    billingPeriod: 'monthly' | 'yearly';
    onBillingPeriodChange: (period: 'monthly' | 'yearly') => void;
    planType: 'personal' | 'business' | 'all';
    onPlanTypeChange: (type: 'personal' | 'business' | 'all') => void;
    selectedCurrency: string; // NEW: Selected currency (AUD/USD/INR/GBP)
    onCurrencyChange: (currency: string) => void; // NEW: Currency change handler
    availableCurrencies: string[]; // NEW: Available currencies from server
    detectedRegion?: string; // NEW: Server detected region code (AU/US/IN/GB)
    onShowComparison: () => void;
}

// Currency to Region mapping (with flags and names)
const CURRENCY_TO_REGION: { [key: string]: { code: string; name: string; flag: string } } = {
    'AUD': { code: 'AU', name: 'Australia', flag: '🇦🇺' },
    'USD': { code: 'US', name: 'United States', flag: '🇺🇸' },
    'INR': { code: 'IN', name: 'India', flag: '🇮🇳' },
    'GBP': { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
    'EUR': { code: 'EU', name: 'Europe', flag: '🇪🇺' },
    'CAD': { code: 'CA', name: 'Canada', flag: '🇨🇦' },
    'JPY': { code: 'JP', name: 'Japan', flag: '🇯🇵' },
    'SGD': { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
};

export default function PlansFilterNav({
    billingPeriod,
    onBillingPeriodChange,
    planType,
    onPlanTypeChange,
    selectedCurrency,
    onCurrencyChange,
    availableCurrencies,
    detectedRegion,
    onShowComparison,
}: PlansFilterNavProps) {
    const [showRegionDropdown, setShowRegionDropdown] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Build dynamic region list based on available currencies from server
    const availableRegions = availableCurrencies
        .map(currency => {
            const region = CURRENCY_TO_REGION[currency];
            if (!region) return null;
            return {
                currency: currency,
                code: region.code,
                name: region.name,
                flag: region.flag,
                displayName: `${region.flag} ${region.name} (${currency})`
            };
        })
        .filter(Boolean); // Remove null entries

    // Get current selected region info
    const currentRegion = availableRegions.find(r => r?.currency === selectedCurrency);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setShowRegionDropdown(false);
            }
        };

        if (showRegionDropdown) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [showRegionDropdown]);

    return (
        <div className="w-full top-0">
            <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
                {/* Main Filter Container */}
                <div className="flex flex-wrap lg:flex-row gap-4 items-center justify-center">
                    {/* Billing Period Toggle */}
                    <div className="inline-flex p-1 bg-gray-200 dark:bg-gray-800/50 backdrop-blur rounded-full">
                        <button
                            onClick={() => onBillingPeriodChange('monthly')}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${billingPeriod === 'monthly'
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                                }`}
                        >
                            Monthly
                        </button>
                        <button
                            onClick={() => onBillingPeriodChange('yearly')}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${billingPeriod === 'yearly'
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                                }`}
                        >
                            Yearly
                            <Badge variant="secondary" className="ml-2 text-xs">Save 20%</Badge>
                        </button>
                    </div>

                    {/* Plan Type Toggle */}
                    <div className="inline-flex p-1 bg-gray-200 dark:bg-gray-800/50 backdrop-blur rounded-full">
                        <button
                            onClick={() => onPlanTypeChange('all')}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${planType === 'all'
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                                }`}
                        >
                            All
                        </button>
                        <button
                            onClick={() => onPlanTypeChange('personal')}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${planType === 'personal'
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                                }`}
                        >
                            Personal
                        </button>
                        <button
                            onClick={() => onPlanTypeChange('business')}
                            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${planType === 'business'
                                ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-md'
                                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                                }`}
                        >
                            Business
                            <Badge variant="secondary" className="ml-2 text-xs">Coming Soon</Badge>
                        </button>
                    </div>

                    {/* Region Dropdown */}
                    <div className="relative" ref={dropdownRef}>
                        <button
                            onClick={() => availableRegions.length > 0 && setShowRegionDropdown(!showRegionDropdown)}
                            disabled={availableRegions.length === 0}
                            className={`flex items-center gap-2 px-4 py-2 bg-gray-200 dark:bg-gray-800/50 backdrop-blur rounded-full transition text-gray-700 dark:text-gray-300 ${
                                availableRegions.length === 0
                                    ? 'opacity-50 cursor-not-allowed'
                                    : 'hover:bg-gray-300 dark:hover:bg-gray-700/60 hover:text-gray-900 dark:hover:text-white cursor-pointer'
                            }`}
                        >
                            <span className="text-sm font-medium">
                                {availableRegions.length === 0
                                    ? 'Loading regions...'
                                    : currentRegion?.displayName || 'Select Region'}
                            </span>
                            {availableRegions.length > 0 && (
                                <ChevronDown
                                    className={`w-4 h-4 transition-transform ${showRegionDropdown ? 'rotate-180' : ''
                                        }`}
                                />
                            )}
                        </button>

                        {/* Dropdown Menu */}
                        {showRegionDropdown && availableRegions.length > 0 && (
                            <div className="absolute top-full right-0 mt-2 w-56 bg-white dark:bg-gray-900/95 backdrop-blur border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-50">
                                {availableRegions.map(r => (
                                    <button
                                        key={r.currency}
                                        onClick={() => {
                                            onCurrencyChange(r.currency);
                                            setShowRegionDropdown(false);
                                        }}
                                        className={`w-full text-left px-4 py-2 text-sm transition-colors ${selectedCurrency === r.currency
                                            ? 'bg-blue-600 text-white font-medium rounded-lg'
                                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white rounded-lg'
                                            }`}
                                    >
                                        {r.displayName}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Active Filters Info */}
                {/* <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                        Showing <span className="font-semibold">{planType}</span> plans in{' '}
                        <span className="font-semibold">{currentRegion?.name || 'selected region'}</span>{' '}
                        (Billed <span className="font-semibold">{billingPeriod}</span>)
                    </p>
                </div> */}
            </div>
        </div>
    );
}
