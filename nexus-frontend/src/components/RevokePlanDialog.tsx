import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle, Crown, RefreshCw, Trash2, XCircle } from 'lucide-react';
import type { SubscriptionData } from '@/hooks/useSubscription';
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';

interface RevokePlanDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    subscription: SubscriptionData | null;
    onRevokeSuccess?: () => void;
}

export function RevokePlanDialog({
    open,
    onOpenChange,
    subscription,
    onRevokeSuccess,
}: RevokePlanDialogProps) {
    const [isLoading, setIsLoading] = useState(false);
    const { toast } = useToast();

    if (!subscription) return null;

    const handleRevoke = async () => {
        setIsLoading(true);
        try {
            const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
            if (isElectron) {
                // We'll implement this IPC handler next
                const result = await (window as any).electronAPI.database.subscription.revoke(subscription.user_id);
                if (result.success) {
                    toast({
                        title: 'Purchase Revoked',
                        description: 'Your subscription has been revoked and reset to the Free tier successfully. App will now refresh...',
                    });
                    
                    // Allow UI to settle and toast to appear before hard reload
                    setTimeout(() => {
                        window.location.reload();
                    }, 1000);
                    
                    onOpenChange(false);
                    if (onRevokeSuccess) onRevokeSuccess();
                } else {
                    toast({
                        title: 'Error',
                        description: result.error || 'Failed to revoke purchase.',
                        variant: 'destructive',
                    });
                }
            }
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message || 'An unexpected error occurred.',
                variant: 'destructive',
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-2 mb-2">
                        <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/30">
                            <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
                        </div>
                        <DialogTitle>Revoke Purchase</DialogTitle>
                    </div>
                    <DialogDescription>
                        You are about to cancel your premium subscription. Please read the following carefully.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-4">
                    {/* Current Plan Summary */}
                    <div className="p-4 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-md bg-amber-100 dark:bg-amber-900/30">
                                <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">Current Plan</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">{subscription.plan_name}</p>
                            </div>
                        </div>
                        <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">
                            Premium
                        </Badge>
                    </div>

                    {/* Disclaimers */}
                    <div className="space-y-3">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white px-1">Important Disclaimer:</h4>
                        
                        <Alert className="bg-yellow-50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-900/20 text-yellow-900 dark:text-yellow-100">
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                            <AlertDescription className="text-xs space-y-2">
                                <ul className="list-disc pl-4 space-y-1">
                                    <li><strong className="">Action is Final:</strong> You cannot undo this action once confirmed.</li>
                                    <li><strong className="">No Refunds:</strong> You won't get any refund. Your account will be downgraded <strong>after your current billing cycle</strong> ends.</li>
                                    <li><strong className="">Feature Reduction:</strong> Your premium features will resume being automatically reduced to the free tier limits.</li>
                                    <li><strong className="">Data/Legacy Loss:</strong> After the billing cycle is over, any features or data exceeding the free tier limits will be lost or restricted.</li>
                                </ul>
                            </AlertDescription>
                        </Alert>
                    </div>

                    <div className="flex items-start gap-3 p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-900/50">
                        <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                        <p className="text-[11px] text-blue-800 dark:text-blue-200">
                            Your subscription will remain <strong>Active</strong> until the end of your billing period on {new Date(subscription.next_billing_date * 1000).toLocaleDateString()}.
                        </p>
                    </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button 
                        variant="outline" 
                        onClick={() => onOpenChange(false)}
                        disabled={isLoading}
                        className="flex-1"
                    >
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Resume Plan
                    </Button>
                    <Button 
                        variant="destructive" 
                        onClick={handleRevoke}
                        disabled={isLoading}
                        className="flex-1"
                    >
                        {isLoading ? (
                            <span className="flex items-center gap-2">
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                Processing...
                            </span>
                        ) : (
                            <>
                                <XCircle className="w-4 h-4 mr-2" />
                                Revoke Plan
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default RevokePlanDialog;
