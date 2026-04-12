import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import {
    Calendar,
    Crown,
    ShieldCheck,
    Gem,
    Info,
    ListChecks,
    Target,
    CreditCard,
    Zap,
    History,
    Activity
} from 'lucide-react';
import type { SubscriptionData } from '@/hooks/useSubscription';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

// Helper to format date and handle seconds vs milliseconds
const formatDate = (val: number | string | null) => {
    if (!val) return 'N/A';
    const num = typeof val === 'string' ? new Date(val).getTime() : val;
    // If timestamp is in seconds (e.g. 1774674473), convert to ms
    const ms = num < 10000000000 ? num * 1000 : num;
    return new Date(ms).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

interface PlanDetailsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subscription: SubscriptionData | null;
    onRevokeSuccess?: () => void;
}

export function PlanDetailsDialog({
    open,
    onOpenChange,
    subscription,
}: PlanDetailsDialogProps) {
    const [planDescription, setPlanDescription] = useState<string | null>(null);
    const [planFeatures, setPlanFeatures] = useState<string[]>([]);
    const [isLoadingLocal, setIsLoadingLocal] = useState(false);

    useEffect(() => {
        const fetchLocalData = async () => {
            if (open && subscription?.user_id) {
                const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
                if (isElectron) {
                    setIsLoadingLocal(true);
                    try {
                        const result = await (window as any).electronAPI.database.subscription.getLicense(subscription.user_id);
                        if (result.success && result.data) {
                            setPlanDescription(result.data.description || null);

                            // Parse features from DB (stored as JSON string)
                            if (result.data.features) {
                                try {
                                    const parsedFeatures = JSON.parse(result.data.features);
                                    setPlanFeatures(Array.isArray(parsedFeatures) ? parsedFeatures : []);
                                } catch (e) {
                                    console.error('Failed to parse features from local DB', e);
                                    // Fallback to store features if parsing fails
                                    setPlanFeatures(subscription.features || []);
                                }
                            } else {
                                setPlanFeatures(subscription.features || []);
                            }
                        } else {
                            // Fallback to store data if DB fetch fails
                            setPlanFeatures(subscription.features || []);
                        }
                    } catch (err) {
                        console.error('Failed to fetch local plan info:', err);
                        // Fallback
                        setPlanFeatures(subscription.features || []);
                    } finally {
                        setIsLoadingLocal(false);
                    }
                } else {
                    // Web mode fallback
                    setPlanFeatures(subscription.features || []);
                }
            }
        };

        fetchLocalData();
    }, [open, subscription?.user_id, subscription?.features]);

    if (!subscription) return null;

    // Recognition logic: check both the flag and the "coupon-user" tag
    const isCouponMember =
        subscription.is_coupon_member === true ||
        (subscription as any).is_coupon_member === 1 ||
        (Array.isArray(subscription.tags) && subscription.tags.includes('coupon-user'));

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <div className="flex items-center gap-2 mb-2">
                        <div className="p-2 rounded-full bg-primary/10">
                            <Crown className="w-5 h-5 text-primary" />
                        </div>
                        <DialogTitle>Subscription Details</DialogTitle>
                    </div>
                    <DialogDescription>
                        Full overview of your current plan, permissions and benefits.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {/* Row 1: Current Plan & Wide Description */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className={cn(
                            "md:col-span-1 p-4 rounded-xl border shadow-sm transition-all hover:shadow-md",
                            isCouponMember
                                ? "border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20"
                                : "border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20"
                        )}>
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-semibold flex items-center gap-2">
                                    <Gem className="w-4 h-4 text-primary" />
                                    Current Plan
                                </h3>
                                {isCouponMember && (
                                    <Badge className="bg-gradient-to-r from-amber-500 to-orange-600 text-white border-none text-[10px]">
                                        COUPON MEMBER
                                    </Badge>
                                )}
                            </div>

                            <div className="space-y-3">
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-muted-foreground">Plan</span>
                                    <span className={cn(
                                        "font-bold text-primary"
                                    )}>
                                        {subscription.plan_name || (isCouponMember ? 'Coupon Access' : 'Pro Plan')}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-muted-foreground">Status</span>
                                    <Badge variant="outline" className={cn(
                                        "text-xs capitalize border-primary text-primary"
                                    )}>
                                        <ShieldCheck className="w-3 h-3 mr-1" />
                                        {isCouponMember ? 'Active (Coupon)' : (subscription.status || 'Active')}
                                    </Badge>
                                </div>
                                {!isCouponMember && (
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-muted-foreground">Billing</span>
                                        <span className="capitalize">{subscription.billing_period || 'Yearly'}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="md:col-span-2 p-4 rounded-xl border border-border bg-card shadow-sm">
                            <h3 className="font-semibold flex items-center gap-2 mb-3">
                                <Info className="w-4 h-4 text-amber-500" />
                                Description
                            </h3>
                            <div className="text-sm text-muted-foreground leading-relaxed">
                                {isLoadingLocal ? (
                                    <div className="animate-pulse space-y-2">
                                        <div className="h-4 bg-muted rounded w-full"></div>
                                        <div className="h-4 bg-muted rounded w-3/4"></div>
                                    </div>
                                ) : planDescription ? (
                                    <div className="max-h-[80px] overflow-y-auto pr-2 custom-scrollbar">
                                        {planDescription}
                                    </div>
                                ) : (
                                    <p className="italic">No additional details available for this plan selection.</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Validity, Features List, Recent Transaction */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Validity Section */}
                        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
                            <h3 className="font-semibold flex items-center gap-2 mb-4">
                                <Calendar className="w-4 h-4 text-primary" />
                                Validity
                            </h3>
                            <div className="space-y-3 text-sm">
                                <div className="flex justify-between border-b border-border/50 pb-1.5">
                                    <span className="text-muted-foreground">Renew Date</span>
                                    <span className="font-medium">{formatDate(subscription.next_billing_date)}</span>
                                </div>
                                <div className="flex justify-between border-b border-border/50 pb-1.5">
                                    <span className="text-muted-foreground">Expires On</span>
                                    <span className="font-medium">{formatDate(subscription.subscription_ends_at)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Device Count</span>
                                    <span className="font-medium">{subscription.seats} Lock(s)</span>
                                </div>
                            </div>
                        </div>

                        {/* Features List (Single Column) */}
                        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
                            <h3 className="font-semibold flex items-center gap-2 mb-4">
                                <ListChecks className="w-4 h-4 text-green-500" />
                                Key Features
                            </h3>
                            <div className="max-h-[220px] overflow-y-auto pr-2 custom-scrollbar">
                                <div className="flex flex-col gap-2">
                                    {isLoadingLocal ? (
                                        <div className="animate-pulse space-y-2">
                                            <div className="h-6 bg-muted rounded w-full"></div>
                                            <div className="h-6 bg-muted rounded w-full"></div>
                                        </div>
                                    ) : planFeatures.length > 0 ? (
                                        planFeatures.map((f) => (
                                            <div key={f} className="flex items-center gap-2 text-xs border-b border-border/30 pb-1">
                                                <Zap className="w-3 h-3 text-purple-400" />
                                                <span className="truncate">{f}</span>
                                            </div>
                                        ))
                                    ) : (
                                        <span className="text-xs text-muted-foreground italic">No modular features listed.</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Recent Transaction or Coupon Info */}
                        <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
                            <h3 className="font-semibold flex items-center gap-2 mb-4">
                                <History className="w-4 h-4 text-primary" />
                                {isCouponMember ? 'Coupon Info' : 'Last Payment'}
                            </h3>
                            {isCouponMember ? (
                                <div className="space-y-4">
                                    <div className="flex flex-col gap-1 p-3 rounded-lg bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50">
                                        <div className="flex justify-between items-center">
                                            <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400">
                                                <Target className="w-4 h-4" />
                                                Redeemed Access
                                            </div>
                                            <Badge className="text-[9px] h-4 bg-amber-600 dark:bg-amber-700 uppercase">
                                                Active
                                            </Badge>
                                        </div>
                                        <div className="text-[10px] text-muted-foreground mt-1 text-center font-medium">
                                            PROMOTIONAL OFFER
                                        </div>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground text-center border-t pt-2 italic">
                                        Granted via single-use coupon
                                    </div>
                                </div>
                            ) : subscription.recent_payment ? (
                                <div className="space-y-4">
                                    <div className="flex flex-col gap-1 p-3 rounded-lg bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/50">
                                        <div className="flex justify-between items-center">
                                            <div className="flex items-center gap-1.5 font-bold text-primary">
                                                <CreditCard className="w-4 h-4" />
                                                {subscription.recent_payment.amount} {subscription.recent_payment.currency}
                                            </div>
                                            <Badge className="text-[9px] h-4 bg-primary uppercase">
                                                {subscription.recent_payment.status}
                                            </Badge>
                                        </div>
                                        <div className="text-[10px] text-muted-foreground mt-1">
                                            {formatDate(subscription.recent_payment.date)}
                                        </div>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground truncate border-t pt-2">
                                        TX ID: <span className="font-mono text-[10px]">{subscription.recent_payment.id}</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-[100px] flex items-center justify-center border border-dashed rounded-lg text-xs text-muted-foreground">
                                    No payment history
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Categorized Entitlements (Capabilities & Limits) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {(() => {
                            let ent: any = null;
                            try {
                                ent = typeof subscription.entitlement === 'string'
                                    ? JSON.parse(subscription.entitlement)
                                    : subscription.entitlement;
                            } catch (e) { }

                            const caps = ent?.capabilities || {};
                            const lims = ent?.limits || {};

                            return (
                                <>
                                    {/* Capabilities Section */}
                                    <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
                                        <h3 className="font-semibold flex items-center gap-2 mb-4">
                                            <ShieldCheck className="w-4 h-4 text-primary" />
                                            Advanced Capabilities
                                        </h3>
                                        <div className="grid grid-cols-2 gap-2">
                                            {Object.entries(caps).map(([key, val]) => (
                                                <div key={key} className="flex items-center justify-between text-[11px] p-1.5 rounded bg-muted/30">
                                                    <span className="text-muted-foreground truncate mr-2" title={key}>
                                                        {key.split('.').pop()?.replace(/_/g, ' ')}
                                                    </span>
                                                    {val === true ? (
                                                        <Badge className="h-4 px-1 bg-green-500 text-[9px]">ENABLED</Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="h-4 px-1 text-[9px] opacity-50">DISABLED</Badge>
                                                    )}
                                                </div>
                                            ))}
                                            {Object.keys(caps).length === 0 && <span className="text-xs italic text-muted-foreground col-span-2">Standard features apply.</span>}
                                        </div>
                                    </div>

                                    {/* Limits Section */}
                                    <div className="p-4 rounded-xl border border-border bg-card shadow-sm">
                                        <h3 className="font-semibold flex items-center gap-2 mb-4">
                                            <Activity className="w-4 h-4 text-primary" />
                                            Usage Limits
                                        </h3>
                                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                                            {Object.entries(lims).map(([key, val]) => {
                                                // Format key names nicely
                                                const formatLimitKey = (k: string): string => {
                                                    const keyMap: Record<string, string> = {
                                                        'compare.model_limit': 'Compare Models',
                                                        'limits.file_uploads_per_day': 'Daily Uploads',
                                                        'limits.file_size_mb': 'File Size (MB)',
                                                        'limits.prompts_saved': 'Saved Prompts',
                                                        'limits.models_local': 'Local Models',
                                                        'limits.models_api': 'API Models',
                                                        'limits.users_max': 'Max Users',
                                                    };
                                                    return keyMap[k] || k.split('.').pop()?.replace(/_/g, ' ') || k;
                                                };

                                                return (
                                                    <div key={key} className="flex flex-col border-b border-border/50 pb-1">
                                                        <span className="text-[10px] text-muted-foreground uppercase tracking-tight">
                                                            {formatLimitKey(key)}
                                                        </span>
                                                        <span className="text-xs font-bold text-foreground">
                                                            {val as string}
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                            {Object.keys(lims).length === 0 && <span className="text-xs italic text-muted-foreground col-span-2">Unlimited or standard limits.</span>}
                                        </div>
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                </div>

                <div className="mt-2 p-3 bg-primary/5 border border-primary/20 rounded-lg flex items-start gap-3">
                    <Target className="w-4 h-4 text-primary mt-0.5" />
                    <p className="text-xs text-foreground/80 leading-tight">
                        All local AI processing and data privacy features are managed locally on this machine. Premium features require intermittent online verification.
                    </p>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export default PlanDetailsDialog;
