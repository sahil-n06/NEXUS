import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import {
    Check,
    Loader2,
    PartyPopper,
    Gift,
    Calendar,
    CreditCard,
    User,
    Mail,
    Shield,
    ChevronRight,
    Sparkles
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

interface PlanData {
    name: string;
    description: string;
    price: number;
    price_monthly?: number;
    price_yearly?: number;
    currency: string;
    billingPeriod: string;
    seats: number;
    features: string[];
    stripeProductId: string;
    stripePriceId: string;
    id: string;
}

interface SubscriptionData {
    active: boolean;
    subscriptionStatus: string;
    plan: PlanData;
    validUntil: string;
    stripeCustomerId: string;
    stripeSubscriptionId: string;
    isCoupon?: boolean;
    user: {
        id: string;
        name: string;
        email: string;
        status: string;
    };
}

export default function PlanConfirmation() {
    const navigate = useNavigate();
    const location = useLocation();
    const { toast } = useToast();

    const [subscriptionData, setSubscriptionData] = useState<SubscriptionData | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Check if we have subscription data from location state
        const locationData = location.state?.subscription as any;

        if (locationData) {
            // Normalize location data to match SubscriptionData interface
            // The data from polling session-status might be structured differently
            const normalizedData: SubscriptionData = {
                active: locationData.active ?? locationData.isCompleted ?? true,
                subscriptionStatus: locationData.subscriptionStatus ?? locationData.status ?? 'active',
                plan: {
                    ...locationData.plan,
                    name: locationData.plan?.display_name || locationData.plan?.name || 'Pro Plan',
                    price: locationData.plan?.price ?? locationData.amount ?? 0,
                    price_monthly: locationData.plan?.price_monthly ?? 0,
                    price_yearly: locationData.plan?.price_yearly ?? 0,
                    currency: locationData.plan?.currency ?? locationData.currency ?? 'USD',
                    features: Array.isArray(locationData.plan?.features) ? locationData.plan.features : [],
                    billingPeriod: locationData.plan?.billing_cycle || locationData.plan?.billingPeriod || 'monthly',
                    seats: locationData.plan?.seats || 1
                },
                validUntil: locationData.validUntil ?? locationData.entitlements?.expires_at ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                stripeCustomerId: locationData.stripeCustomerId ?? locationData.customer_id ?? locationData.stripe_customer_id ?? 'N/A',
                stripeSubscriptionId: locationData.stripeSubscriptionId ?? locationData.subscription_id ?? locationData.stripe_subscription_id ?? 'N/A',
                user: {
                    id: locationData.user?.id || '',
                    name: locationData.user?.name || locationData.user?.fullName || 'User',
                    email: locationData.user?.email || '',
                    status: locationData.user?.status || 'active'
                }
            };
            setSubscriptionData(normalizedData);
            setIsLoading(false);

            // FORCE SYNC: Ensure EntitlementManager is up-to-date with the new plan
            // This prevents "Free Plan" limits from persisting if a sync was pending
            if (normalizedData.user?.id) {
                console.log('🔄 Forcing entitlement refresh after confirmation...');
                // We use the fire-and-forget pattern here to not block UI rendering
                // but the entitlements will be ready when they navigate away
                const token = localStorage.getItem('sessionToken');
                if (token && (window as any).electronAPI?.entitlements?.refresh) {
                    (window as any).electronAPI.entitlements.refresh(normalizedData.user.id, token)
                        .then(() => console.log('✅ Entitlements refreshed successfully'))
                        .catch((err: any) => console.warn('⚠️ Entitlement refresh warning:', err));
                }
            }
        } else {
            // If no data in location state, fetch from backend
            fetchSubscriptionStatus();
        }
    }, [location]);

    const fetchSubscriptionStatus = async () => {
        try {
            const sessionToken = localStorage.getItem('sessionToken');

            if (!sessionToken) {
                toast({
                    title: 'Session Not Found',
                    description: 'Please login again.',
                    variant: 'destructive',
                });
                navigate('/auth/login');
                return;
            }

            const response = await (window as any).electronAPI.backend.apiCall({
                method: 'GET',
                endpoint: '/payments/subscription-status',
                token: sessionToken,
            });

            if (response.success && response.data) {
                setSubscriptionData(response.data);
            } else {
                toast({
                    title: 'Failed to Load Subscription',
                    description: 'Unable to fetch your subscription details.',
                    variant: 'destructive',
                });
                navigate('/auth/plans');
            }
        } catch (error) {
            console.error('Failed to fetch subscription:', error);
            toast({
                title: 'Error',
                description: 'Something went wrong. Please try again.',
                variant: 'destructive',
            });
            navigate('/auth/plans');
        } finally {
            setIsLoading(false);
        }
    };

    const handleContinueToOnboarding = () => {
        navigate('/onboarding', {
            state: {
                plan: subscriptionData?.plan,
                subscription: subscriptionData,
            },
        });
    };

    const formatCurrency = (amount: number | undefined | null, currency: string | undefined | null) => {
        const symbol = currency === 'INR' ? '₹' : '$';
        const numAmount = Number(amount || 0);
        return `${symbol}${numAmount.toFixed(2)}`;
    };

    const formatDate = (dateString: string | undefined | null) => {
        if (!dateString) return 'Not Available';
        try {
            const date = new Date(dateString);
            if (isNaN(date.getTime())) return 'Not Available';
            return format(date, 'MMM dd, yyyy');
        } catch (error) {
            return 'Not Available';
        }
    };

    if (isLoading) {
        return (
            <div className="h-screen w-screen bg-white dark:bg-gray-900 flex items-center justify-center" style={{ height: '100vh', overflow: 'hidden' }}>
                <div className="text-center space-y-4">
                    <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto" />
                    <p className="text-gray-600 dark:text-gray-400">Loading your subscription details...</p>
                </div>
            </div>
        );
    }

    if (!subscriptionData) {
        return null;
    }

    const { plan, validUntil, user, active, subscriptionStatus, isCoupon } = subscriptionData;


    // Reset model quota and navigate to chat (ensures quotas reset before reload)
    const handleResetQuota = async () => {
        try {
            const sessionResult = await (window as any).electronAPI.session.get();
            if (sessionResult?.success && sessionResult?.data?.user?.id) {
                const userId = sessionResult.data.user.id;
                console.log('[PlanConfirmation] 🔄 Resetting model quota for user:', userId);

                // Clear preferred models (resets user preferred model list)
                if ((window as any).electronAPI?.ollama?.setPreferredModels) {
                    try {
                        await (window as any).electronAPI.ollama.setPreferredModels(userId, []);
                        console.log('[PlanConfirmation] ✅ Preferred models cleared');
                    } catch (e) {
                        console.warn('[PlanConfirmation] ⚠️ Failed to clear preferred models:', e);
                    }
                }

                // If a usage API exists to reset quotas, call it as well
                if ((window as any).electronAPI?.usage?.resetModelQuota) {
                    try {
                        await (window as any).electronAPI.usage.resetModelQuota(userId);
                        console.log('[PlanConfirmation] ✅ Model quota reset via usage.resetModelQuota');
                    } catch (e) {
                        console.warn('[PlanConfirmation] ⚠️ Failed to reset model quota via usage API:', e);
                    }
                }
            }
        } catch (err) {
            console.warn('[PlanConfirmation] ❌ Failed to reset model quota:', err);
        }
    };

    const handleToGoChat = async () => {
        await handleResetQuota();
        navigate('/chat');
        window.location.reload();
    };

    return (
        <div
            className="w-screen bg-white dark:bg-gray-900"
            style={{
                height: '100vh',
                width: '100vw',
                overflowY: 'auto',
                overflowX: 'hidden',
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            <div className="flex-1 p-4 sm:p-6">
                <div className="max-w-4xl mx-auto py-6 sm:py-12">
                    {/* Success Header */}
                    <div className="text-center mb-6 sm:mb-12 space-y-4">
                        <div className='flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8'>
                            <div className="flex justify-center">
                                <div className="relative">
                                    <div className={`w-24 h-24 bg-primary/10 border-primary border-4 rounded-full flex items-center justify-center shadow-lg`}>
                                        {isCoupon ? (
                                            <Gift className="w-12 h-12 text-primary" />
                                        ) : (
                                            <PartyPopper className="w-12 h-12 text-primary" />
                                        )}
                                    </div>
                                    <div className="absolute -top-2 -right-2">
                                        <Sparkles className="w-8 h-8 text-yellow-500 dark:text-yellow-400 animate-pulse" />
                                    </div>
                                </div>
                            </div>

                            <div className="text-center sm:text-left">
                                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 dark:text-white">
                                    {isCoupon ? 'Redemption Successful! 🎁' : 'Payment Successful! 🎉'}
                                </h1>
                                <p className="text-sm sm:text-base lg:text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
                                    {isCoupon
                                        ? "Your coupon access has been activated! Enjoy your premium experience."
                                        : "Your subscription is now active and ready to use. Let's set up your AI models!"}
                                </p>
                            </div>
                        </div>

                        <Alert className={`bg-primary/5 border-primary/20 max-w-2xl mx-auto`}>
                            <Shield className={`h-4 w-4 text-primary`} />
                            <AlertDescription className={`text-foreground/80`}>
                                <strong>Subscription Status:</strong> {subscriptionStatus} • Valid until {formatDate(validUntil)}
                            </AlertDescription>
                        </Alert>
                    </div>

                    {/* Subscription Details Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                        {/* Plan Details Card */}
                        <Card className="lg:col-span-2">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-primary/10 border-2 border-primary rounded-lg flex items-center justify-center">
                                            <Shield className="w-6 h-6 text-primary" />
                                        </div>
                                        {plan.name}
                                    </CardTitle>
                                    <Badge variant="default" className="bg-primary hover:bg-primary/90">
                                        {active ? 'Active' : 'Inactive'}
                                    </Badge>
                                </div>
                                <CardDescription>{plan.description}</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* Plan Features */}
                                <div className="space-y-3">
                                    <h3 className="font-semibold text-gray-900 dark:text-white">Included Features:</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {plan.features.map((feature, index) => (
                                            <div key={index} className="flex items-start gap-2">
                                                <Check className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                                                <span className="text-sm text-gray-700 dark:text-gray-300">{feature}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <Separator />

                                {/* Billing Details */}
                                <div className="space-y-3">
                                    <h3 className="font-semibold text-gray-900 dark:text-white">Billing Information:</h3>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-600 dark:text-gray-400">Plan Price</span>
                                            <span className="font-medium text-gray-900 dark:text-white">
                                                {formatCurrency(
                                                    plan.billingPeriod === 'yearly'
                                                        ? (plan.price_yearly || plan.price)
                                                        : (plan.price_monthly || plan.price),
                                                    plan.currency
                                                )}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-600 dark:text-gray-400">Billing Cycle</span>
                                            <span className="font-medium text-gray-900 dark:text-white capitalize">
                                                {plan.billingPeriod}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-gray-600 dark:text-gray-400">Seats</span>
                                            <span className="font-medium text-gray-900 dark:text-white">
                                                {plan.seats} User{plan.seats > 1 ? 's' : ''}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <Separator />

                                <div className="bg-primary/5 rounded-lg p-4">
                                     <div className="flex items-center gap-3 mb-2">
                                         <Calendar className="w-5 h-5 text-primary" />
                                         <h3 className="font-semibold text-gray-900 dark:text-white">Subscription Period</h3>
                                     </div>
                                     <div className="flex items-center justify-between">
                                         <div>
                                             <p className="text-sm text-gray-600 dark:text-gray-400">Valid Until</p>
                                             <p className="font-semibold text-lg text-primary">
                                                 {formatDate(validUntil)}
                                             </p>
                                         </div>
                                         <Badge variant="outline" className="border-primary/30 text-primary">
                                             Renews {plan.billingPeriod}
                                         </Badge>
                                     </div>
                                 </div>
                            </CardContent>
                        </Card>

                        {/* Account & Payment Info Sidebar */}
                        <div className="space-y-6">
                            {/* Account Details Card */}
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Account Details</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="flex items-start gap-3">
                                        <User className="w-5 h-5 text-gray-500 mt-0.5" />
                                        <div className="flex-1">
                                            <p className="text-xs text-gray-500 dark:text-gray-400">Name</p>
                                            <p className="text-sm font-medium text-gray-900 dark:text-white">{user.name}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <Mail className="w-5 h-5 text-gray-500 mt-0.5" />
                                        <div className="flex-1">
                                            <p className="text-xs text-gray-500 dark:text-gray-400">Email</p>
                                            <p className="text-sm font-medium text-gray-900 dark:text-white">{user.email}</p>
                                        </div>
                                    </div>

                                    <Separator />

                                    <div className="flex items-center gap-2">
                                        <Shield className="w-4 h-4 text-primary" />
                                        <span className="text-xs text-gray-600 dark:text-gray-400">
                                            Account Status: <span className="font-medium text-primary">{user.status}</span>
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Payment Method Card */}
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">Payment Method</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-primary/10 border-2 border-primary rounded-lg flex items-center justify-center">
                                            <CreditCard className="w-5 h-5 text-primary" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-gray-900 dark:text-white">Stripe</p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">Secure Payment</p>
                                        </div>
                                    </div>

                                    <Separator />

                                    <div className="space-y-1">
                                        <p className="text-xs text-gray-500 dark:text-gray-400">Customer ID</p>
                                        <p className="text-xs font-mono text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
                                            {subscriptionData.stripeCustomerId}
                                        </p>
                                    </div>

                                    <div className="space-y-1">
                                        <p className="text-xs text-gray-500 dark:text-gray-400">Subscription ID</p>
                                        <p className="text-xs font-mono text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
                                            {subscriptionData.stripeSubscriptionId}
                                        </p>
                                    </div>
                                </CardContent>
                            </Card>

                            {/* Receipt Note */}
                            <Alert>
                                <Mail className="h-4 w-4" />
                                <AlertDescription className="text-xs">
                                    Payment receipt sent to <strong>{user.email}</strong>
                                </AlertDescription>
                            </Alert>
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                        {/* <Button
                        onClick={handleContinueToOnboarding}
                        size="lg"
                        className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700 text-white"
                    >
                        Continue to Setup
                        <ChevronRight className="w-4 h-4 ml-2" />
                    </Button> */}

                        <Button
                            onClick={handleToGoChat}
                            variant="outline"
                            size="lg"
                            className="w-full sm:w-auto"
                        >
                            Go to Chat
                        </Button>
                    </div>

                    {/* Footer Note */}
                    <div className="text-center mt-8">
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Need help?{' '}
                            <button className="text-primary hover:underline font-medium">Contact Support</button>
                            {' '}or{' '}
                            <button className="text-primary hover:underline font-medium">View Documentation</button>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
