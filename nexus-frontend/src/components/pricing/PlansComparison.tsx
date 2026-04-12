import { useState, useEffect } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Plan {
    id: string;
    name: string;
    display_name: string;
    price_monthly: number;
    price_yearly: number;
    currency: string;
    entitlements: any;
}

interface EntitlementDefinition {
    id: string;
    key: string;
    type: string;
    category: string;
    description: string;
    default_value: any;
}

interface PlansComparisonProps {
    plans: Plan[];
    billingPeriod: 'monthly' | 'yearly';
    isOpen: boolean;
    onClose: () => void;
    entitlementDefinitions: EntitlementDefinition[];
}

export default function PlansComparison({
    plans,
    billingPeriod,
    isOpen,
    onClose,
    entitlementDefinitions,
}: PlansComparisonProps) {
    const [expandedCategories, setExpandedCategories] = useState<string[]>(['capabilities', 'limits']);

    // Beautify entitlement key for display
    const beautifyEntitlementKey = (key: string): string => {
        if (!key || typeof key !== 'string') {
            return 'Unknown Feature';
        }

        const parts = key.split('.');
        const lastPart = parts[parts.length - 1];

        return lastPart
            .split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ')
            .replace(/Mb/g, '(MB)')
            .replace(/Api/g, 'API')
            .replace(/Ttl/g, 'TTL');
    };

    const toggleCategory = (category: string) => {
        setExpandedCategories(prev =>
            prev.includes(category)
                ? prev.filter(c => c !== category)
                : [...prev, category]
        );
    };

    const formatPrice = (amount: number, currency: string) => {
        if (amount === 0) return 'Free';
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: currency,
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount / 100);
    };

    const getPlanValue = (plan: Plan, entitlementKey: string) => {
        const value = plan.entitlements?.[entitlementKey];
        if (value === true) return '✓';
        if (value === false || !value) return '✗';
        if (typeof value === 'number') return value.toString();
        if (typeof value === 'string') return value;
        return '—';
    };

    // Group entitlements by category using real server data
    const groupedEntitlements = (entitlementDefinitions || []).reduce((acc, def) => {
        if (!def || !def.key) return acc;
        const category = def.category || 'General';
        if (!acc[category]) acc[category] = [];
        acc[category].push(def);
        return acc;
    }, {} as { [key: string]: EntitlementDefinition[] });

    return (
        <div
            className={`fixed bottom-0 left-0 right-0 bg-gray-900 dark:bg-gray-950 border-t border-gray-700 rounded-t-2xl shadow-2xl transition-all duration-300 ease-out z-40 ${isOpen ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0 pointer-events-none'
                }`}
            style={{
                maxHeight: '80vh',
                overflowY: 'auto',
            }}
        >
            <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
                {/* Header */}
                <div className="flex justify-between items-center mb-6 sticky top-0 bg-gray-900 dark:bg-gray-950 pb-4 border-b border-gray-700">
                    <h2 className="text-2xl font-bold text-white">Compare All Plans</h2>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-gray-800 dark:hover:bg-gray-800 rounded-lg transition"
                    >
                        <X className="w-5 h-5 text-gray-400 hover:text-white" />
                    </button>
                </div>

                {/* Plan Headers with Pricing */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    {plans.map(plan => {
                        const price = billingPeriod === 'yearly' ? plan.price_yearly : plan.price_monthly;
                        return (
                            <div key={plan.id} className="text-center">
                                <h3 className="text-lg font-bold text-white mb-2">{plan.display_name}</h3>
                                <div className="text-3xl font-bold text-white mb-1">
                                    {formatPrice(price, plan.currency)}
                                </div>
                                <p className="text-xs text-gray-400">
                                    /{billingPeriod === 'monthly' ? 'month' : 'year'}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Comparison Table */}
                <div className="space-y-4">
                    {Object.entries(groupedEntitlements).map(([category, entitlements]) => (
                        <div key={category} className="border border-gray-700 rounded-lg overflow-hidden">
                            {/* Category Header */}
                            <button
                                onClick={() => toggleCategory(category)}
                                className="w-full bg-gray-800 hover:bg-gray-700 p-4 flex items-center justify-between transition"
                            >
                                <h3 className="font-semibold text-white">{category}</h3>
                                <ChevronDown
                                    className={`w-5 h-5 transition-transform ${expandedCategories.includes(category) ? 'rotate-180' : ''
                                        }`}
                                />
                            </button>

                            {/* Entitlements */}
                            {expandedCategories.includes(category) && (
                                <div className="divide-y divide-gray-700 bg-gray-900/50">
                                    {entitlements.map(entitlement => (
                                        <div key={entitlement.id} className="p-4">
                                            <div className="mb-3">
                                                <h4 className="font-medium text-white mb-1">{beautifyEntitlementKey(entitlement.key)}</h4>
                                                <p className="text-sm text-gray-400">{entitlement.description}</p>
                                            </div>

                                            {/* Plan Values */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                                {plans.map(plan => (
                                                    <div
                                                        key={plan.id}
                                                        className="text-center p-2 bg-gray-800/50 rounded text-white font-medium"
                                                    >
                                                        <span
                                                            className={
                                                                getPlanValue(plan, entitlement.key) === '✗'
                                                                    ? 'text-red-400'
                                                                    : 'text-green-400'
                                                            }
                                                        >
                                                            {getPlanValue(plan, entitlement.key)}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* Close Button */}
                <div className="mt-6 text-center">
                    <Button onClick={onClose} variant="outline" className="px-8">
                        Close Comparison
                    </Button>
                </div>
            </div>
        </div>
    );
}
