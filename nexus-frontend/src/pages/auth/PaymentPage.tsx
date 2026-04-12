import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Check,
  Loader2,
  ChevronLeft,
  AlertCircle,
  ShieldCheck,
  ExternalLink,
  RefreshCw
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import OfflineAlert from '@/components/OfflineAlert';

interface Plan {
  id: string;
  name: string;
  display_name: string;
  price: number;
  currency: string;
  billingPeriod: string;
  features: string[];
  badge?: string;
  popular?: boolean;
}

export default function PaymentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  // Get plan from location state
  const selectedPlan = location.state?.plan as Plan | undefined;
  const sessionToken = location.state?.sessionToken as string | undefined;

  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState<'review' | 'processing'>('review');
  const [checkoutSessionId, setCheckoutSessionId] = useState<string | null>(null);
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pollingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const paymentWindowOpenRef = useRef<boolean>(false);

  // User profile info (readonly from session)
  const [userInfo, setUserInfo] = useState({
    fullName: '',
    email: '',
  });

  useEffect(() => {
    // Redirect if no plan selected
    if (!selectedPlan) {
      toast({
        title: 'No Plan Selected',
        description: 'Please select a plan first.',
        variant: 'destructive',
      });
      navigate('/auth/plans');
      return;
    }

    // Load user info
    loadUserInfo();

    // Check for pending checkout session
    const pendingSessionId = localStorage.getItem('pendingCheckoutSessionId');
    if (pendingSessionId) {
      setStep('processing');
      setCheckoutSessionId(pendingSessionId);
      startPaymentStatusPolling();
    }

    // Setup payment event listeners
    if ((window as any).electronAPI?.payment) {
      // Listen for payment window events
      const cleanupWindowClosed = (window as any).electronAPI.payment.onWindowClosed(() => {
        console.log('💳 Payment window closed by user');
        if (paymentWindowOpenRef.current) {
          paymentWindowOpenRef.current = false;
          toast({
            title: 'Payment Window Closed',
            description: 'You can reopen checkout to complete your payment.',
          });
        }
      });

      const cleanupSuccess = (window as any).electronAPI.payment.onSuccess(() => {
        console.log('✅ Payment success event received');
        paymentWindowOpenRef.current = false;
        // Trigger immediate status check
        handleVerifyPayment();
      });

      const cleanupCancelled = (window as any).electronAPI.payment.onCancelled(() => {
        console.log('❌ Payment cancelled event received');
        paymentWindowOpenRef.current = false;
        stopPolling();
        toast({
          title: 'Payment Cancelled',
          description: 'You can try again when ready.',
          variant: 'destructive',
        });
      });

      // Cleanup on unmount
      return () => {
        stopPolling();
        cleanupWindowClosed();
        cleanupSuccess();
        cleanupCancelled();
      };
    }

    // Cleanup polling on unmount
    return () => {
      stopPolling();
    };
  }, [selectedPlan, navigate]);

  const loadUserInfo = async () => {
    try {
      if ((window as any).electronAPI?.session) {
        const session = await (window as any).electronAPI.session.get();

        if (session.success && session.data?.user) {
          setUserInfo({
            fullName: session.data.user.name || 'User',
            email: session.data.user.email || 'user@example.com',
          });
          console.log('✅ User session loaded for payment:', session.data.user.email);
          return;
        }
      }

      // Fallback to localStorage if session API unavailable
      const storedName = localStorage.getItem('userName') || 'User';
      const storedEmail = localStorage.getItem('userEmail') || 'user@example.com';
      setUserInfo({
        fullName: storedName,
        email: storedEmail,
      });
    } catch (error) {
      console.error('Failed to load user info:', error);
      setUserInfo({
        fullName: 'User',
        email: 'user@example.com',
      });
    }
  };

  const handleProceedToPayment = async () => {
    setIsLoading(true);
    setStep('processing');

    try {
      console.log('💳 Creating Stripe Checkout Session...');
      console.log('Plan ID:', selectedPlan.id);
      console.log('Billing Cycle:', selectedPlan.billingPeriod);

      // Call backend to create checkout session
      const response = await (window as any).electronAPI.backend.apiCall({
        method: 'POST',
        endpoint: '/payments/create-checkout-session',
        data: { 
          planId: selectedPlan.id,
          billingCycle: selectedPlan.billingPeriod,
          currency: selectedPlan.currency
        },
        token: sessionToken,
      });

      console.log('📝 Checkout Response:', response);

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Failed to create checkout session');
      }

      const { checkoutUrl, sessionId } = response.data;

      if (!checkoutUrl) {
        throw new Error('No checkout URL received from backend');
      }

      console.log('✅ Checkout URL received:', checkoutUrl);
      console.log('🎫 Session ID:', sessionId);

      // Store session ID for verification
      localStorage.setItem('pendingCheckoutSessionId', sessionId);
      setCheckoutSessionId(sessionId);
      paymentWindowOpenRef.current = true;

      // Open Stripe Checkout in new BrowserWindow
      if ((window as any).electronAPI?.payment?.openCheckout) {
        const windowResult = await (window as any).electronAPI.payment.openCheckout(checkoutUrl);

        if (windowResult.success) {
          console.log('💳 Payment window opened successfully');

          toast({
            title: '🛒 Checkout Opened',
            description: 'Complete your payment in the new window.',
          });

          // Start polling for payment status using the session handle
          startPaymentStatusPolling(sessionId);
        } else {
          throw new Error('Failed to open payment window');
        }
      } else {
        // Fallback: open in external browser (web version or old Electron)
        window.open(checkoutUrl, '_blank');

        toast({
          title: '🛒 Checkout Opened',
          description: 'Complete your payment in the new tab.',
        });

        startPaymentStatusPolling(sessionId);
      }

    } catch (error: any) {
      console.error('❌ Checkout creation error:', error);

      setStep('review');
      setIsLoading(false);

      toast({
        title: 'Checkout Failed',
        description: error.message || 'Unable to create checkout session. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const stopPolling = () => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
    if (pollingTimeoutRef.current) {
      clearTimeout(pollingTimeoutRef.current);
      pollingTimeoutRef.current = null;
    }
  };

  const startPaymentStatusPolling = (sessionId?: string) => {
    // Clear any existing intervals
    stopPolling();

    const currentSessionId = sessionId || checkoutSessionId || localStorage.getItem('pendingCheckoutSessionId');
    if (!currentSessionId) {
      console.warn('⚠️ Cannot start polling: No checkout session ID found');
      return;
    }

    console.log(`🔄 Starting payment status polling for session: ${currentSessionId}`);

    pollingIntervalRef.current = setInterval(async () => {
      try {
        const response = await (window as any).electronAPI.backend.apiCall({
          method: 'GET',
          endpoint: `/payments/session-status/${currentSessionId}`,
          token: sessionToken!,
        });

        console.log('📊 Payment Session Status:', response);

        if (response.success && response.data) {
          const { status, isCompleted, plan, user } = response.data;

          if (isCompleted && status === 'completed') {
            stopPolling();
            localStorage.removeItem('pendingCheckoutSessionId');
            localStorage.removeItem('pendingCheckoutUrl');

            console.log('✅ Payment successful! Session marked as completed');

            // ✅ Close Electron checkout window automatically if it's still open
            if (paymentWindowOpenRef.current && (window as any).electronAPI?.payment?.closeCheckout) {
              console.log('🛒 Closing checkout window...');
              (window as any).electronAPI.payment.closeCheckout();
              paymentWindowOpenRef.current = false;
            }

            // Save subscription data to local DB
            try {
              console.log('💾 Fetching full subscription status before caching...');
              const subResult = await (window as any).electronAPI.backend.apiCall({
                method: 'GET',
                endpoint: '/payments/subscription-status',
                token: sessionToken!,
              });
              
              const fullData = subResult.success ? subResult.data : response.data;
              console.log('💾 Saving subscription details from:', subResult.success ? 'subscription-status' : 'session-status');

              console.log('💾 Saving subscription details to local cache...');
              
              const userId = (fullData.user?.id || user?.id || (window as any).currentUser?.id);
              
              // Prepare the data for local storage - including the rich payload from session-status
              const result = await (window as any).electronAPI.database.subscription.saveCache({
                user_id: userId,
                local_user_id: 'desktop-user',
                name: fullData.user?.name || user?.name || userInfo.fullName,
                email: fullData.user?.email || user?.email || userInfo.email,
                subscription_data: {
                  ...fullData,
                  payment_status: status,
                  completed_at: new Date().toISOString()
                },
                entitlements_data: fullData.entitlements || null 
              });

              console.log('✅ Subscription cached locally');
              
              // Migrate to permanent table
              try {
                console.log('[PaymentPage] 🔄 Migrating to permanent license_details...');
                await (window as any).electronAPI.database.subscription.migrate(userId);
                console.log('[PaymentPage] ✅ Migration complete');
              } catch (migrateErr) {
                console.warn('[PaymentPage] ⚠️ Migration deferred:', migrateErr);
              }

              // Update renderer session
              const sessionResult = await (window as any).electronAPI.session.get();
              if (sessionResult.success && sessionResult.data) {
                const sessionData = {
                  user: {
                    ...sessionResult.data.user,
                    subscriptionStatus: user?.subscriptionStatus || 'active',
                    plan: user?.plan?.name || plan?.name || user?.plan, // Handle nested or flat plan
                    entitlements: response.data.entitlements // Save entitlements to session for local enforcement
                  },
                  authentication: sessionResult.data.authentication,
                };

                await (window as any).electronAPI.session.save(sessionData);
                console.log('✅ Local session updated with full plan and entitlements');
              }
            } catch (dbError) {
              console.error('⚠️ DB Error during payment confirmation:', dbError);
            }

            setIsLoading(false);

            toast({
              title: 'Payment Successful! 🎉',
              description: `Your ${plan?.display_name || plan?.name || selectedPlan.display_name || selectedPlan.name} subscription is now active.`,
            });

            // Navigate to confirmation page with the full data received
            setTimeout(() => {
              navigate('/auth/plan-confirmation', {
                state: {
                  subscription: response.data,
                },
              });
            }, 1000);
          } else if (status === 'failed') {
            stopPolling();
            handleCancelPayment();
            toast({
              title: 'Payment Failed',
              description: 'There was an issue processing your payment. Please try again.',
              variant: 'destructive',
            });
          }
        }
      } catch (error) {
        console.error('Status polling error:', error);
      }
    }, 3000);
  };

  const handleVerifyPayment = async () => {
    setIsLoading(true);
    
    const currentSessionId = checkoutSessionId || localStorage.getItem('pendingCheckoutSessionId');
    if (!currentSessionId) {
      setIsLoading(false);
      return;
    }

    try {
      console.log('🔍 Manually verifying checkout session...');

      const response = await (window as any).electronAPI.backend.apiCall({
        method: 'GET',
        endpoint: `/payments/session-status/${currentSessionId}`,
        token: sessionToken!,
      });

      if (response.success && response.data) {
        const { status, isCompleted, plan } = response.data;

        if (isCompleted && status === 'completed') {
          localStorage.removeItem('pendingCheckoutSessionId');

          toast({
            title: 'Subscription Active! ✅',
            description: `Your ${plan?.display_name || plan?.name || selectedPlan.display_name || selectedPlan.name} plan is active.`,
          });

          setTimeout(() => {
            navigate('/auth/plan-confirmation', {
              state: {
                subscription: response.data,
              },
            });
          }, 1500);
        } else {
          toast({
            title: 'Payment Pending',
            description: `Status: ${status}. We haven't received confirmation from Stripe yet.`,
            variant: 'default',
          });
        }
      } else {
        toast({
          title: 'Verification Failed',
          description: response.error || 'Unable to check payment status.',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      console.error('❌ Verification error:', error);
      toast({
        title: 'Verification Failed',
        description: error.message || 'Unable to verify payment.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancelPayment = () => {
    stopPolling();
    localStorage.removeItem('pendingCheckoutSessionId');
    paymentWindowOpenRef.current = false;
    setStep('review');
    setIsLoading(false);
    setCheckoutSessionId(null);

    toast({
      title: 'Payment Cancelled',
      description: 'You can start a new checkout session when ready.',
    });
  };

  if (!selectedPlan) {
    return null;
  }

  return (
    <div className="scrollable-page-wrapper bg-gradient-to-br from-gray-50 via-white to-gray-100 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 flex flex-col">
      {/* Offline Warning */}
      {/* <OfflineAlert
        showOn="auth"
        banner
        variant="destructive"
        message="You're offline. Payment processing requires an internet connection. Please connect to continue."
      /> */}

      {/* Header */}
      <div className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <div className={`w-2 h-2 rounded-full ${step === 'review' ? 'bg-blue-600' : 'bg-green-600'}`} />
              <span>Plan Review</span>
            </div>
            <div className="w-8 h-px bg-gray-300 dark:bg-gray-600" />
            <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <div className={`w-2 h-2 rounded-full ${step === 'processing' ? 'bg-blue-600 animate-pulse' : 'bg-gray-300'}`} />
              <span>Payment Processing</span>
            </div>
          </div>

          {step === 'processing' && (
            <div className="text-sm text-gray-500 dark:text-gray-400">
              Waiting for payment confirmation...
            </div>
          )}

          {step !== 'processing' && (
            <button
              onClick={() => navigate('/auth/plans')}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-sm font-medium">Back to Plans</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className={`${step === 'processing' ? 'w-full' : 'grid grid-cols-1 lg:grid-cols-3 gap-8'}`}>
            {/* Left Side - Content */}
            <div className={`${step === 'processing' ? 'w-full' : 'lg:col-span-2'} space-y-6`}>
              {/* Account Confirmation */}
              {step === 'review' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5" />
                      Account Confirmation
                    </CardTitle>
                    <CardDescription>
                      Review your account details for this subscription
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="fullName">Full Name</Label>
                      <Input
                        id="fullName"
                        value={userInfo.fullName}
                        readOnly
                        disabled
                        className="bg-gray-50 dark:bg-gray-800"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="email">Email Address</Label>
                      <Input
                        id="email"
                        type="email"
                        value={userInfo.email}
                        readOnly
                        disabled
                        className="bg-gray-50 dark:bg-gray-800"
                      />
                    </div>

                    <Alert className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                      <AlertCircle className="h-4 w-4 text-blue-600" />
                      <AlertDescription className="text-blue-800 dark:text-blue-200">
                        This is a digital subscription. No shipping or billing address required.
                      </AlertDescription>
                    </Alert>

                    <Separator />

                    <Alert className="bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800">
                      <ShieldCheck className="h-4 w-4 text-purple-600" />
                      <AlertDescription className="text-purple-800 dark:text-purple-200">
                        <strong>Secure Stripe Checkout:</strong> Complete your payment securely in the embedded checkout. Take your time - the session remains active.
                      </AlertDescription>
                    </Alert>

                    <Button
                      onClick={handleProceedToPayment}
                      disabled={isLoading}
                      className="w-full"
                      size="lg"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Loading Checkout...
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 mr-2" />
                          Proceed to Secure Payment
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* Processing State - Waiting for Payment */}
              {step === 'processing' && (
                <Card className="w-full">
                  <CardHeader>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex-1">
                        <CardTitle className="text-xl sm:text-2xl">Waiting for Payment</CardTitle>
                        <CardDescription className="mt-1">
                          Complete your payment in the secure checkout window
                        </CardDescription>
                      </div>
                      <Button
                        onClick={handleCancelPayment}
                        variant="outline"
                        size="sm"
                        className="self-start sm:self-auto"
                      >
                        <ChevronLeft className="w-4 h-4 mr-1" />
                        Cancel & Go Back
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Waiting Animation */}
                    <div className="flex flex-col items-center justify-center py-12 space-y-6">
                      <div className="relative">
                        <Loader2 className="w-20 h-20 text-blue-600 animate-spin" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <ShieldCheck className="w-10 h-10 text-blue-600" />
                        </div>
                      </div>
                      <div className="text-center space-y-2 max-w-md">
                        <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                          Secure Payment in Progress
                        </h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          A secure Stripe checkout window has opened. Complete your payment there and this page will automatically update.
                        </p>
                      </div>
                    </div>

                    {/* Payment Info Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
                        <div className="flex items-start gap-3">
                          <ShieldCheck className="w-5 h-5 text-blue-600 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100">Secure Payment</p>
                            <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">256-bit SSL encryption</p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4 border border-green-200 dark:border-green-800">
                        <div className="flex items-start gap-3">
                          <Check className="w-5 h-5 text-green-600 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium text-green-900 dark:text-green-100">Auto-Verification</p>
                            <p className="text-xs text-green-700 dark:text-green-300 mt-1">Instant activation</p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-purple-50 dark:bg-purple-900/20 rounded-lg p-4 border border-purple-200 dark:border-purple-800">
                        <div className="flex items-start gap-3">
                          <Loader2 className="w-5 h-5 text-purple-600 mt-0.5 animate-spin" />
                          <div>
                            <p className="text-sm font-medium text-purple-900 dark:text-purple-100">Checking Status</p>
                            <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">Every 3 seconds</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Info Alert */}
                    <Alert className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
                      <AlertCircle className="h-4 w-4 text-blue-600" />
                      <AlertDescription className="text-blue-800 dark:text-blue-200">
                        <strong>Don't see the payment window?</strong> Check if it's minimized or hidden behind this window. You can also click "Check Status" below to verify manually.
                      </AlertDescription>
                    </Alert>

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-3">
                      <Button
                        onClick={handleVerifyPayment}
                        disabled={isLoading}
                        variant="default"
                        className="flex-1"
                      >
                        <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                        Check Payment Status
                      </Button>
                      <Button
                        onClick={handleProceedToPayment}
                        variant="outline"
                        className="flex-1"
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Reopen Checkout
                      </Button>
                    </div>

                    {/* Session Info */}
                    {checkoutSessionId && (
                      <div className="flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                        <span>Session ID:</span>
                        <code className="font-mono bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
                          {checkoutSessionId.slice(-12)}
                        </code>
                      </div>
                    )}

                    {/* Help Text */}
                    <div className="text-xs text-gray-500 dark:text-gray-400 text-center space-y-1">
                      <p>💳 <strong>Test Card:</strong> 4242 4242 4242 4242 • Any future expiry • Any CVV</p>
                      <p>🔒 Your payment information is secure and processed by Stripe</p>
                      <p>📧 Receipt will be sent to your email after successful payment</p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right Side - Order Summary (Hidden during payment) */}
            {step !== 'processing' && (
              <div className="lg:col-span-1">
                <Card className="sticky top-6">
                  <CardHeader>
                    <CardTitle>Order Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Plan Details */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-lg">{selectedPlan.display_name || selectedPlan.name}</h3>
                          {selectedPlan.badge && (
                            <Badge variant="secondary">{selectedPlan.badge}</Badge>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Billed {selectedPlan.billingPeriod}
                        </p>
                      </div>

                      <Separator />

                      {/* Features */}
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          Included Features:
                        </p>
                        {selectedPlan.features && selectedPlan.features.length > 0 ? (
                          selectedPlan.features.map((feature, index) => (
                            <div key={index} className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-600 dark:text-gray-400">{feature}</span>
                            </div>
                          ))
                        ) : (
                          <>
                            <div className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-600 dark:text-gray-400">Unlimited Offline Models</span>
                            </div>
                            <div className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-600 dark:text-gray-400">API Key Bring-Your-Own</span>
                            </div>
                            <div className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-600 dark:text-gray-400">Local Processing Support</span>
                            </div>
                            <div className="flex items-start gap-2 text-sm">
                              <Check className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-600 dark:text-gray-400">Cloud Sync (when online)</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <Separator />

                    {/* Price Breakdown */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">Plan Price</span>
                        <span className="font-medium">
                          {selectedPlan.currency === 'INR' ? '₹' : '$'}{(selectedPlan.price || 0).toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">Billing Cycle</span>
                        <span className="font-medium capitalize">
                          {selectedPlan.billingPeriod || 'N/A'}
                        </span>
                      </div>

                      <Separator />

                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-lg">Total</span>
                        <span className="font-bold text-2xl text-blue-600">
                          {selectedPlan.currency === 'INR' ? '₹' : '$'}{(selectedPlan.price || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Terms */}
                    <div className="pt-4 border-t">
                      <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
                        By proceeding, you agree to our{' '}
                        <a
                          href="https://nexusai.app/terms-and-conditions"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          Terms of Service
                        </a>
                        {' '}and{' '}
                        <a
                          href="https://nexusai.app/privacy-policy"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          Privacy Policy
                        </a>
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 text-center mt-2">
                        🔒 Secure payment powered by <strong>Stripe</strong>
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
