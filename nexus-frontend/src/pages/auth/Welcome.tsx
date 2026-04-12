import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Brain, Shield, Users, Zap, Lock, ArrowRight, ChevronLeft } from 'lucide-react';
import OfflineAlert from '@/components/OfflineAlert';

export default function WelcomePage() {
    const navigate = useNavigate();

    return (
        <div className="h-[97vh] flex flex-col bg-background dark:bg-background overflow-hidden">
            {/* Offline Warning Banner */}
            {/* <OfflineAlert
                showOn="auth"
                banner
                message="You are offline. Cloud registration is unavailable. You can still login with existing local accounts."
            /> */}

            <div className="flex-1 flex overflow-hidden">
                {/* Left Panel - Hero & Features */}
                <div className="flex-1 overflow-y-auto flex items-center justify-center p-6 sm:p-8 lg:p-12 bg-background dark:bg-background">
                    <div className="max-w-2xl space-y-12">
                        {/* Hero Section */}
                        <div className="space-y-6">
                            <div>
                                {/* Dark theme logo */}
                                <img 
                                    src="./Logos/NewLogo.png" 
                                    alt="Nexus Logo" 
                                    className="hidden dark:block" 
                                />
                                {/* Light theme logo */}
                                <img 
                                    src="./Logos/LightNewLogo.png" 
                                    alt="Nexus Logo" 
                                    className="block dark:hidden" 
                                />
                            </div>
                            <p className="text-xl text-foreground/80 dark:text-foreground/80 leading-relaxed">
                                Enterprise-grade AI orchestration for modern businesses. Deploy and manage local LLMs
                                with <span className="font-semibold text-foreground dark:text-foreground">complete privacy</span> - no cloud, no compromise.
                            </p>
                        </div>

                        {/* Key Features Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2 p-4 rounded-lg bg-card/50 dark:bg-card/30 border border-border/30 dark:border-border/20">
                                <div className="flex items-center gap-2">
                                    <div className="bg-primary/10 dark:bg-primary/15 p-2 rounded-lg">
                                        <Shield className="w-5 h-5 text-primary dark:text-primary" />
                                    </div>
                                    <h3 className="font-semibold text-foreground dark:text-foreground text-sm">Complete Privacy</h3>
                                </div>
                                <p className="text-sm text-foreground/70 dark:text-foreground/70 pl-0">
                                    Zero external cloud calls - ideal for finance, legal, healthcare
                                </p>
                            </div>

                            <div className="space-y-2 p-4 rounded-lg bg-card/50 dark:bg-card/30 border border-border/30 dark:border-border/20">
                                <div className="flex items-center gap-2">
                                    <div className="bg-primary/10 dark:bg-primary/15 p-2 rounded-lg">
                                        <Users className="w-5 h-5 text-primary dark:text-primary" />
                                    </div>
                                    <h3 className="font-semibold text-foreground dark:text-foreground text-sm">Enterprise Governance</h3>
                                </div>
                                <p className="text-sm text-foreground/70 dark:text-foreground/70 pl-0">
                                    Multi-tenant architecture with centralized control
                                </p>
                            </div>

                            <div className="space-y-2 p-4 rounded-lg bg-card/50 dark:bg-card/30 border border-border/30 dark:border-border/20">
                                <div className="flex items-center gap-2">
                                    <div className="bg-primary/10 dark:bg-primary/15 p-2 rounded-lg">
                                        <Zap className="w-5 h-5 text-primary dark:text-primary" />
                                    </div>
                                    <h3 className="font-semibold text-foreground dark:text-foreground text-sm">Intelligent Workspace</h3>
                                </div>
                                <p className="text-sm text-foreground/70 dark:text-foreground/70 pl-0">
                                    Multi-model chat with side-by-side comparison
                                </p>
                            </div>

                            <div className="space-y-2 p-4 rounded-lg bg-card/50 dark:bg-card/30 border border-border/30 dark:border-border/20">
                                <div className="flex items-center gap-2">
                                    <div className="bg-primary/10 dark:bg-primary/15 p-2 rounded-lg">
                                        <Lock className="w-5 h-5 text-primary dark:text-primary" />
                                    </div>
                                    <h3 className="font-semibold text-foreground dark:text-foreground text-sm">On-Prem Execution</h3>
                                </div>
                                <p className="text-sm text-foreground/70 dark:text-foreground/70 pl-0">
                                    Run everything locally with complete data nexusty
                                </p>
                            </div>
                        </div>

                        {/* About Section */}
                        <div className="bg-card dark:bg-card rounded-xl p-6 border border-border dark:border-border">
                            <p className="text-sm text-foreground/80 dark:text-foreground/80 leading-relaxed">
                                <span className="font-semibold text-foreground dark:text-foreground">Nexus</span> unites
                                enterprise-grade governance with secure, on-prem AI execution. Designed for organizations
                                that demand privacy, control, and scalability, it empowers teams to unlock the full potential
                                of large language models - locally, securely, and collaboratively.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Panel - Auth Actions */}
                <div className="w-full sm:w-[420px] bg-card dark:bg-card border-l border-border dark:border-border flex flex-col overflow-y-auto">
                    {/* Header */}
                    <div className="p-8 border-b border-border dark:border-border">
                        <h2 className="text-2xl font-bold text-foreground dark:text-foreground mb-2">
                            Get Started
                        </h2>
                        <p className="text-sm text-foreground/60 dark:text-foreground/60">
                            Create your account or sign in to continue
                        </p>
                    </div>

                    {/* Auth Options */}
                    <div className="flex-1 p-8 space-y-6">
                        {/* Primary Actions */}
                        <div className="space-y-3">
                            <Button
                                onClick={() => navigate('/auth/register')}
                                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground h-12 text-base font-medium"
                                size="lg"
                            >
                                Create Account
                                <ArrowRight className="w-4 h-4" />
                            </Button>

                            <Button
                                onClick={() => navigate('/auth/login')}
                                variant="outline"
                                className="w-full h-12 text-base font-medium border-border dark:border-border text-foreground dark:text-foreground dark:hover:bg-muted"
                                size="lg"
                            >
                                Sign In
                                <ArrowRight className="w-4 h-4" />
                            </Button>
                        </div>

                        {/* Divider */}
                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <span className="w-full border-t border-border dark:border-border" />
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-card dark:bg-card text-foreground/50 dark:text-foreground/50">
                                    Or continue with
                                </span>
                            </div>
                        </div>

                        {/* Microsoft OAuth (Placeholder) */}
                        <Button
                            variant="outline"
                            className="w-full h-12 border-border dark:border-border text-foreground dark:text-foreground hover:bg-muted dark:hover:bg-muted"
                            size="lg"
                            disabled
                        >
                            <svg className="w-5 h-5 mr-2" viewBox="0 0 23 23" fill="none">
                                <rect width="11" height="11" fill="#F35325" />
                                <rect x="12" width="11" height="11" fill="#81BC06" />
                                <rect y="12" width="11" height="11" fill="#05A6F0" />
                                <rect x="12" y="12" width="11" height="11" fill="#FFBA08" />
                            </svg>
                            Continue with Microsoft
                            <span className="ml-2 text-xs text-foreground/40">(Coming Soon)</span>
                        </Button>

                        {/* Features List */}
                        <div className="pt-6 space-y-4">
                            <h3 className="text-sm font-semibold text-foreground dark:text-foreground">
                                What you'll get:
                            </h3>
                            <ul className="space-y-3 text-sm text-foreground/70 dark:text-foreground/70">
                                <li className="flex items-start gap-2">
                                    <svg className="w-5 h-5 text-primary dark:text-primary flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span>Secure access to local AI models</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <svg className="w-5 h-5 text-primary dark:text-primary flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span>Save prompts and conversation history</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <svg className="w-5 h-5 text-primary dark:text-primary flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span>Multi-model comparison workspace</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <svg className="w-5 h-5 text-primary dark:text-primary flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span>Complete privacy - no data leaves your system</span>
                                </li>
                            </ul>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="p-6 border-t border-border dark:border-border">
                        <p className="text-xs text-center text-foreground/50 dark:text-foreground/50">
                            By continuing, you agree to our{' '}
                            <button className="text-primary hover:underline">Terms of Service</button>
                            {' '}and{' '}
                            <button className="text-primary hover:underline">Privacy Policy</button>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
