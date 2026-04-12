import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Mail, Phone, MapPin, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { useEntitlement } from '@/hooks/useEntitlement';

export default function SupportPage() {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { getSupportLevel } = useEntitlement();

    // Support Level Check
    const supportLevel = getSupportLevel('basic');
    const showPhoneSupport = ['priority', 'dedicated'].includes(supportLevel);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        message: '',
    });

    const [isLoading, setIsLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [isAgreed, setIsAgreed] = useState(true);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validation
        if (!formData.name.trim()) {
            toast({
                title: 'Validation Error',
                description: 'Please enter your name',
                variant: 'destructive',
            });
            return;
        }

        if (!formData.email.trim() || !formData.email.includes('@')) {
            toast({
                title: 'Validation Error',
                description: 'Please enter a valid email',
                variant: 'destructive',
            });
            return;
        }

        if (!formData.message.trim()) {
            toast({
                title: 'Validation Error',
                description: 'Please enter your message',
                variant: 'destructive',
            });
            return;
        }

    if (!isAgreed) {
        toast({
            title: 'Validation Error',
            description: 'Please agree to the Terms and Conditions before sending your request.',
            variant: 'destructive',
        });
        return;
    }

    setIsLoading(true);

    try {
        // Get session token for authentication (if available)
        const sessionToken = localStorage.getItem('sessionToken');
        
        // Expected Format for Electron/Server
        const payload = {
            name: formData.name,
            email: formData.email,
            message: formData.message,
            consentChecked: true
        };

        console.log('📩 Sending support request payload:', payload);

        if (!(window as any).electronAPI?.backend?.submitSupportTicket) {
            throw new Error('Support API is not available on this platform');
        }

        const result = await (window as any).electronAPI.backend.submitSupportTicket(payload, sessionToken);

            if (result.success) {
                setSubmitted(true);
                toast({
                    title: 'Success! 🎉',
                    description: 'Your message has been sent to our tech team. We will get back to you soon.',
                });

                // Reset form after 2 seconds
                setTimeout(() => {
                    setFormData({ name: '', email: '', message: '' });
                    setSubmitted(false);
                }, 2000);
            } else {
                // BETTER ERROR HANDLING FOR OFFLINE/NETWORK ISSUES
                let errorMessage = result.error || 'Failed to send message';
                
                if (errorMessage.includes('ENOTFOUND') || errorMessage.includes('ETIMEDOUT') || errorMessage.includes('fetch')) {
                    errorMessage = 'Network connection error. Please check your internet connection and try again.';
                } else if (errorMessage.includes('404')) {
                    errorMessage = 'Support service is temporarily unavailable. Please try again later.';
                }
                
                throw new Error(errorMessage);
            }
        } catch (error: any) {
            console.error('Contact form error:', error);
            
            let userFriendlyTitle = 'Error';
            let userFriendlyMessage = error.message || 'Failed to send message. Please try again.';

            // Handle specific technical error codes from the UI
            if (userFriendlyMessage.includes('ENOTFOUND')) {
                userFriendlyTitle = 'Connection Failed 🌐';
                userFriendlyMessage = 'Could not reach the server. It looks like you are offline or have a weak connection. Please try again when you are back online.';
            }

            toast({
                title: userFriendlyTitle,
                description: userFriendlyMessage,
                variant: 'destructive',
            });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-background dark:bg-background">
            {/* Header with Back Button */}
            <div className="">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-end">
                    <button
                        onClick={() => navigate(-1)}
                        className="flex items-center gap-2 text-foreground/60 dark:text-foreground/60 hover:text-foreground dark:hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span className="text-lg font-medium">Back</span>
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
                <div className='flex'>
                    {/* Page Title */}
                    <div className="text-left mb-12">
                        <h1 className="text-4xl md:text-5xl font-bold text-foreground dark:text-foreground mb-4">
                            Get in touch with us
                        </h1>
                        <p className="text-lg text-foreground/60 dark:text-foreground/60 max-w-2xl mx-auto">
                            Fill out the form below and our team will get back to you at your earliest convenience.
                        </p>
                    </div>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-12">
                    {/* Form Section */}
                    <div>
                        <Card className="p-8 bg-card dark:bg-card border-border dark:border-border">
                            <form onSubmit={handleSubmit} className="space-y-6">
                                {/* Name */}
                                <div className="space-y-2">
                                    <Label htmlFor="name" className="text-foreground dark:text-foreground font-medium">
                                        NAME <span className="text-red-600">*</span>
                                    </Label>
                                    <Input
                                        id="name"
                                        name="name"
                                        type="text"
                                        placeholder="Your name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        disabled={isLoading || submitted}
                                        className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground placeholder:text-foreground/40"
                                    />
                                </div>

                                {/* Email */}
                                <div className="space-y-2">
                                    <Label htmlFor="email" className="text-foreground dark:text-foreground font-medium">
                                        EMAIL <span className="text-red-600">*</span>
                                    </Label>
                                    <Input
                                        id="email"
                                        name="email"
                                        type="email"
                                        placeholder="Enter Your Email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        disabled={isLoading || submitted}
                                        className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground placeholder:text-foreground/40"
                                    />
                                </div>

                                {/* Message */}
                                <div className="space-y-2">
                                    <Label htmlFor="message" className="text-foreground dark:text-foreground font-medium">
                                        MESSAGE <span className="text-red-600">*</span>
                                    </Label>
                                    <Textarea
                                        id="message"
                                        name="message"
                                        placeholder="Enter Your Message"
                                        value={formData.message}
                                        onChange={handleChange}
                                        disabled={isLoading || submitted}
                                        rows={5}
                                        className="bg-background dark:bg-background border-border dark:border-border text-foreground dark:text-foreground placeholder:text-foreground/40 resize-none"
                                    />
                                </div>

                                {/* Checkbox */}
                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="agree"
                                        disabled={isLoading || submitted}
                                        checked={isAgreed}
                                        onChange={(e) => setIsAgreed(e.target.checked)}
                                        className="w-4 h-4 text-primary rounded border-border focus:ring-2 focus:ring-primary cursor-pointer"
                                    />
                                    <Label htmlFor="agree" className="text-sm text-foreground/70 dark:text-foreground/70 cursor-pointer">
                                        I agree with{' '}
                                        <a
                                            href="https://nexusai.app/terms-and-conditions"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-primary hover:text-primary/80 underline font-medium transition-colors"
                                        >
                                            Terms and Conditions
                                        </a>
                                        {' '}and{' '}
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
                                    disabled={isLoading || submitted}
                                    className="w-full h-11 bg-foreground hover:bg-foreground/90 text-background dark:bg-foreground dark:hover:bg-foreground/90 dark:text-background font-semibold"
                                >
                                    {submitted ? (
                                        <>
                                            <CheckCircle2 className="mr-2 h-4 w-4" />
                                            Message Sent
                                        </>
                                    ) : isLoading ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            Sending...
                                        </>
                                    ) : (
                                        'Send Your Request'
                                    )}
                                </Button>
                            </form>
                        </Card>
                    </div>

                    {/* Info Section */}
                    <div className="space-y-8">
                        {/* Services */}
                        <div>
                            <h3 className="text-xl font-bold text-foreground dark:text-foreground mb-4">
                                With our services you can
                            </h3>
                            <div className="space-y-3">
                                {[
                                    'Improve usability of your product',
                                    'Engage users at a higher level and outperform your competition',
                                    'Reduce the onboarding time and improve sales',
                                    'Balance user needs with your business goal',
                                ].map((item, idx) => (
                                    <div key={idx} className="flex items-start gap-3">
                                        <div className="flex-shrink-0">
                                            <div className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/20 text-primary">
                                                <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
                                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                </svg>
                                            </div>
                                        </div>
                                        <p className="text-foreground/80 dark:text-foreground/80">{item}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Contact Info */}
                        <div className="space-y-4">
                            <h3 className="text-xl font-bold text-foreground dark:text-foreground mb-4">
                                You can also Contact Us via
                            </h3>
                            <div className="space-y-3">
                                <div className="flex items-center gap-3">
                                    <div className="flex-shrink-0">
                                        <Mail className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                    <a href="mailto:tech@nexusai.group" className="text-foreground hover:text-primary transition-colors font-medium">
                                        tech@nexusai.group
                                    </a>
                                </div>
                                {showPhoneSupport && (
                                    <>
                                        <div className="flex items-center gap-3">
                                            <div className="flex-shrink-0">
                                                <Phone className="h-5 w-5 text-muted-foreground" />
                                            </div>
                                            <a href="tel:(02)90377801" className="text-foreground hover:text-primary transition-colors font-medium">
                                                (02) 9037 7801
                                            </a>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <div className="flex-shrink-0">
                                                <Phone className="h-5 w-5 text-muted-foreground" />
                                            </div>
                                            <a href="tel:+61290377801" className="text-foreground hover:text-primary transition-colors font-medium">
                                                +61290377801
                                            </a>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Locations */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {[
                                {
                                    location: 'AUS',
                                    address: 'Level 16 1 Denison St\nNorth Sydney, NSW 2060',
                                },
                                // {
                                //     location: 'India',
                                //     address: 'Plot No 8-2-661/p/15ms\nBanjara Hills, Road No 10\nHyderabad, 500034',
                                // },
                            ].map((item, idx) => (
                                <div key={idx} className="p-4 rounded-lg border border-border dark:border-border bg-muted/30 dark:bg-muted/30">
                                    <div className="flex items-start gap-2 mb-2">
                                        <MapPin className="h-4 w-4 flex-shrink-0 mt-0.5" />
                                        <p className="font-semibold text-foreground dark:text-foreground">{item.location}</p>
                                    </div>
                                    <p className="text-sm text-foreground/70 dark:text-foreground/70 whitespace-pre-line">
                                        {item.address}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
