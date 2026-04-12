import React, { useState } from 'react';
import {
    Dialog,
    DialogContent,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Mail, FlaskConical } from 'lucide-react';
import { api } from '@/lib/api';

interface BetaDisclaimerDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm?: () => void;
    onCancel?: () => void;
}

export function BetaDisclaimerDialog({ open, onOpenChange, onConfirm, onCancel }: BetaDisclaimerDialogProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleConfirm = async () => {
        setIsSubmitting(true);
        try {
            // Save consent to local DB via unified API
            await api.auth.updateBetaConsent(true);
            
            if (onConfirm) onConfirm();
            onOpenChange(false);
        } catch (error) {
            console.error('Failed to save beta consent:', error);
            // Even if DB fails, allow user to proceed but log it
            if (onConfirm) onConfirm();
            onOpenChange(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = () => {
        if (onCancel) onCancel();
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-w-2xl p-0 overflow-hidden border-none bg-transparent shadow-2xl"
                onPointerDownOutside={(e) => e.preventDefault()}
                onEscapeKeyDown={(e) => e.preventDefault()}
            >
                <div className="relative bg-[#0a0a0b] border border-white/10 rounded-2xl overflow-hidden">
                    {/* Top Branding Accent */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-amber-500 to-amber-600 opacity-70" />

                    <div className="p-8 space-y-8">
                        {/* Header Section */}
                        <div className="flex flex-col items-center text-center space-y-4">
                            <div className="relative">
                                <div className="absolute inset-0 bg-amber-500/20 blur-2xl rounded-full" />
                                <div className="relative p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                                    <FlaskConical className="w-10 h-10 text-amber-500" />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <h2 className="text-2xl font-bold tracking-tight text-white">
                                    Welcome to the <span className="text-amber-500">NexusAI-Beta</span>
                                </h2>
                                <p className="text-sm text-zinc-500">Early Access Program  Phase 1.0</p>
                            </div>
                        </div>

                        {/* Content Section */}
                        <div className="space-y-6">
                            <div className="space-y-4 text-sm text-zinc-300 leading-relaxed px-1">
                                <p>
                                    Thank you for supporting the early access version of this application,
                                    which is still under active development and is provided <strong>as is</strong> without
                                    warranties of any kind. Use of this beta version remains subject to the company
                                    Terms & Conditions.
                                </p>

                                <p>
                                    Some features may not function as intended. You may encounter bugs, performance issues,
                                    incomplete functionality, or unexpected errors, including possible data loss. By continuing,
                                    you acknowledge and accept that such issues may occur and features and functionality
                                    may change without notice.
                                </p>

                                <p>
                                    We welcome all feedback as we continue improving the experience.
                                    Please report issues or share your feedback to:
                                    <a href="mailto:tech@nexusai.group" className="ml-1 text-blue-400 hover:text-blue-300 underline underline-offset-4 decoration-blue-500/30 transition-colors">
                                        tech@nexusai.group
                                    </a>
                                </p>

                                <p className="text-center font-medium text-white pt-2">
                                    By clicking Accept & Proceed, you agree to participate in this beta program.
                                </p>
                            </div>
                        </div>

                        {/* Footer Section */}
                        <div className="pt-4 flex flex-col items-center gap-6">
                            <div className="flex flex-col sm:flex-row gap-3 w-full">
                                <Button
                                    variant="outline"
                                    onClick={handleCancel}
                                    disabled={isSubmitting}
                                    className="flex-1 h-14 bg-transparent border-white/10 hover:bg-white/5 text-zinc-400 hover:text-white font-semibold rounded-xl transition-all"
                                >
                                    Decline & Go Back
                                </Button>
                                <Button
                                    onClick={handleConfirm}
                                    disabled={isSubmitting}
                                    className="flex-[2] h-14 bg-white hover:bg-zinc-200 text-black font-bold text-lg rounded-xl shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all hover:scale-[1.01] active:scale-[0.99]"
                                >
                                    {isSubmitting ? 'Registering...' : 'Accept & Proceed'}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export default BetaDisclaimerDialog;