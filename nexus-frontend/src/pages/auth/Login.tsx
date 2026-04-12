import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Eye, EyeOff, Loader2, ArrowLeft, Check, Info } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import OfflineAlert from '@/components/OfflineAlert';
import { useSessionStore } from '@/stores/useSessionStore';

interface PasswordCriteria {
  minLength: boolean;
  hasUpperCase: boolean;
  hasLowerCase: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    rememberMe: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Forgot Password State
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [forgotPasswordStep, setForgotPasswordStep] = useState<1 | 2>(1); // Step 1: Email, Step 2: Password Reset
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotPassword, setForgotPassword] = useState('');
  const [confirmForgotPassword, setConfirmForgotPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showConfirmForgotPassword, setShowConfirmForgotPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState<'weak' | 'medium' | 'strong' | null>(null);
  const [passwordCriteria, setPasswordCriteria] = useState<PasswordCriteria>({
    minLength: false,
    hasUpperCase: false,
    hasLowerCase: false,
    hasNumber: false,
    hasSpecialChar: false,
  });
  const [isResetting, setIsResetting] = useState(false);
  const [showPasswordTooltip, setShowPasswordTooltip] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleForgotPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    if (name === 'forgotPassword') {
      setForgotPassword(value);

      // Check password strength with proper criteria
      const criteria: PasswordCriteria = {
        minLength: value.length >= 8,
        hasUpperCase: /[A-Z]/.test(value),
        hasLowerCase: /[a-z]/.test(value),
        hasNumber: /[0-9]/.test(value),
        hasSpecialChar: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(value),
      };

      setPasswordCriteria(criteria);

      // Calculate strength based on criteria met
      const criteriaMet = Object.values(criteria).filter(Boolean).length;

      if (criteriaMet < 3) {
        setPasswordStrength('weak');
      } else if (criteriaMet < 5) {
        setPasswordStrength('medium');
      } else {
        setPasswordStrength('strong');
      }
    } else if (name === 'confirmForgotPassword') {
      setConfirmForgotPassword(value);
    } else if (name === 'forgotEmail') {
      setForgotEmail(value);
    }
  };

  const getPasswordStrengthColor = () => {
    if (!passwordStrength) return '';
    if (passwordStrength === 'weak') return 'bg-red-500';
    if (passwordStrength === 'medium') return 'bg-yellow-500';
    return 'bg-green-500';
  };

  const getUnfulfilledCriteria = (): string[] => {
    const unfulfilled: string[] = [];
    if (!passwordCriteria.minLength) unfulfilled.push('8+ characters');
    if (!passwordCriteria.hasUpperCase) unfulfilled.push('uppercase letter');
    if (!passwordCriteria.hasLowerCase) unfulfilled.push('lowercase letter');
    if (!passwordCriteria.hasNumber) unfulfilled.push('number');
    if (!passwordCriteria.hasSpecialChar) unfulfilled.push('special character');
    return unfulfilled;
  };

  const allCriteriaMet = Object.values(passwordCriteria).every(Boolean);

  const handleForgotPasswordStep1 = () => {
    if (!forgotEmail.trim() || !forgotEmail.includes('@')) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a valid email address',
        variant: 'destructive',
      });
      return;
    }
    setForgotPasswordStep(2);
  };

  const handleForgotPasswordSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (forgotPassword.length < 8) {
      toast({
        title: 'Validation Error',
        description: 'Password must be at least 8 characters',
        variant: 'destructive',
      });
      return;
    }

    if (!allCriteriaMet) {
      toast({
        title: 'Validation Error',
        description: 'Password must meet all security criteria',
        variant: 'destructive',
      });
      return;
    }

    if (forgotPassword !== confirmForgotPassword) {
      toast({
        title: 'Validation Error',
        description: 'Passwords do not match',
        variant: 'destructive',
      });
      return;
    }

    setIsResetting(true);

    try {
      console.log('🔄 Resetting password for:', forgotEmail);

      // Call IPC to reset password
      const result = await (window as any).electronAPI.backend.resetPassword({
        email: forgotEmail,
        password: forgotPassword,
      });

      if (result.success) {
        console.log('✅ Password reset successful');
        toast({
          title: 'Success! 🎉',
          description: 'Your password has been updated. You can now login with your new password.',
        });

        // Reset forgot password state and go back to login
        setIsForgotPassword(false);
        setForgotPasswordStep(1);
        setForgotEmail('');
        setForgotPassword('');
        setConfirmForgotPassword('');
        setPasswordStrength(null);
        setPasswordCriteria({
          minLength: false,
          hasUpperCase: false,
          hasLowerCase: false,
          hasNumber: false,
          hasSpecialChar: false,
        });

        // Clear login form and wait a moment before refocusing
        setTimeout(() => {
          setFormData({ email: '', password: '', rememberMe: false });
        }, 500);
      } else {
        toast({
          title: 'Error',
          description: result.error || 'Failed to reset password. Please try again.',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      console.error('Password reset error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email.trim() || !formData.password) {
      toast({
        title: 'Validation Error',
        description: 'Please enter both email and password',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);

    try {
      // Clear any existing session first to prevent data mixing
      await (window as any).electronAPI.session.clear();
      console.log('🗑️ Cleared old session data');

      // Call cloud backend via Electron IPC
      const result = await (window as any).electronAPI.backend.login({
        email: formData.email,
        password: formData.password,
      });

      if (result.success && result.data) {
        // Unwrap nested data object from API response
        const apiData = result.data?.data || result.data;

        if (apiData?.user && apiData?.authentication) {
          const userId = apiData.user.id || apiData.user._id;
          const userName = apiData.user.name;
          const userEmail = apiData.user.email;

          console.log('📥 Login successful for:', userEmail);

          // **NEW FLOW:** Check if user has completed setup (permanent data exists)
          console.log('🔍 Checking if user exists in permanent tables...');
          const existsResult = await (window as any).electronAPI.user.checkExists(userId);

          if (existsResult.success && existsResult.exists) {
            // ✅ RETURNING USER - Update permanent tables with fresh backend data
            console.log('✅ Returning user detected - updating permanent tables');

            const updateData = {
              userId: userId,
              name: userName,
              email: userEmail,
              role: apiData.user.role || 'user',
              status: apiData.user.status || 'active',
              subscription: apiData.subscription || {},
              authentication: {
                sessionToken: apiData.authentication.sessionToken,
                refreshToken: apiData.authentication.refreshToken,
                expiresAt: apiData.authentication.expiresAt,
              },
            };

            await (window as any).electronAPI.user.updatePermanent(updateData);
            console.log('✅ Permanent tables updated');

            // Save session
            await (window as any).electronAPI.session.save({
              userId: userId,
              email: userEmail,
              name: userName,
              role: apiData.user.role || 'user',
              subscriptionStatus: apiData.subscription?.status || 'trial',
              sessionToken: apiData.authentication.sessionToken,
              refreshToken: apiData.authentication.refreshToken,
              expiresAt: apiData.authentication.expiresAt,
              createdAt: apiData.user.createdAt,
            });

            // Sync frontend session store immediately (prevents route guard bounce to /)
            await useSessionStore.getState().initializeSession();
            const isAuth = useSessionStore.getState().isAuthenticated();
            console.log('🔐 Returning user session sync complete. isAuthenticated:', isAuth);

            toast({
              title: 'Welcome Back! 🎉',
              description: `Good to see you again, ${userName}!`,
            });

            // Navigate directly to chat only after store sync
            console.log('📍 Returning user - navigating to chat');
            navigate('/chat', { replace: true });

          } else {
            // ❌ NEW DEVICE / FRESH INSTALL - Store in cache and show setup
            console.log('🆕 New device or fresh install - storing in cache');

            // **NEW FLOW:** ALWAYS Store complete data in user_profile_cache (temporary)
            // This ensures follow-up pages like PlansPage can successfully migrate the user
            const cacheData = {
              userId: userId,
              name: userName,
              email: userEmail,
              role: apiData.user.role || 'user',
              status: apiData.user.status || 'active',
              // Store the full response data normalized for the SubscriptionRepository
              subscription: {
                ...apiData,
                // Ensure top-level fields match what migrateToLicenseDetails looks for
                plan: apiData.plan,
                user: apiData.user,
                active: apiData.active,
                subscriptionStatus: apiData.subscriptionStatus
              },
              authentication: {
                sessionToken: apiData.authentication.sessionToken,
                refreshToken: apiData.authentication.refreshToken,
                expiresAt: apiData.authentication.expiresAt,
              },
              entitlements: apiData.entitlements || {},
            };

            await (window as any).electronAPI.user.storeCache(cacheData);
            console.log('✅ User stored in cache');

            // Save session
            await (window as any).electronAPI.session.save({
              userId: userId,
              email: userEmail,
              name: userName,
              role: apiData.user.role || 'user',
              subscriptionStatus: 'pending',
              sessionToken: apiData.authentication.sessionToken,
              refreshToken: apiData.authentication.refreshToken,
              expiresAt: apiData.authentication.expiresAt,
              createdAt: apiData.user.createdAt,
            });

            localStorage.setItem('sessionToken', apiData.authentication.sessionToken);
            localStorage.setItem('userName', userName);
            localStorage.setItem('userEmail', userEmail);

            toast({
              title: 'Login Successful! 🎉',
              description: `Welcome, ${userName}! Let's set up your account.`,
            });

            // Check subscription status to determine routing
            // Use apiData.active or apiData.subscriptionStatus from the flat response
            const isActive = apiData.active === true || apiData.subscriptionStatus === 'active';
            const planName = apiData.plan?.display_name || apiData.plan?.name || 'Free';
            const subscriptionStatus = apiData.subscriptionStatus || (apiData.active ? 'active' : 'trial');

            console.log('╔════════════════════════════════════════════════════════════════');
            console.log('║ 💳 SUBSCRIPTION CHECK');
            console.log('╠════════════════════════════════════════════════════════════════');
            console.log(`║ Status:          ${subscriptionStatus}`);
            console.log(`║ Plan:            ${planName}`);
            console.log(`║ Is Active:       ${isActive ? '✅ YES' : '❌ NO'}`);
            console.log('╚════════════════════════════════════════════════════════════════');

            // ALWAYS initialize profile for cloud logins on new devices to trigger migration
            console.log('📝 Initializing user profile and migrating data from cache...');

            try {
              // Ensure we use the normalized subscription object we just created for cacheData
              const normalizedSubscription = cacheData.subscription;

              // STEP 1: Save subscription data to cache FIRST (ensures SubscriptionRepository finds it)
              console.log('💾 [LOGIN] Ensuring subscription data is in cache for migration...');
              await (window as any).electronAPI.database.subscription.saveCache({
                user_id: userId,
                local_user_id: 'desktop-user',
                name: userName,
                email: userEmail,
                subscription_data: normalizedSubscription,
                entitlements_data: apiData.entitlements || {},
              });

              // STEP 2: Initialize profile (this triggers the migration logic in profile:initialize)
              const profileResult = await (window as any).electronAPI.profile.initialize({
                name: userName,
                email: userEmail,
                userId: userId,
                role: apiData.user.role || 'user',
                status: apiData.user.status || 'active',
              });

              if (profileResult.success) {
                console.log('✅ Profile initialized and migrated successfully');
              }
            } catch (err) {
              console.error('❌ Migration error during login:', err);
            }

            // Sync frontend session store
            console.log('🔄 Syncing session store...');
            await useSessionStore.getState().initializeSession();

            const isAuth = useSessionStore.getState().isAuthenticated();
            console.log('🔐 Session state after sync. isAuthenticated:', isAuth);

            // New flow: always land user directly on chat.
            console.log('📍 Navigating to chat...');
            navigate('/chat', { replace: true });
          }
        }
      } else {
        toast({
          title: 'Login Failed',
          description: result.error || 'Invalid email or password',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      console.error('Login error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Unable to connect to server. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-[97vh] flex flex-col bg-background dark:bg-background overflow-hidden">
      {/* Back Button */}
      <div className="p-4 sm:p-6 flex justify-end">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-foreground/60 dark:text-foreground/60 hover:text-foreground dark:hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm font-medium">Back</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-xl bg-card dark:bg-card">
          {/* Header */}
          <div className="bg-primary p-6 text-primary-foreground text-center border-b-4 border-primary/80">
            <div className="flex justify-center mb-3">
              <div className="bg-primary-foreground p-3 rounded-xl shadow-lg">
                <img src="./Logos/Nexus-Square.png" alt="Nexus" className="w-16 h-16" />
              </div>
            </div>
            {!isForgotPassword ? (
              <>
                <h1 className="text-2xl font-bold">Welcome Back</h1>
                <p className="text-primary-foreground/80 text-sm mt-1">Sign in to your Nexus account</p>
              </>
            ) : (
              <>
                <h1 className="text-2xl font-bold">Reset Your Password</h1>
                <p className="text-primary-foreground/80 text-sm mt-1">Create a new password to regain access</p>
              </>
            )}
          </div>

          {/* Form - Login */}
          {!isForgotPassword ? (
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Offline Alert */}
            {/* <OfflineAlert
              showOn="auth"
              className="mb-4"
              message="You are offline. Cloud authentication unavailable. Local accounts only."
            /> */}

            {/* Email */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground dark:text-foreground">Email Address<span className='text-red-600 text-lg'> *</span></Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="john@example.com"
                value={formData.email}
                onChange={handleChange}
                disabled={isLoading}
                required
                className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
              />
            </div>

            {/* Password */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-foreground dark:text-foreground">Password<span className='text-red-600 text-lg'> *</span></Label>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={formData.password}
                  onChange={handleChange}
                  disabled={isLoading}
                  required
                  className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between space-x-2">
              <div className='flex items-center space-x-2'>
                {/* <Checkbox
                  id="rememberMe"
                  name="rememberMe"
                  checked={formData.rememberMe}
                  onCheckedChange={(checked) =>
                    setFormData((prev) => ({ ...prev, rememberMe: checked as boolean }))
                  }
                  disabled={isLoading}
                />
                <label
                  htmlFor="rememberMe"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-foreground dark:text-foreground"
                >
                  Remember me
                </label> */}
              </div>
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={() => setIsForgotPassword(true)}
              >
                Forgot Password?
              </button>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                'Sign In'
              )}

            </Button>

            {/* Register Link */}
            <div className="text-center text-sm text-foreground/60 dark:text-foreground/60">
              Don't have an account?{' '}
              <Link
                to="/auth/register"
                className="text-primary hover:underline font-medium"
              >
                Create Account
              </Link>
            </div>
            </form>
          ) : (
            // Forgot Password Form
            <form onSubmit={handleForgotPasswordSubmit} className="p-6 space-y-4">
              {/* Step 1: Email Entry */}
              {forgotPasswordStep === 1 ? (
                <>
                  {/* <div>
                    <h2 className="text-xl font-bold text-foreground dark:text-foreground mb-2">Reset Your Password</h2>
                    <p className="text-sm text-foreground/70 dark:text-foreground/70">Enter your email address to reset your password</p>
                  </div> */}

                  <div className="space-y-2">
                    <Label htmlFor="forgotEmail" className="text-foreground dark:text-foreground">Email Address<span className='text-red-600 text-lg'> *</span></Label>
                    <Input
                      id="forgotEmail"
                      name="forgotEmail"
                      type="email"
                      placeholder="john@example.com"
                      value={forgotEmail}
                      onChange={handleForgotPasswordChange}
                      disabled={isResetting}
                      required
                      className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={isResetting}
                      onClick={() => setIsForgotPassword(false)}
                    >
                      Back to Login
                    </Button>
                    <Button
                      type="button"
                      className="w-full bg-primary hover:bg-primary/90"
                      disabled={isResetting}
                      onClick={handleForgotPasswordStep1}
                    >
                      Next
                    </Button>
                  </div>
                </>
              ) : (
                // Step 2: Password Reset
                <>
                  <div>
                    <h2 className="text-xl font-bold text-foreground dark:text-foreground mb-2">Create New Password</h2>
                    <p className="text-sm text-foreground/70 dark:text-foreground/70">Create a strong password for your account</p>
                  </div>

                  {/* Email Display */}
                  <div className="p-3 bg-muted/50 dark:bg-muted/50 rounded-lg border border-border dark:border-border">
                    <p className="text-sm text-foreground/70 dark:text-foreground/70">Email: <span className="font-medium text-foreground dark:text-foreground">{forgotEmail}</span></p>
                  </div>

                  {/* Password */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Label htmlFor="forgotPassword" className="text-foreground dark:text-foreground">New Password<span className='text-red-600 text-lg'> *</span></Label>
                      <div className="relative">
                        <button
                          type="button"
                          onMouseEnter={() => setShowPasswordTooltip(true)}
                          onMouseLeave={() => setShowPasswordTooltip(false)}
                          className="text-foreground/50 hover:text-foreground dark:text-foreground/50 dark:hover:text-foreground"
                        >
                          <Info className="w-4 h-4" />
                        </button>

                        {showPasswordTooltip && (
                          <div className="absolute top-6 right-0 bg-background dark:bg-background border border-border dark:border-border rounded-lg shadow-lg p-3 text-xs text-foreground/70 dark:text-foreground/70 z-10 w-48">
                            Password must contain:
                            <ul className="mt-2 space-y-1">
                              <li><span className={passwordCriteria.minLength ? "text-green-400" : "text-gray-400"}>•</span> Minimum 8 characters</li>
                              <li><span className={passwordCriteria.hasUpperCase ? "text-green-400" : "text-gray-400"}>•</span> At least 1 uppercase letter (A-Z)</li>
                              <li><span className={passwordCriteria.hasLowerCase ? "text-green-400" : "text-gray-400"}>•</span> At least 1 lowercase letter (a-z)</li>
                              <li><span className={passwordCriteria.hasNumber ? "text-green-400" : "text-gray-400"}>•</span> At least 1 number (0-9)</li>
                              <li><span className={passwordCriteria.hasSpecialChar ? "text-green-400" : "text-gray-400"}>•</span> At least 1 special character (!@#$%^&*)</li>
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="relative">
                      <Input
                        id="forgotPassword"
                        name="forgotPassword"
                        type={showForgotPassword ? 'text' : 'password'}
                        placeholder="Create a strong password"
                        value={forgotPassword}
                        onChange={handleForgotPasswordChange}
                        disabled={isResetting}
                        className={`bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground ${!allCriteriaMet && forgotPassword ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword(!showForgotPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"
                      >
                        {showForgotPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Password Strength Indicator */}
                    {forgotPassword && (
                      <div className="space-y-2">
                        <div className="flex gap-1">
                          <div className={`h-1 flex-1 rounded ${getPasswordStrengthColor()}`} />
                          <div className={`h-1 flex-1 rounded ${passwordStrength === 'medium' || passwordStrength === 'strong' ? getPasswordStrengthColor() : 'bg-muted'}`} />
                          <div className={`h-1 flex-1 rounded ${passwordStrength === 'strong' ? getPasswordStrengthColor() : 'bg-muted'}`} />
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-medium text-foreground/70 dark:text-foreground/70">
                            Strength: <span className={passwordStrength === 'weak' ? 'text-red-500' : passwordStrength === 'medium' ? 'text-yellow-500' : 'text-green-500'}>{passwordStrength || 'N/A'}</span>
                          </span>
                          {getUnfulfilledCriteria().length > 0 && (
                            <span className="text-xs text-red-500 dark:text-red-400">{getUnfulfilledCriteria().join(', ')}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-2">
                    <Label htmlFor="confirmForgotPassword" className="text-foreground dark:text-foreground">Confirm Password<span className='text-red-600 text-lg'> *</span></Label>
                    <div className="relative">
                      <Input
                        id="confirmForgotPassword"
                        name="confirmForgotPassword"
                        type={showConfirmForgotPassword ? 'text' : 'password'}
                        placeholder="Re-enter your password"
                        value={confirmForgotPassword}
                        onChange={handleForgotPasswordChange}
                        disabled={isResetting}
                        className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmForgotPassword(!showConfirmForgotPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"
                      >
                        {showConfirmForgotPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Password Match Indicator */}
                    {confirmForgotPassword && (
                      <div className="flex items-center gap-2 text-xs">
                        {forgotPassword === confirmForgotPassword ? (
                          <>
                            <Check className="w-4 h-4 text-green-500" />
                            <span className="text-green-500 dark:text-green-400">Passwords match</span>
                          </>
                        ) : (
                          <>
                            <span className="text-red-500">✕</span>
                            <span className="text-red-500 dark:text-red-400">Passwords don't match</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={isResetting}
                      onClick={() => {
                        setForgotPasswordStep(1);
                        setForgotPassword('');
                        setConfirmForgotPassword('');
                        setPasswordStrength(null);
                        setPasswordCriteria({
                          minLength: false,
                          hasUpperCase: false,
                          hasLowerCase: false,
                          hasNumber: false,
                          hasSpecialChar: false,
                        });
                      }}
                    >
                      Back
                    </Button>
                    <Button
                      type="submit"
                      className="w-full bg-primary hover:bg-primary/90"
                      disabled={isResetting || !allCriteriaMet || forgotPassword !== confirmForgotPassword}
                    >
                      {isResetting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Resetting...
                        </>
                      ) : (
                        'Reset Password'
                      )}
                    </Button>
                  </div>
                </>
              )}
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
