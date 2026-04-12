import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Check, Sparkles, Zap, Crown, X, Loader2, Wifi, AlertCircle, ArrowLeft, Ticket } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { Alert, AlertDescription } from '@/components/ui/alert';
import OfflineAlert from '@/components/OfflineAlert';
import OfflinePlaceholder from '@/components/offline/OfflinePlaceholder';
import PlansFilterNav from '@/components/pricing/PlansFilterNav';

// Pricing structure from server (multi-currency support)
interface PricingData {
  currency: string; // User's detected/selected currency (e.g., "AUD", "USD", "INR")
  monthly: { amount: number; source?: string; prev_amount?: number } | null;
  yearly: { amount: number; source?: string; prev_amount?: number } | null;
  region_code: string; // e.g., "AU", "US", "IN"
  all_available_currencies: string[]; // ["AUD", "USD", "INR", "GBP"]
}

interface MarketingLabels {
  badge_text: string | null;
  offer_tags: string[];
  is_on_sale: boolean;
  sale_end_date: string | null;
}

interface Plan {
  id: string;
  name: string;
  display_name: string;
  slug: string;
  description: string;
  pricing: PricingData; // NEW: Replaces price_monthly/price_yearly/currency
  prices?: any; // Raw prices object from server (for Stripe IDs)
  is_contact_sales: boolean;
  stripe_product_id: string;
  status: string;
  sort_order: number;
  entitlements: any;
  entitlements_count: number;
  features?: string[];
  category?: 'personal' | 'business';
  icon?: React.ReactNode;
  popular?: boolean;
  badge?: string;
  isCurrentPlan?: boolean;
  marketing_labels?: MarketingLabels; // NEW: Marketing and promotional data
}

export default function PlansPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingPlans, setIsFetchingPlans] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [showOnlineBanner, setShowOnlineBanner] = useState(false);
  const [showBackendError, setShowBackendError] = useState(false);
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [showComparison, setShowComparison] = useState(false);
  const [planType, setPlanType] = useState<'personal' | 'business' | 'all'>('all');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('INR'); // User's selected currency
  const [availableCurrencies, setAvailableCurrencies] = useState<string[]>([]); // Currencies from server
  const [detectedRegion, setDetectedRegion] = useState<string>(''); // Server detected region code
  const [entitlementDefinitions, setEntitlementDefinitions] = useState<any[]>([]);

  // Coupon State
  const [couponCode, setCouponCode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [showCouponInput, setShowCouponInput] = useState(false);

  const { isOnline, canReachBackend, checkConnectivity } = useNetworkStatus();

  // Show online banner temporarily when connection is restored
  useEffect(() => {
    if (isOnline && canReachBackend) {
      setShowOnlineBanner(true);
      const timer = setTimeout(() => {
        setShowOnlineBanner(false);
      }, 3000); // Auto-hide after 3 seconds

      return () => clearTimeout(timer);
    }
  }, [isOnline, canReachBackend]);

  // Show backend error alert with delay
  useEffect(() => {
    if (isOnline && !canReachBackend && !isFetchingPlans) {
      const timer = setTimeout(() => {
        setShowBackendError(true);
      }, 3000); // Show error after 3 seconds

      return () => clearTimeout(timer);
    } else {
      setShowBackendError(false);
    }
  }, [isOnline, canReachBackend, isFetchingPlans]);

  // Convert currency code to symbol (INR → ₹, AUD → A$, USD → $, etc.)
  const getCurrencySymbol = (currencyCode: string): string => {
    const currencySymbols: { [key: string]: string } = {
      'INR': '₹',
      'USD': '$',
      'EUR': '€',
      'GBP': '£',
      'AUD': 'A$',
      'CAD': 'C$',
      'JPY': '¥',
      'CHF': 'Fr',
      'SGD': 'S$',
      'HKD': 'HK$',
    };
    return currencySymbols[currencyCode] || currencyCode;
  };

  // Get features from plan - use directly from server (simple list for cards)
  const getPlanFeatures = (plan: Plan): string[] => {
    // Use features array directly from server
    if (plan.features && Array.isArray(plan.features)) {
      return plan.features;
    }
    return [];
  };

  // Get entitlement value for a specific plan and entitlement key
  const getPlanEntitlementValue = (plan: Plan, entitlementKey: string) => {
    if (!plan.entitlements) {
      console.warn(`⚠️ No entitlements found for plan: ${plan.slug}`);
      return '—';
    }

    // Search through all entitlement categories (capabilities, limits, resources, deployment, support)
    const categories = ['capabilities', 'limits', 'resources', 'deployment', 'support'];

    for (const category of categories) {
      const items = plan.entitlements[category];
      if (Array.isArray(items)) {
        // Find the item with matching key
        const item = items.find((i: any) => i.key === entitlementKey);
        if (item) {
          const value = item.value;

          // Handle different value types
          if (value === true) return '✓';
          if (value === false) return '✗';
          if (typeof value === 'number' || !isNaN(Number(value))) {
            return String(value);
          }
          if (typeof value === 'string') return value;
          if (Array.isArray(value)) {
            // For arrays, join with comma (e.g., "openai, anthropic, google")
            return value.length > 0 ? value.join(', ') : '—';
          }

          return '—';
        }
      }
    }

    return '—';
  };

  // Beautify entitlement key for display
  const beautifyEntitlementKey = (key: string): string => {
    // Convert "features.client_mode" to "Client Mode"
    // Convert "limits.file_size_mb" to "File Size (MB)"
    // Convert "support.level" to "Support Level"

    // Add null safety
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

  // Fetch plans on mount
  useEffect(() => {
    const fetchPlans = async () => {
      setIsFetchingPlans(true);

      try {
        if (!(window as any).electronAPI?.backend) {
          throw new Error('Backend API not available');
        }

        console.log('📋 Fetching plans from backend...');
        
        // Get session token for authentication
        let sessionToken = localStorage.getItem('sessionToken');

        // 🛡️ Fallback: If localStorage is empty, try direct Electron session fetch
        if (!sessionToken && (window as any).electronAPI?.session?.get) {
          console.log('🔄 sessionToken missing in localStorage, fetching from Electron...');
          const sessionResult = await (window as any).electronAPI.session.get();
          if (sessionResult.success && sessionResult.data?.authentication?.accessToken) {
            sessionToken = sessionResult.data.authentication.accessToken;
            localStorage.setItem('sessionToken', sessionToken);
            console.log('✅ sessionToken restored from Electron session');
          }
        }

        const result = await (window as any).electronAPI.backend.getPlans(sessionToken);

        console.log('🔍 Backend Response:', result);
        console.log('🔍 Result Data:', result?.data);
        console.log('🔍 Meta Info:', result?.meta);

        if (result.success && result.data) {
          console.log('✅ Plans received from backend');

          // 🌍 Smart Region & Currency Detection
          if (result.meta?.detected_region && result.meta?.detected_currency) {
            const serverRegion = result.meta.detected_region;
            const serverCurrency = result.meta.detected_currency;
            
            console.log('🌍 Detected from server:', {
              region: serverRegion,
              currency: serverCurrency
            });
            
            setDetectedRegion(serverRegion);
            setSelectedCurrency(serverCurrency);
            
            toast({
              title: '🌍 Region Detected',
              description: `Showing plans for ${serverCurrency}`,
              duration: 2000,
            });
          }

          // Extract available currencies from ANY plan that has them (not just first)
          if (result.data.length > 0) {
            // Find first plan that has all_available_currencies
            const planWithCurrencies = result.data.find((plan: any) => 
              plan.pricing?.all_available_currencies && 
              plan.pricing.all_available_currencies.length > 0
            );
            
            if (planWithCurrencies) {
              const currencies = planWithCurrencies.pricing.all_available_currencies;
              console.log('💱 Available currencies:', currencies);
              console.log('💱 Extracted from plan:', planWithCurrencies.name || planWithCurrencies.display_name);
              setAvailableCurrencies(currencies);
            } else {
              console.warn('⚠️ No plan found with all_available_currencies field');
            }
          }

          // Use server data directly - NEW multi-currency pricing structure
          const formattedPlans = result.data
            .filter((plan: any) => plan.status === 'active') // 🚀 ONLY SHOW ACTIVE PLANS (no disabled or archived)
            .map((plan: any) => {
              console.log(`📦 Plan "${plan.name}":`, {
                pricing: plan.pricing,
                currency: plan.pricing?.currency,
                monthly: plan.pricing?.monthly?.amount,
                yearly: plan.pricing?.yearly?.amount,
                display_name: plan.display_name,
                isCurrentPlan: plan.isCurrentPlan,
                slug: plan.slug,
                hasEntitlements: !!plan.entitlements,
                entitlementCategories: plan.entitlements ? Object.keys(plan.entitlements) : []
              });
              
              // Log current plan detection
              if (plan.isCurrentPlan) {
                console.log('✅ Current active plan detected:', plan.display_name || plan.name);
              }

              // Log entitlements structure
              if (plan.entitlements) {
                console.log(`  📋 Entitlements for "${plan.display_name || plan.name}":`, {
                  capabilities: plan.entitlements.capabilities?.length || 0,
                  limits: plan.entitlements.limits?.length || 0,
                  resources: plan.entitlements.resources?.length || 0,
                  deployment: plan.entitlements.deployment?.length || 0,
                  support: plan.entitlements.support?.length || 0
                });
              }
              
              return {
                id: plan.id || plan.stripe_product_id,
                name: plan.name,
                display_name: plan.display_name,
                slug: plan.slug,
                description: plan.description,
                pricing: plan.pricing, // NEW: Contains currency, monthly, yearly
                prices: plan.prices, // Keep raw prices for Stripe ID extraction
                is_contact_sales: plan.is_contact_sales,
                stripe_product_id: plan.stripe_product_id,
                status: plan.status,
                sort_order: plan.sort_order,
                entitlements: plan.entitlements,
                entitlements_count: plan.entitlements_count,
                features: plan.features || [],
                category: plan.category || 'personal',
                popular: plan.popular || false,
                isCurrentPlan: plan.isCurrentPlan || false,
                marketing_labels: plan.marketing_labels || {
                  badge_text: null,
                  offer_tags: [],
                  is_on_sale: false,
                  sale_end_date: null
                }
              };
            })
            .sort((a: Plan, b: Plan) => {
              // Sort by sort_order, then by monthly price
              const priceA = a.pricing?.monthly?.amount || 0;
              const priceB = b.pricing?.monthly?.amount || 0;
              return a.sort_order - b.sort_order || priceA - priceB;
            });

          setPlans(formattedPlans);

          toast({
            title: '✅ Plans Loaded',
            description: 'Subscription plans fetched from cloud backend.',
          });
        } else {
          // Backend failed - no fallback plans, offline placeholder will show
          console.log('⚠️ Backend failed to fetch plans');
          setPlans([]);

          if (!isOnline) {
            console.log('User is offline - will show offline placeholder');
          } else {
            toast({
              title: '⚠️ Could not load plans',
              description: 'Failed to connect to backend. Please check your connection and try again.',
              variant: 'destructive',
            });
          }
        }
      } catch (error: any) {
        console.error('Failed to fetch plans:', error);

        // No fallback - show offline placeholder or error
        setPlans([]);

        if (!isOnline) {
          console.log('User is offline - will show offline placeholder');
        } else {
          toast({
            title: 'Error Loading Plans',
            description: error.message || 'Failed to load subscription plans. Please try again.',
            variant: 'destructive',
          });
        }
      } finally {
        setIsFetchingPlans(false);
      }
    };

    fetchPlans();
  }, [isOnline, toast]);

  // Fetch entitlements definitions for comparison table
  useEffect(() => {
    const fetchEntitlements = async () => {
      try {
        if (!(window as any).electronAPI?.backend) {
          console.log('ℹ️ Backend API not available for entitlements');
          return;
        }

        console.log('📊 Fetching entitlements definitions...');
        const result = await (window as any).electronAPI.backend.getEntitlementDefinitions?.();

        if (result?.success && result.data) {
          console.log('✅ Entitlements definitions fetched:', result.data);
          // Extract definitions array from nested data structure
          const definitions = result.data.definitions || result.data || [];
          console.log('📋 Extracted definitions array:', definitions);
          console.log('📊 Total definitions count:', definitions.length);

          // Log first few definitions for debugging
          if (definitions.length > 0) {
            console.log('🔍 First definition structure:', definitions[0]);
            console.log('🔍 Sample keys:', definitions.slice(0, 5).map(d => d.key));
          }

          setEntitlementDefinitions(definitions);
        } else {
          console.log('⚠️ Failed to fetch entitlements, using empty list');
          setEntitlementDefinitions([]);
        }
      } catch (error) {
        console.error('Error fetching entitlements:', error);
        setEntitlementDefinitions([]);
      }
    };

    if (isOnline && canReachBackend) {
      fetchEntitlements();
    }
  }, [isOnline, canReachBackend]);

  const handleSelectPlan = async (planId: string) => {
    // Find selected plan
    const selectedPlan = plans.find(p => p.id === planId);
    if (!selectedPlan) {
      toast({
        title: 'Error',
        description: 'Plan not found',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);

    try {
      // Check if user is online and can reach backend
      if (!isOnline) {
        toast({
          title: '📵 Offline Mode',
          description: 'Plan selection requires an internet connection. Please connect and try again.',
          variant: 'destructive',
        });
        setIsLoading(false);
        return;
      }

      if (!canReachBackend) {
        toast({
          title: '⚠️ Backend Unreachable',
          description: 'Cannot connect to cloud backend. Please check your connection.',
          variant: 'destructive',
        });
        setIsLoading(false);
        return;
      }

      const sessionResult = await (window as any).electronAPI.session.get();
      if (!sessionResult.success || !sessionResult.data?.user?.id) {
        toast({
          title: 'Error',
          description: 'No active session found. Please login again.',
          variant: 'destructive',
        });
        navigate('/auth/login');
        setIsLoading(false);
        return;
      }

      const userId = sessionResult.data.user.id;
      let sessionToken = localStorage.getItem('sessionToken');

      // 🛡️ Ensure sessionToken is available for backend calls
      if (!sessionToken && sessionResult.data.authentication?.accessToken) {
        sessionToken = sessionResult.data.authentication.accessToken;
        localStorage.setItem('sessionToken', sessionToken);
      }

      // Check if it's a free plan - NEW: Use pricing structure
      const monthlyPrice = selectedPlan.pricing?.monthly?.amount || 0;
      const yearlyPrice = selectedPlan.pricing?.yearly?.amount || 0;
      const isFreePlan = (monthlyPrice === 0 && yearlyPrice === 0) || selectedPlan.slug?.toLowerCase().includes('free');

      if (isFreePlan) {
        console.log('🆓 Free plan selected, finalizing locally...');

        try {
          // 1. Fetch latest subscription status from server
          toast({
            title: 'Finalizing Setup',
            description: 'Activating your free plan...',
          });

          const statusResult = await (window as any).electronAPI.backend.getSubscriptionStatus(sessionToken);

          if (statusResult.success) {
            console.log('✅ Subscription status fetched for free plan:', statusResult.data);

            // 2. Save to local cache
            await (window as any).electronAPI.database.subscription.saveCache({
              user_id: userId,
              local_user_id: 'desktop-user',
              name: sessionResult.data.user.name || 'User',
              email: sessionResult.data.user.email || '',
              subscription_data: statusResult.data
            });

            // 3. Migrate to permanent tables
            await (window as any).electronAPI.user.migrateToPermanent(userId);
            const migrateSubResult = await (window as any).electronAPI.database.subscription.migrate(userId);

            if (migrateSubResult.success) {
              toast({
                title: '🎉 Welcome!',
                description: 'Your free plan is now active.',
              });
              navigate('/onboarding');
              return;
            }
          }

          console.warn('⚠️ Could not fetch remote status, falling back to basic registration');
        } catch (subError) {
          console.error('Error auto-finalizing free plan:', subError);
        }
      }

      // Check if user already exists in permanent tables
      console.log('🔍 Checking if user already exists...');
      const checkResult = await (window as any).electronAPI.user.checkExists(userId);

      if (checkResult.success && checkResult.exists) {
        console.log('✅ User already exists, proceeding to payment...');

        // Get session token and navigate to payment
        const { icon, ...planDetails } = selectedPlan;

        // Extract Stripe price ID for selected billing period and USER'S SELECTED CURRENCY
        const currency = selectedCurrency; // Use user's selected currency, not plan default
        const stripePriceId = planDetails.prices?.[billingPeriod]?.[currency]?.stripe_price_id || null;
        
        console.log('💰 Extracting price for selected currency:', {
          selectedCurrency: currency,
          billingPeriod: billingPeriod,
          availablePrices: Object.keys(planDetails.prices?.[billingPeriod] || {}),
          stripePriceId: stripePriceId
        });
        
        // Get price for selected currency
        let price = 0;
        if (planDetails.prices?.[billingPeriod]?.[currency]) {
          price = planDetails.prices[billingPeriod][currency].amount || 0;
          console.log(`✅ Found ${currency} price:`, price);
        } else {
          // Fallback to plan's default currency price
          price = billingPeriod === 'monthly' ? planDetails.pricing?.monthly?.amount : planDetails.pricing?.yearly?.amount;
          console.warn(`⚠️ ${currency} not available, using default price:`, price);
        }

        // Normalize plan for PaymentPage - NEW multi-currency structure
        const planForPayment = {
          ...planDetails,
          price: price,
          currency: currency,
          stripe_price_id: stripePriceId, // Stripe price ID for this currency + billing period
          billingPeriod: billingPeriod
        };

        console.log('📦 Payment data prepared:', {
          planName: planDetails.name,
          currency: currency,
          price: planForPayment.price,
          billingPeriod: billingPeriod,
          stripePriceId: stripePriceId
        });

        toast({
          title: 'Plan Selected',
          description: 'Proceeding to payment...',
        });

        navigate('/auth/payment', {
          state: {
            plan: planForPayment,
            sessionToken: sessionToken,
          },
        });
        return;
      }

      // User doesn't exist, migrate from cache
      console.log('🔄 Migrating user to permanent tables...');
      const migrateResult = await (window as any).electronAPI.user.migrateToPermanent(userId);

      if (migrateResult.success) {
        console.log('✅ User migrated successfully');

        // Get session token and navigate to payment
        const sessionToken = localStorage.getItem('sessionToken');
        const { icon, ...planDetails } = selectedPlan;

        // Extract Stripe price ID for selected billing period and USER'S SELECTED CURRENCY
        const currency = selectedCurrency; // Use user's selected currency, not plan default
        const stripePriceId = planDetails.prices?.[billingPeriod]?.[currency]?.stripe_price_id || null;
        
        console.log('💰 Extracting price after migration:', {
          selectedCurrency: currency,
          billingPeriod: billingPeriod,
          availablePrices: Object.keys(planDetails.prices?.[billingPeriod] || {}),
          stripePriceId: stripePriceId
        });
        
        // Get price for selected currency
        let price = 0;
        if (planDetails.prices?.[billingPeriod]?.[currency]) {
          price = planDetails.prices[billingPeriod][currency].amount || 0;
          console.log(`✅ Found ${currency} price:`, price);
        } else {
          // Fallback to plan's default currency price
          price = billingPeriod === 'monthly' ? planDetails.pricing?.monthly?.amount : planDetails.pricing?.yearly?.amount;
          console.warn(`⚠️ ${currency} not available, using default price:`, price);
        }

        // Normalize plan for PaymentPage - NEW multi-currency structure
        const planForPayment = {
          ...planDetails,
          price: price,
          currency: currency,
          stripe_price_id: stripePriceId, // Stripe price ID for this currency + billing period
          billingPeriod: billingPeriod
        };

        console.log('📦 Payment data prepared (after migration):', {
          planName: planDetails.name,
          currency: currency,
          price: planForPayment.price,
          billingPeriod: billingPeriod,
          stripePriceId: stripePriceId
        });

        toast({
          title: '🎉 Welcome!',
          description: 'Let\'s proceed with your plan.',
        });

        navigate('/auth/payment', {
          state: {
            plan: planForPayment,
            sessionToken: sessionToken,
          },
        });
      } else {
        console.error('Migration failed:', migrateResult.error)
        toast({
          title: 'Setup Error',
          description: migrateResult.error || 'Failed to set up account. Please try again.',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      console.error('Plan selection error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to select plan.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkip = async () => {
    try {
      const sessionResult = await (window as any).electronAPI.session.get();
      if (!sessionResult.success || !sessionResult.data?.user?.id) {
        toast({
          title: 'Error',
          description: 'No active session found. Please login again.',
          variant: 'destructive',
        });
        navigate('/auth/login');
        return;
      }

      const userId = sessionResult.data.user.id;

      // Check if user already exists in permanent tables
      console.log('🔍 Checking if user already exists...');
      const checkResult = await (window as any).electronAPI.user.checkExists(userId);

      if (checkResult.success && checkResult.exists) {
        console.log('✅ User already exists in permanent tables, navigating...');
        toast({
          title: 'Skipped Plan Selection',
          description: 'You can choose a plan later from settings.',
        });
        navigate('/onboarding');
        return;
      }

      // User doesn't exist, migrate from cache
      console.log('🔄 Migrating user to permanent tables (skipped plan)...');
      const migrateResult = await (window as any).electronAPI.user.migrateToPermanent(userId);

      if (migrateResult.success) {
        console.log('✅ User migrated successfully');
        toast({
          title: 'Skipped Plan Selection',
          description: 'You can choose a plan later from settings.',
        });
        navigate('/onboarding');
      } else {
        console.error('Migration failed:', migrateResult.error);
        toast({
          title: 'Setup Error',
          description: migrateResult.error || 'Failed to complete setup. Please try again.',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      console.error('Migration error:', error);
      toast({
        title: 'Error',
        description: 'Failed to complete account setup.',
        variant: 'destructive',
      });
    }
  };

  const handleRedeemCoupon = async () => {
    if (!couponCode.trim()) {
      toast({
        title: 'Error',
        description: 'Please enter a coupon code.',
        variant: 'destructive',
      });
      return;
    }

    setIsRedeeming(true);

    try {
      // Check for backend availability for coupons
      // Note: We'll implement the actual IPC handler later.
      // For now, this assumes the backend method will be exposed as 'redeemCoupon'

      const sessionResult = await (window as any).electronAPI.session.get();
      if (!sessionResult.success) {
        toast({ title: 'Error', description: 'Please login to redeem.', variant: 'destructive' });
        setIsRedeeming(false);
        return;
      }

      // We will implement this IPC handler in the next step
      if (!(window as any).electronAPI?.backend?.redeemCoupon) {
        console.warn('Coupon redemption endpoint not found - simulating for UI dev');
        // For UI development only - remove before production if backend is ready
        /*
        setTimeout(() => {
           setIsRedeeming(false);
           toast({ title: 'Dev Mode', description: 'Simulated success for UI testing' });
           // simulate success navigation...
        }, 2000);
        return;
        */
        toast({
          title: 'Feature Unavailable',
          description: 'Coupon redemption is coming soon.',
          variant: 'default',
        });
        setIsRedeeming(false);
        return;
      }

      console.log('🎟️ Redeeming coupon:', couponCode);
      const result = await (window as any).electronAPI.backend.redeemCoupon(
        sessionResult.data.user.id,
        couponCode,
        sessionResult.data.accessToken || localStorage.getItem('sessionToken') // Pass token
      );

      if (result.success) {
        console.log('✅ Coupon redeemed successfully:', result.data);
        toast({
          title: 'Coupon Redeemed!',
          description: 'Your plan has been activated successfully.',
        });

        // Navigate to success page with subscription details
        // Construct the subscription data object expected by PlanConfirmation
        const subscriptionData = {
          active: true,
          status: 'active',
          plan: result.data.plan, // Ensure backend returns plan details
          validUntil: result.data.expires_at,
          stripe_customer_id: 'coupon',
          stripe_subscription_id: result.data.coupon_code || 'coupon',
          user: sessionResult.data.user,
          source: 'coupon' // Custom flag
        };

        navigate('/auth/plan-confirmation', {
          state: { subscription: subscriptionData }
        });

      } else {
        console.error('❌ Coupon redemption failed:', result.error);
        
        // Extract error message properly - handle both string and object errors
        let errorMessage = 'The coupon code is invalid or expired.';
        if (result.error) {
          if (typeof result.error === 'string') {
            errorMessage = result.error;
          } else if (result.error.message) {
            errorMessage = result.error.message;
          } else if (result.error.details) {
            errorMessage = result.error.details;
          }
        }
        
        toast({
          title: 'Invalid Coupon',
          description: errorMessage,
          variant: 'destructive',
        });
      }

    } catch (error: any) {
      console.error('Coupon redemption error:', error);
      toast({
        title: 'Redemption Failed',
        description: error.message || 'An error occurred while redeeming the coupon.',
        variant: 'destructive',
      });
    } finally {
      setIsRedeeming(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">

      {/* Fixed Online Banner */}
      {showOnlineBanner && (
        <div className="fixed top-32 lg:top-36 left-1/2 -translate-x-1/2 z-40 w-full max-w-2xl px-3 lg:px-4 animate-in slide-in-from-top duration-300">
          <Alert className="border-green-500 bg-green-50 dark:bg-green-900/20 shadow-lg text-sm">
            <Wifi className="h-4 w-4 text-green-600" />
            <AlertDescription className="text-green-800 dark:text-green-200">
              <strong>Connected:</strong> You're online and connected to cloud backend.
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* Main Content Area - Scrollable */}
      <div className="flex-1 overflow-y-auto">
        <div className="w-full py-6 lg:py-8 px-4 lg:px-8">

          {/* Back Button */}
          <div className="flex justify-end mb-6">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm font-medium">Back</span>
            </button>
          </div>

          {/* Offline Warning Banner */}
          {/* <OfflineAlert
            showOn="auth"
            banner
            variant="destructive"
            message="You're offline. Plan selection and payments require an internet connection. Please connect to continue."
            className="mb-4"
          /> */}

          {isOnline && !canReachBackend && showBackendError && (
            <Alert variant="destructive" className="mb-4 text-sm">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>Backend Unreachable:</strong> Cannot connect to cloud backend. Some features may be unavailable.
                <Button
                  variant="link"
                  size="sm"
                  className="ml-2 p-0 h-auto text-xs"
                  onClick={() => checkConnectivity()}
                >
                  Retry Connection
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Header */}
          <div className="text-center">
            <h1 className="text-3xl lg:text-4xl font-bold text-gray-900 dark:text-white">
              Upgrade your plan
            </h1>
            {/* <p className="text-base lg:text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
              Select the perfect plan for your needs.
            </p> */}
          </div>

          {/* Plans Filter Navigation */}
          <PlansFilterNav
            billingPeriod={billingPeriod}
            onBillingPeriodChange={setBillingPeriod}
            planType={planType}
            onPlanTypeChange={setPlanType}
            selectedCurrency={selectedCurrency}
            onCurrencyChange={setSelectedCurrency}
            availableCurrencies={availableCurrencies}
            detectedRegion={detectedRegion}
            onShowComparison={() => setShowComparison(true)}
          />

          {/* Loading State */}
          {isFetchingPlans && (
            <div className="flex justify-center items-center py-12 lg:py-16">
              <Loader2 className="w-6 h-6 lg:w-8 lg:h-8 animate-spin text-blue-600" />
              <span className="ml-2 lg:ml-3 text-sm lg:text-base text-gray-600 dark:text-gray-400">Loading plans...</span>
            </div>
          )}

          {/* Plans Grid or Offline Placeholder */}
          {!isFetchingPlans && !isOnline && (
            <div className='flex justify-center'>
              <OfflinePlaceholder
                title="You're Offline"
                description="Plans and payments require an internet connection."
                onRetry={() => checkConnectivity()}
                showRetryButton={true}
              />
            </div>
          )}

          {!isFetchingPlans && isOnline && (
            <>
              {/* Plans Grid - Responsive layout for any number of cards */}
              {(() => {
                const filteredPlans = plans.filter((plan) => planType === 'all' || !plan.category || plan.category === planType);
                const planCount = filteredPlans.length;
                
                // Dynamic grid classes based on plan count
                let gridClasses = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 lg:gap-8 mb-8 w-full';
                let isSmallText = false;
                
                if (planCount === 1) {
                  gridClasses = 'grid grid-cols-1 gap-6 lg:gap-8 mb-8 max-w-md';
                } else if (planCount === 2) {
                  gridClasses = 'grid grid-cols-2 gap-6 lg:gap-8 mb-8 max-w-4xl';
                } else if (planCount === 3) {
                  gridClasses = 'grid grid-cols-3 gap-4 lg:gap-5 mb-8 max-w-6xl';
                  isSmallText = true;
                }
                
                return (
                  <div className="flex flex-col items-center justify-center w-full">
                    <div className={gridClasses}>
                {filteredPlans.length > 0 ? (
                  filteredPlans
                    .map((plan) => {
                      // Use dynamic pricing based on billing period toggle AND selected currency
                      // Try to get price for selected currency, fallback to plan's default currency
                      let priceData = billingPeriod === 'yearly' ? plan.pricing?.yearly : plan.pricing?.monthly;
                      let price = priceData?.amount || 0;
                      let prevPrice = priceData?.prev_amount || null; // Get original price for strikethrough
                      let currency = selectedCurrency;
                      
                      // If user selected different currency, try to get price from prices object
                      if (selectedCurrency !== plan.pricing?.currency && plan.prices) {
                        const currencyPrices = plan.prices[billingPeriod]?.[selectedCurrency];
                        if (currencyPrices) {
                          price = currencyPrices.amount || 0;
                          prevPrice = currencyPrices.prev_amount || null;
                          console.log(`💱 Using ${selectedCurrency} price for ${plan.name}:`, price);
                        } else {
                          // Fallback to plan's default currency if selected currency not available
                          currency = plan.pricing?.currency || 'USD';
                          console.warn(`⚠️ ${selectedCurrency} not available for ${plan.name}, using ${currency}`);
                        }
                      }
                      
                      const features = getPlanFeatures(plan);
                      const isOnSale = plan.marketing_labels?.is_on_sale && prevPrice && prevPrice > price;
                      
                      // Auto-adjust font size based on price length (overflow prevention)
                      const isPriceLarge = price >= 1000; // 4+ digits (e.g., INR 1084.46)
                      const priceSize = isPriceLarge 
                        ? (isSmallText ? 'text-3xl' : 'text-4xl') 
                        : (isSmallText ? 'text-5xl' : 'text-6xl');
                      const currencySymbolSize = isPriceLarge ? 'text-xs' : 'text-sm';
                      const currencySymbolMargin = isPriceLarge ? 'mt-1' : 'mt-2';
                      const periodTextSize = isPriceLarge ? 'text-xs' : 'text-sm';
                      const gstTextSize = isPriceLarge ? 'text-[10px]' : 'text-sm';
                      
                      return (
                        <Card
                          key={plan.id}
                          className={`relative overflow-hidden transition-all duration-300 bg-white dark:bg-gray-900 ${
                            plan.isCurrentPlan
                              ? 'border-2 border-green-500 shadow-lg scale-105'
                              : isOnSale
                              ? 'border-2 border-orange-500 shadow-lg scale-105'
                              : plan.popular
                              ? 'border-2 border-blue-500 shadow-lg scale-105'
                              : 'border-gray-200 dark:border-gray-800 hover:shadow-lg'
                            }`}
                        >
                          {/* Sale Ribbon with Marketing Badge Text - Highest Priority */}
                          {isOnSale && plan.marketing_labels?.badge_text && (
                            <div className="absolute top-0 right-0 z-10">
                              <div className="bg-gradient-to-r from-orange-500 to-red-500 text-white px-3 py-1 text-xs font-bold shadow-lg transform rotate-0 rounded-bl-lg">
                                {plan.marketing_labels.badge_text}
                              </div>
                            </div>
                          )}

                          {/* Current Plan Badge */}
                          {plan.isCurrentPlan && (
                            <div className="absolute top-4 right-4 z-10">
                              <Badge className="bg-gradient-to-r from-green-600 to-emerald-600 text-white shadow-md">
                                <Check className="w-3 h-3 mr-1" />
                                Current
                              </Badge>
                            </div>
                          )}
                          
                          {/* Popular Badge - Fallback */}
                          {!plan.isCurrentPlan && !plan.marketing_labels?.badge_text && plan.popular && (
                            <div className="absolute top-4 left-4 z-10">
                              <Badge className="bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-md">
                                Popular
                              </Badge>
                            </div>
                          )}

                          <div className="p-8 space-y-6 flex flex-col h-full">
                            {/* Offer Tags */}
                            {plan.marketing_labels?.offer_tags && plan.marketing_labels.offer_tags.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-2">
                                {plan.marketing_labels.offer_tags.map((tag, idx) => (
                                  <Badge 
                                    key={idx} 
                                    variant="outline" 
                                    className="text-xs bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300"
                                  >
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            )}

                            {/* Icon & Name */}
                            <div className="space-y-3">
                              <h3 className={`${isSmallText ? 'text-xl' : 'text-3xl'} font-bold text-gray-900 dark:text-white`}>
                                {plan.display_name || plan.name}
                              </h3>

                              {/* Pricing - NEW: Show sale pricing with strikethrough */}
                              <div className="flex items-center gap-2 space-y-3 border-b border-gray-300 dark:border-gray-700 pb-6">
                                <div className="flex flex-col gap-1">
                                  {/* Original Price (Strikethrough) */}
                                  {isOnSale && prevPrice && (
                                    <div className="flex items-center gap-1">
                                      <span className={`${gstTextSize} text-gray-400 dark:text-gray-500 line-through`}>
                                        {getCurrencySymbol(currency)}{prevPrice}
                                      </span>
                                      <span className={`${gstTextSize} text-red-600 dark:text-red-400 font-semibold`}>
                                        Save {getCurrencySymbol(currency)}{(prevPrice - price).toFixed(2)}
                                      </span>
                                    </div>
                                  )}
                                  
                                  {/* Current Price */}
                                  <div className="flex items-start gap-1">
                                    <span className={`${currencySymbolSize} font-semibold text-gray-500 dark:text-gray-400 ${currencySymbolMargin}`}>
                                      {getCurrencySymbol(currency)}
                                    </span>
                                    <span className={`${priceSize} font-bold ${
                                      isOnSale ? 'text-orange-600 dark:text-orange-400' : 'text-gray-900 dark:text-white'
                                    }`}>
                                      {price}
                                    </span>
                                  </div>
                                </div>
                                <div className='flex flex-col'>
                                  <span className={`${periodTextSize} text-gray-600 dark:text-gray-400`}>{currency} /</span>
                                  <div className='flex items-center'>
                                    <span className={`${periodTextSize} text-gray-600 dark:text-gray-400`}>
                                      {billingPeriod === 'monthly' ? 'month' : 'year'}
                                    </span>
                                    {price > 0 && (<span className={`${gstTextSize} text-gray-600 dark:text-gray-400`}>
                                      &nbsp;(incl. of GST)
                                    </span>)}
                                  </div>
                                </div>
                              </div>
                              <p className="text-gray-700 dark:text-gray-200 text-sm leading-relaxed line-clamp-3">
                                {plan.description}
                              </p>
                            </div>

                            {/* Features */}
                            <ul className={`${isSmallText ? 'space-y-2' : 'space-y-4'} flex-1 py-6 max-h-48 overflow-y-auto pr-2`}>
                              {features.map((feature, index) => (
                                <li key={index} className="flex items-start gap-3">
                                  <Sparkles className="w-5 h-5 text-gray-500 dark:text-gray-400 flex-shrink-0 mt-0.5" />
                                  <span className="text-gray-700 dark:text-gray-300 text-sm leading-relaxed line-clamp-2">
                                    {feature}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            {/* CTA Button - Handle Current Plan */}
                            {plan.is_contact_sales ? (
                              <Button
                                onClick={() => window.open('mailto:sales@nexus.ai', '_blank')}
                                className={`w-full ${isSmallText ? 'h-10' : 'h-11'} rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-100 font-semibold`}
                                variant="default"
                              >
                                Contact Sales
                              </Button>
                            ) : plan.isCurrentPlan ? (
                              // Current Plan - Disabled State
                              <Button
                                disabled
                                className={`w-full ${isSmallText ? 'h-10' : 'h-11'} rounded-full bg-green-600 dark:bg-green-500 text-white cursor-not-allowed opacity-90 font-semibold`}
                                variant="default"
                              >
                                <Check className="mr-2 h-5 w-5" />
                                Current Plan
                              </Button>
                            ) : (
                              <Button
                                onClick={() => handleSelectPlan(plan.id)}
                                disabled={isLoading}
                                className={`w-full ${isSmallText ? 'h-10' : 'h-11'} rounded-full bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-200 font-semibold transition-all duration-200 hover:scale-105`}
                                variant="default"
                              >
                                {isLoading && selectedPlanId === plan.id ? (
                                  <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Processing...
                                  </>
                                ) : price > 0 ? (
                                  `Upgrade to ${plan.display_name || plan.name}`
                                ) : (
                                  `Continue with ${plan.display_name || plan.name}`
                                )}
                              </Button>
                            )}
                          </div>
                        </Card>
                      );
                    })
                ) : (
                  <div className="col-span-1 sm:col-span-2 lg:col-span-3 xl:col-span-4 text-center py-20 w-full">
                    <AlertCircle className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                    <p className="text-gray-600 dark:text-gray-400">
                      {planType === 'business' 
                        ? 'No business plans available.' 
                        : planType === 'personal'
                        ? 'No personal plans available.'
                        : 'No plans available. Please check your connection and try again.'}
                    </p>
                  </div>
                )}
              </div>
              </div>
            ) 
            })()}

            {/* Coupon Redemption Section */}
              <div className="max-w-md mx-auto mb-12 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-200">
                <div className="text-center">
                  {!showCouponInput ? (
                    <Button
                      variant="link"
                      onClick={() => setShowCouponInput(true)}
                      className="text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-lg"
                    >
                      <Ticket className="w-4 h-4 mr-2" />
                      Have a coupon code?
                    </Button>
                  ) : (
                    <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 animate-in fade-in zoom-in-95 duration-200">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center justify-center gap-2">
                        <Ticket className="w-5 h-5 text-blue-500" />
                        Redeem Coupon
                      </h3>
                      <div className="flex flex-col gap-3">
                        <Input
                          placeholder="ENTER CODE (e.g. SPECIAL-PRO-2026)"
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                          className="text-center uppercase tracking-wider font-mono text-lg h-12"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && couponCode.trim()) {
                              handleRedeemCoupon();
                            }
                          }}
                        />
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => setShowCouponInput(false)}
                            disabled={isRedeeming}
                          >
                            Cancel
                          </Button>
                          <Button
                            onClick={handleRedeemCoupon}
                            disabled={isRedeeming || !couponCode.trim()}
                            className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-md hover:shadow-lg transition-all"
                          >
                            {isRedeeming ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Verifying...
                              </>
                            ) : (
                              'Redeem'
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Compare Plans Button */}
              {plans.length > 1 && (
                <div className="flex justify-center mb-8">
                  <Button
                    onClick={() => setShowComparison(true)}
                    variant="outline"
                    className="px-6 py-2 border-2 border-blue-600 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 font-semibold rounded-full transition-all duration-200"
                  >
                    <Check className="w-4 h-4 mr-2" />
                    Compare Plans Features
                  </Button>
                </div>
              )}

            </>
          )}

          {/* Features Comparison Table - Simple 4 Column Design */}
          {showComparison && (
            <div className="mt-8 animate-in slide-in-from-top duration-500 ease-out">
              <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                {/* Header */}
                <div className="flex justify-between items-center p-6 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-gray-800 dark:to-gray-700 border-b border-gray-200 dark:border-gray-600">
                  <h3 className="text-2xl font-bold text-gray-900 dark:text-white">
                    Features Comparison
                  </h3>
                  <Button
                    onClick={() => setShowComparison(false)}
                    variant="ghost"
                    size="sm"
                    className="p-2 hover:bg-white/50 dark:hover:bg-gray-600/50 rounded-full transition-all duration-200"
                    aria-label="Close comparison"
                  >
                    {/* <ArrowLeft className="w-5 h-5 text-gray-700 dark:text-gray-300" /> */}
                    <X className="h-5 w-5 text-gray-700 dark:text-gray-300" />
                  </Button>
                </div>

                {/* Table Container */}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    {/* Table Header */}
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-800">
                        <th className="text-left py-4 px-6 font-bold text-gray-900 dark:text-white text-lg border-r border-gray-200 dark:border-gray-600">
                          Feature
                        </th>
                        <th className="text-center py-4 px-6 font-bold text-gray-900 dark:text-white text-lg border-r border-gray-200 dark:border-gray-600">
                          Free
                        </th>
                        <th className="text-center py-4 px-6 font-bold text-gray-900 dark:text-white text-lg border-r border-gray-200 dark:border-gray-600">
                          Pro
                        </th>
                        <th className="text-center py-4 px-6 font-bold text-gray-900 dark:text-white text-lg">
                          Business
                        </th>
                      </tr>
                    </thead>

                    {/* Table Body */}
                    <tbody>
                      {(entitlementDefinitions || []).map((definition, index) => {
                        // Use id if key is missing (API returns id)
                        const entitlementKey = definition.key || definition.id;

                        if (!definition || !entitlementKey) {
                          console.warn('Invalid definition - missing key/id:', definition);
                          return null;
                        }

                        const isEven = index % 2 === 0;

                        // Get values for each plan type - Improved matching logic
                        const freePlan = plans.find(p => {
                          const slug = (p.slug || '').toLowerCase();
                          const name = (p.name || '').toLowerCase();
                          const displayName = (p.display_name || '').toLowerCase();
                          return slug.includes('free') || name.includes('free') || displayName.includes('free') || slug === 'free';
                        });
                        
                        const proPlan = plans.find(p => {
                          const slug = (p.slug || '').toLowerCase();
                          const name = (p.name || '').toLowerCase();
                          const displayName = (p.display_name || '').toLowerCase();
                          return slug.includes('pro') || name.includes('pro') || displayName.includes('pro') || slug === 'pro';
                        });
                        
                        const businessPlan = plans.find(p => {
                          const slug = (p.slug || '').toLowerCase();
                          const name = (p.name || '').toLowerCase();
                          const displayName = (p.display_name || '').toLowerCase();
                          return slug.includes('business') || name.includes('business') || displayName.includes('business') || slug === 'business';
                        });

                        // Debug logging for plan matching
                        if (index === 0) {
                          console.log('🔍 Plan Matching Debug:');
                          console.log('  Free Plan Found:', freePlan ? `${freePlan.slug} / ${freePlan.display_name}` : 'Not found');
                          console.log('  Pro Plan Found:', proPlan ? `${proPlan.slug} / ${proPlan.display_name}` : 'Not found');
                          console.log('  Business Plan Found:', businessPlan ? `${businessPlan.slug} / ${businessPlan.display_name}` : 'Not found');
                        }

                        const freeValue = freePlan ? getPlanEntitlementValue(freePlan, entitlementKey) : '—';
                        const proValue = proPlan ? getPlanEntitlementValue(proPlan, entitlementKey) : '—';
                        const businessValue = businessPlan ? getPlanEntitlementValue(businessPlan, entitlementKey) : '—';

                        return (
                          <tr
                            key={definition.id || entitlementKey || `def-${index}`}
                            className={`
                              ${isEven
                                ? 'bg-white dark:bg-gray-900'
                                : 'bg-gray-50 dark:bg-gray-800/50'
                              } 
                              hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-colors duration-200 border-b border-gray-100 dark:border-gray-700
                            `}
                          >
                            <td className="py-4 px-6 text-gray-900 dark:text-gray-100 font-medium border-r border-gray-200 dark:border-gray-600">
                              <div className="flex flex-col">
                                <span className="font-semibold">
                                  {definition.description || beautifyEntitlementKey(entitlementKey)}
                                </span>
                                <span className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-mono">
                                  {entitlementKey}
                                </span>
                              </div>
                            </td>

                            {/* Free Plan Column */}
                            <td className="py-4 px-6 text-center border-r border-gray-200 dark:border-gray-600">
                              {freeValue === '✓' && (
                                <div className="w-6 h-6 bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700 rounded-full flex items-center justify-center mx-auto">
                                  <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
                                </div>
                              )}
                              {freeValue === '✗' && (
                                <div className="w-6 h-6 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center mx-auto">
                                  <span className="text-gray-400 text-sm font-bold">×</span>
                                </div>
                              )}
                              {freeValue !== '✓' && freeValue !== '✗' && (
                                <span className="text-gray-900 dark:text-gray-100 font-semibold">
                                  {freeValue}
                                </span>
                              )}
                            </td>

                            {/* Pro Plan Column */}
                            <td className="py-4 px-6 text-center border-r border-gray-200 dark:border-gray-600">
                              {proValue === '✓' && (
                                <div className="w-6 h-6 bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700 rounded-full flex items-center justify-center mx-auto">
                                  <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
                                </div>
                              )}
                              {proValue === '✗' && (
                                <div className="w-6 h-6 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center mx-auto">
                                  <span className="text-gray-400 text-sm font-bold">×</span>
                                </div>
                              )}
                              {proValue !== '✓' && proValue !== '✗' && (
                                <span className="text-gray-900 dark:text-gray-100 font-semibold">
                                  {proValue}
                                </span>
                              )}
                            </td>

                            {/* Business Plan Column */}
                            <td className="py-4 px-6 text-center">
                              {businessValue === '✓' && (
                                <div className="w-6 h-6 bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700 rounded-full flex items-center justify-center mx-auto">
                                  <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
                                </div>
                              )}
                              {businessValue === '✗' && (
                                <div className="w-6 h-6 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center mx-auto">
                                  <span className="text-gray-400 text-sm font-bold">×</span>
                                </div>
                              )}
                              {businessValue !== '✓' && businessValue !== '✗' && (
                                <span className="text-gray-900 dark:text-gray-100 font-semibold">
                                  {businessValue}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Legend */}
                <div className="p-6 bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-600">
                  <div className="flex flex-wrap gap-6 justify-center text-sm text-gray-600 dark:text-gray-400">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 bg-green-100 dark:bg-green-900/30 border border-green-300 dark:border-green-700 rounded-full flex items-center justify-center">
                        <Check className="w-3 h-3 text-green-600 dark:text-green-400" />
                      </div>
                      <span>Included</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-full flex items-center justify-center">
                        <span className="text-gray-400 text-xs font-bold">×</span>
                      </div>
                      <span>Not included</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Skip Option - Only show when online */}
          {/* {!isFetchingPlans && isOnline && (
            <div className="text-center mt-8 pb-4">
              <Button
                onClick={handleSkip}
                variant="ghost"
                className="text-xs lg:text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              >
                Continue without plan, I'll choose later
              </Button>
            </div>
          )} */}

          {/* Footer Note */}
          <div className="text-center mt-6 lg:mt-8 pb-6 text-xs lg:text-sm text-gray-500 dark:text-gray-400">
            <p>
              Need help choosing?{' '}
              <button
                onClick={() => window.open('mailto:support@nexus.ai', '_blank')}
                className="text-blue-600 hover:underline"
              >
                Contact us
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
