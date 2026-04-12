import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Eye, EyeOff, Loader2, CheckCircle2, XCircle, ChevronLeft, ArrowRight, Info, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import OfflineAlert from '@/components/OfflineAlert';
import { useApp } from '@/hooks/useApp';
import { useSessionStore } from '@/stores/useSessionStore';
import { api } from '@/lib/api';
import BetaDisclaimerDialog from '@/components/BetaDisclaimerDialog';

interface PasswordCriteria {
    minLength: boolean;
    hasUpperCase: boolean;
    hasLowerCase: boolean;
    hasNumber: boolean;
    hasSpecialChar: boolean;
}

export default function RegisterPage() {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { setBetaOpen: setGlobalBetaOpen } = useApp(); // Rename to avoid conflict

    const [betaConsentGiven, setBetaConsentGiven] = useState(false);
    const [showBetaPopup, setShowBetaPopup] = useState(false);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [passwordStrength, setPasswordStrength] = useState<'weak' | 'medium' | 'strong' | null>(null);
    const [passwordCriteria, setPasswordCriteria] = useState<PasswordCriteria>({
        minLength: false,
        hasUpperCase: false,
        hasLowerCase: false,
        hasNumber: false,
        hasSpecialChar: false,
    });
    const [showPasswordTooltip, setShowPasswordTooltip] = useState(false);
    const [acceptedTerms, setAcceptedTerms] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));

        // Check password strength with proper criteria
        if (name === 'password') {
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
        }
    };

    const validateForm = (): boolean => {
        if (!formData.name.trim()) {
            toast({
                title: 'Validation Error',
                description: 'Please enter your name',
                variant: 'destructive',
            });
            return false;
        }

        if (!formData.email.trim() || !formData.email.includes('@')) {
            toast({
                title: 'Validation Error',
                description: 'Please enter a valid email',
                variant: 'destructive',
            });
            return false;
        }

        if (formData.password.length < 8) {
            toast({
                title: 'Validation Error',
                description: 'Password must be at least 8 characters',
                variant: 'destructive',
            });
            return false;
        }

        // Check if all password criteria are met
        if (!passwordCriteria.minLength || !passwordCriteria.hasUpperCase ||
            !passwordCriteria.hasLowerCase || !passwordCriteria.hasNumber ||
            !passwordCriteria.hasSpecialChar) {
            toast({
                title: 'Validation Error',
                description: 'Password must meet all security criteria',
                variant: 'destructive',
            });
            return false;
        }

        if (formData.password !== formData.confirmPassword) {
            toast({
                title: 'Validation Error',
                description: 'Passwords do not match',
                variant: 'destructive',
            });
            return false;
        }

        return true;
    };

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();

        if (!validateForm()) return;

        // CHECK BETA CONSENT BEFORE PROCEEDING
        if (!betaConsentGiven) {
            console.log('🛡️ Beta consent required before registration');
            setShowBetaPopup(true);
            return;
        }

        setIsLoading(true);

        try {
            // Prepare consent object
            const currentTime = new Date().toISOString();

            // Call cloud backend via Electron IPC with consent
            const result = await (window as any).electronAPI.backend.register({
                name: formData.name,
                email: formData.email,
                password: formData.password,
                consent: {
                    termsAccepted: acceptedTerms,
                    termsAcceptedAt: currentTime,
                    termsVersion: "v1"
                }
            });

            if (result.success && result.data) {
                console.log('📋 Registration result:', result.data);

                // Unwrap nested data object from API response
                const apiData = result.data?.data || result.data;

                if (apiData?.user && apiData?.authentication) {
                    const userId = apiData.user.id || apiData.user._id;
                    const userName = apiData.user.name;
                    const userEmail = apiData.user.email;

                    // Store in session (for current app session tracking)
                    const sessionData = {
                        userId: userId,
                        email: userEmail,
                        name: userName,
                        role: apiData.user.role || 'user',
                        subscriptionStatus: apiData.user.subscriptionStatus || 'trial',
                        sessionToken: apiData.authentication.sessionToken,
                        refreshToken: apiData.authentication.refreshToken,
                        expiresAt: apiData.authentication.expiresAt,
                        createdAt: apiData.user.createdAt,
                    };

                    console.log('💾 Saving session data:', sessionData);
                    await (window as any).electronAPI.session.save(sessionData);

                    // Store in localStorage as fallback
                    localStorage.setItem('sessionToken', apiData.authentication.sessionToken);
                    localStorage.setItem('userName', userName);
                    localStorage.setItem('userEmail', userEmail);

                    // **NEW FLOW:** Store complete data in user_profile_cache (temporary)
                    const cacheData = {
                        userId: userId,
                        name: userName,
                        email: userEmail,
                        role: apiData.user.role || 'user',
                        status: apiData.user.status || 'active',
                        // Store full API response data normalized for SubscriptionRepository
                        subscription: {
                            ...apiData,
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
                        consent: apiData.consent || {
                            termsAccepted: acceptedTerms,
                            termsAcceptedAt: currentTime,
                            termsVersion: "v1"
                        },
                        entitlements: apiData.entitlements || {}, // Store entitlements from server
                    };

                    console.log('💾 Storing user in cache (temporary table)');
                    const cacheResult = await (window as any).electronAPI.user.storeCache(cacheData);

                    if (cacheResult.success) {
                        console.log('✅ User stored in cache successfully');
                        console.log('🎁 Entitlements received and cached:', cacheData.entitlements);
                    } else {
                        console.error('❌ Failed to store in cache:', cacheResult.error);
                    }
                } else {
                    console.warn('⚠️ Missing user or authentication data');
                }

                toast({
                    title: 'Registration Successful! 🎉',
                    description: 'Please select a plan to continue.',
                });

                // **NEW FLOW:** ALWAYS initialize profile immediately to trigger migration from cache
                try {
                    console.log('📝 Initializing user profile and migrating data from cache...');
                    await (window as any).electronAPI.profile.initialize({
                        name: apiData.user.name,
                        email: apiData.user.email,
                        userId: apiData.user.id || apiData.user._id,
                        role: apiData.user.role || 'user',
                        status: apiData.user.status || 'active',
                    });
                    console.log('✅ Profile initialized and migrated successfully');

                    // PERSIST BETA CONSENT TO DB
                    try {
                        console.log('💾 Persisting beta consent to user profile...');
                        await api.auth.updateBetaConsent(true);
                        console.log('✅ Beta consent persisted successfully');
                    } catch (betaErr) {
                        console.error('❌ Failed to persist beta consent:', betaErr);
                    }
                } catch (initErr) {
                    console.error('❌ Failed to initialize profile during registration:', initErr);
                }

                // Sync frontend session store
                console.log('🔄 Syncing session store...');
                await useSessionStore.getState().initializeSession();

                // **NEW FLOW:** ALWAYS navigate to plans page (no skip logic)
                console.log('📋 New user registered - redirecting to onboarding');
                setTimeout(() => {
                    navigate('/onboarding');
                }, 1500);
            } else {
                // Handle specific error cases with validation details
                console.log('❌ Registration failed:', result);

                const err = result.error;
                console.log('📋 Error object:', { code: err?.code, hasDetails: !!err?.details, message: err?.message });

                const errorCode = err?.code;

                // ✨ CRITICAL: Check for validation errors FIRST
                if (errorCode === 'VALIDATION_ERROR') {
                    console.log('🔍 Detected VALIDATION_ERROR');

                    if (err?.details && Array.isArray(err.details)) {
                        console.log('✅ Found validation details array:', err.details);

                        // Extract all validation error messages
                        const validationMessages = err.details
                            .map((detail: any) => {
                                console.log(`📝 Validation detail - msg: "${detail.msg}", path: "${detail.path}"`);
                                return detail.msg || detail.message;
                            })
                            .filter(Boolean);

                        console.log('📨 Extracted messages:', validationMessages);

                        const errorMessage = validationMessages.length > 0
                            ? validationMessages.join('\n')
                            : 'Please check your form and try again.';

                        toast({
                            title: 'Validation Error',
                            description: errorMessage,
                            variant: 'destructive',
                        });

                        console.log('✅ Validation error toast shown');
                        return; // IMPORTANT: Exit early to prevent fallthrough
                    } else {
                        console.warn('⚠️ VALIDATION_ERROR but no details array');
                    }
                }

                // ✨ Handle other error types (only if NOT validation error)
                console.log('🔄 Checking other error types...');
                const errorMessage = err?.message || 'Email is already existing. Please try again.';
                let userFriendlyMessage = errorMessage;

                if (errorCode === 'EMAIL_EXISTS' || errorCode === 409) {
                    userFriendlyMessage = 'This email is already registered. Please use a different email or try logging in.';
                }

                console.log('📨 Showing error toast:', { code: errorCode, message: userFriendlyMessage });
                toast({
                    title: 'Registration Failed',
                    description: userFriendlyMessage,
                    variant: 'destructive',
                });

                // Don't navigate - stay on registration page
                return;
            }
        } catch (error: any) {
            console.error('Registration error:', error);
            toast({
                title: 'Error',
                description: error.message || 'Something went wrong. Please try again.',
                variant: 'destructive',
            });
        } finally {
            setIsLoading(false);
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

    return (
        <div className="h-[97vh] flex flex-col bg-background dark:bg-background overflow-hidden">
            {/* Back Button */}
            <div className="p-4 sm:p-6 flex justify-end mx-4">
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
                    <div className="bg-primary p-6 text-primary-foreground text-center flex justify-around items-center border-b-4 border-primary/80">
                        <div className="flex justify-center">
                            <div className="bg-primary-foreground p-3 rounded-xl shadow-lg">
                                <img src='./Logos/Nexus-Square.png' alt='Nexus' className="w-16 h-16" />
                            </div>
                        </div>
                        <div className='text-left'>
                            <h1 className="text-2xl font-bold">Create Your Account</h1>
                            <p className="text-primary-foreground/80 text-sm mt-1">Join Nexus today</p>
                        </div>
                    </div>

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="p-6 space-y-4">
                        {/* Offline Alert */}
                        {/* <OfflineAlert
                            showOn="auth"
                            className="mb-4"
                            message="You are offline. Cloud registration unavailable. Please connect to the internet."
                        /> */}

                        {/* Name */}
                        <div className="space-y-2">
                            <Label htmlFor="name" className="text-foreground dark:text-foreground">Full Name<span className='text-red-600 text-lg'> *</span></Label>
                            <Input
                                id="name"
                                name="name"
                                type="text"
                                placeholder="John Doe"
                                value={formData.name}
                                onChange={handleChange}
                                disabled={isLoading}
                                required
                                className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                            />
                        </div>

                        {/* Email */}
                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-foreground dark:text-foreground">Email Address<span className='text-red-600 text-lg'> *</span></Label>
                            <Input
                                id="email"
                                name="email"
                                type="email"
                                placeholder="email@example.com"
                                value={formData.email}
                                onChange={handleChange}
                                disabled={isLoading}
                                required
                                className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                            />
                        </div>

                        {/* Password */}
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Label htmlFor="password" className="text-foreground dark:text-foreground">Password<span className='text-red-600 text-lg'> *</span></Label>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onMouseEnter={() => setShowPasswordTooltip(true)}
                                        onMouseLeave={() => setShowPasswordTooltip(false)}
                                        className="text-foreground/50 hover:text-foreground dark:text-foreground/50 dark:hover:text-foreground"
                                    >
                                        <Info className="w-4 h-4" />
                                    </button>

                                    {/* Tooltip */}
                                    {showPasswordTooltip && (
                                        <div className="absolute left-0 top-6 z-50 w-64 p-3 bg-foreground text-background text-xs rounded-lg shadow-lg border border-border">
                                            <p className="font-semibold mb-2">Password must contain:</p>
                                            <ul className="space-y-1">
                                                <li className="flex items-center gap-2">
                                                    <span className={passwordCriteria.minLength ? "text-green-400" : "text-gray-400"}>•</span>
                                                    At least 8 characters
                                                </li>
                                                <li className="flex items-center gap-2">
                                                    <span className={passwordCriteria.hasUpperCase ? "text-green-400" : "text-gray-400"}>•</span>
                                                    One uppercase letter (A-Z)
                                                </li>
                                                <li className="flex items-center gap-2">
                                                    <span className={passwordCriteria.hasLowerCase ? "text-green-400" : "text-gray-400"}>•</span>
                                                    One lowercase letter (a-z)
                                                </li>
                                                <li className="flex items-center gap-2">
                                                    <span className={passwordCriteria.hasNumber ? "text-green-400" : "text-gray-400"}>•</span>
                                                    One number (0-9)
                                                </li>
                                                <li className="flex items-center gap-2">
                                                    <span className={passwordCriteria.hasSpecialChar ? "text-green-400" : "text-gray-400"}>•</span>
                                                    One special character (!@#$%...)
                                                </li>
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="relative">
                                <Input
                                    id="password"
                                    name="password"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Create a strong password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className={`bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground ${!allCriteriaMet && formData.password ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>

                            {/* Password Strength Indicator */}
                            {formData.password && (
                                <div className="space-y-2">
                                    <div className="flex gap-1">
                                        <div className={`h-1 flex-1 rounded ${getPasswordStrengthColor()}`} />
                                        <div className={`h-1 flex-1 rounded ${passwordStrength === 'medium' || passwordStrength === 'strong' ? getPasswordStrengthColor() : 'bg-muted'}`} />
                                        <div className={`h-1 flex-1 rounded ${passwordStrength === 'strong' ? getPasswordStrengthColor() : 'bg-muted'}`} />
                                    </div>
                                    <div className="flex items-start justify-between gap-2">
                                        <p className={`text-xs font-medium ${allCriteriaMet ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                                            }`}>
                                            Password strength: {allCriteriaMet ? 'strong' : passwordStrength}
                                        </p>
                                        {!allCriteriaMet && (
                                            <div className="text-xs text-red-600 dark:text-red-400 text-right">
                                                <span className="font-medium">Missing:</span> {getUnfulfilledCriteria().join(', ')}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Confirm Password */}
                        <div className="space-y-2">
                            <Label htmlFor="confirmPassword" className="text-foreground dark:text-foreground">Confirm Password<span className='text-red-600 text-lg'> *</span></Label>
                            <div className="relative">
                                <Input
                                    id="confirmPassword"
                                    name="confirmPassword"
                                    type={showConfirmPassword ? 'text' : 'password'}
                                    placeholder="Re-enter your password"
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    disabled={isLoading}
                                    className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground"
                                >
                                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>

                            {/* Password Match Indicator */}
                            {formData.confirmPassword && (
                                <div className="flex items-center gap-2 text-xs">
                                    {formData.password === formData.confirmPassword ? (
                                        <>
                                            <CheckCircle2 className="w-4 h-4 text-green-500" />
                                            <span className="text-green-600">Passwords match</span>
                                        </>
                                    ) : (
                                        <>
                                            <XCircle className="w-4 h-4 text-red-500" />
                                            <span className="text-red-600">Passwords do not match</span>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Terms & Conditions Checkbox */}
                        <div className="flex items-start gap-3 p-3 bg-muted/30 dark:bg-muted/30 rounded-lg border border-border dark:border-border">
                            <input
                                type="checkbox"
                                id="terms"
                                checked={acceptedTerms}
                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                                disabled={isLoading}
                                className="mt-0.5 w-4 h-4 text-primary border-border rounded focus:ring-primary focus:ring-2 cursor-pointer disabled:opacity-50"
                            />
                            <Label
                                htmlFor="terms"
                                className="text-sm text-foreground/80 dark:text-foreground/80 cursor-pointer leading-relaxed"
                            >
                                I accept the{' '}
                                <a
                                    href="https://nexusai.app/terms-and-conditions"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:text-primary/80 underline font-medium transition-colors"
                                >
                                    Terms & Conditions
                                </a>{' '}
                                and{' '}
                                <a
                                    href="https://nexusai.app/privacy-policy"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:text-primary/80 underline font-medium transition-colors"
                                >
                                    Privacy Policy
                                </a>
                            </Label>
                        </div>

                        {/* Submit Button */}
                        <Button
                            type="submit"
                            className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground"
                            disabled={isLoading || !acceptedTerms}
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Creating Account...
                                </>
                            ) : (
                                'Create Account'
                            )}
                            <ArrowRight className="w-4 h-4" />
                        </Button>

                        {/* Sign In Link */}
                        <div className="text-center text-sm text-foreground/60 dark:text-foreground/60">
                            Already have an account?{' '}
                            <Link
                                to="/auth/login"
                                className="text-primary hover:underline font-medium"
                            >
                                Sign In
                            </Link>
                        </div>
                    </form>
                </Card>

                {/* BETA DISCLAIMER DIALOG - TRIGGERED BEFORE API CALL */}
                <BetaDisclaimerDialog
                    open={showBetaPopup}
                    onOpenChange={setShowBetaPopup}
                    onConfirm={async () => {
                        console.log('✅ Beta consent cached, proceeding to register...');
                        setShowBetaPopup(false);
                        setBetaConsentGiven(true);
                        // Trigger registration process now that consent is cached
                        setTimeout(() => handleSubmit(), 0);
                    }}
                    onCancel={() => {
                        console.log('❌ Beta consent declined');
                        setShowBetaPopup(false);
                        toast({
                            title: 'Consent Required',
                            description: 'You must accept the Beta terms to create an account.',
                            variant: 'destructive'
                        });
                    }}
                />
            </div>
        </div>
    );
}
