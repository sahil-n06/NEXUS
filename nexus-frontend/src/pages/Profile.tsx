// src/pages/Profile.tsx

import React, { useState, useEffect } from 'react';
import { useProfile } from '@/hooks/useProfile';
import { useToast } from '@/hooks/use-toast';
import { AvatarUploader } from '@/components/profile/AvatarUploader';
import { ProfileEditor } from '@/components/profile/ProfileEditor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Info, Brain, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const Profile = () => {
    const { profile, isLoading, updateProfile, refreshProfile } = useProfile();
    const { toast } = useToast();
    const navigate = useNavigate();

    const [userMemory, setUserMemory] = useState<any>(null);
    const [clearingMemory, setClearingMemory] = useState(false);

    useEffect(() => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.profile?.getUserMemory) {
            electronAPI.profile.getUserMemory().then((result: any) => {
                if (result?.success && result.data) setUserMemory(result.data);
            }).catch(() => {});
        }
    }, []);

    const handleClearMemory = async () => {
        const electronAPI = (window as any).electronAPI;
        if (!electronAPI?.profile?.clearUserMemory) return;
        setClearingMemory(true);
        try {
            const result = await electronAPI.profile.clearUserMemory();
            if (result?.success) {
                setUserMemory(null);
                toast({ title: 'AI Memory Cleared', description: 'Nexus will start building fresh context from your next conversation.' });
            }
        } catch {
            toast({ title: 'Failed to clear memory', variant: 'destructive' });
        } finally {
            setClearingMemory(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="animate-pulse text-muted-foreground">Loading profile...</div>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-muted-foreground">No profile data available</div>
            </div>
        );
    }

    // ✅ Handle avatar change with automatic refresh
    const handleAvatarChange = async (avatar: any) => {
        await updateProfile({ avatar });
        // Refresh profile to ensure all data is synced
        if (refreshProfile) {
            await refreshProfile();
        }
    };

    // ✅ Handle back navigation with refreshing profile data
    const handleBackToChat = async () => {
        if (refreshProfile) {
            await refreshProfile();
        }
        navigate('/chat');
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="animate-pulse text-muted-foreground">Loading profile...</div>
            </div>
        );
    }

    if (!profile) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-muted-foreground">No profile data available</div>
            </div>
        );
    }

    return (
        <div className="h-screen bg-gradient-to-br from-background via-background to-muted/20 overflow-y-auto custom-scrollbar">
            <div className="container max-w-5xl mx-auto py-12 px-4 space-y-8">

                {/* Header with Avatar */}
                <div className="flex flex-col md:flex-row gap-8 items-start">
                    <div className="flex-shrink-0">
                        <AvatarUploader
                            currentAvatar={profile.avatar}
                            userName={profile.name}
                            onAvatarChange={handleAvatarChange}
                        />
                    </div>

                    <div className="flex-1 space-y-4">
                        <div>
                            <h1 className="text-4xl font-bold text-balance">{profile.name}</h1>
                            <p className="text-lg text-muted-foreground mt-2">{profile.email}</p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary" className="text-sm">
                                Member since {new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                            </Badge>
                            <Badge
                                variant="outline"
                                className="text-sm"
                                style={{
                                    borderColor: 'hsl(var(--primary))',
                                    color: 'hsl(var(--primary))'
                                }}
                            >
                                {profile.totalChats} Conversations
                            </Badge>
                        </div>
                    </div>

                    {/* Back Button */}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleBackToChat}
                        className="mb-4"
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Chat
                    </Button>
                </div>

                {/* Tabs Section */}
                <Tabs defaultValue="profile" className="w-full">
                    <TabsList className="grid w-full max-w-md grid-cols-2">
                        <TabsTrigger value="profile">Profile Settings</TabsTrigger>
                        <TabsTrigger value="preferences">Preferences</TabsTrigger>
                        {/* <TabsTrigger value="preferences">Preferences</TabsTrigger> */}
                    </TabsList>

                    <TabsContent value="profile" className="mt-6 space-y-6">
                        <Card className="animate-fade-in">
                            <CardHeader>
                                <CardTitle>Personal Information</CardTitle>
                                <CardDescription>
                                    Update your personal details and profile information
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <ProfileEditor
                                    profile={profile}
                                    onSave={async (data) => {
                                        await updateProfile(data);
                                    }}
                                />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="preferences" className="mt-6 space-y-6">

                        {/* Context Window Settings Card */}
                        <Card className="animate-fade-in">
                            <CardHeader>
                                <CardTitle>Context Window Settings</CardTitle>
                                <CardDescription>
                                    Control how many previous messages AI models can see
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* Mode Selector */}
                                <div className="flex items-center justify-between py-4 border-b">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="context-mode">Context Mode</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Choose automatic or manual control
                                        </p>
                                    </div>
                                    <Select 
                                        value={profile.preferences.contextWindow.mode} 
                                        onValueChange={(value: 'smart' | 'custom') => {
                                            updateProfile({
                                                preferences: {
                                                  ...profile.preferences,
                                                  contextWindow: { ...profile.preferences.contextWindow, mode: value }
                                                }
                                            });
                                        }}
                                    >
                                        <SelectTrigger className="w-auto min-w-fit">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="smart">Smart (Recommended)</SelectItem>
                                            <SelectItem value="custom">Custom</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Custom Controls - Only show when mode is custom */}
                                {profile.preferences.contextWindow.mode === 'custom' && (
                                    <div className="space-y-6 animate-in fade-in duration-300">
                                        {/* Offline Models (Ollama) */}
                                        <div className="space-y-4 p-4 rounded-lg bg-muted/30 border border-border">
                                            <div className="flex items-start gap-2">
                                                <div className="w-3 h-3 rounded-full bg-green-500 mt-1 flex-shrink-0" />
                                                <div className="flex-1">
                                                    <Label className="text-base font-semibold">Offline Models (Ollama)</Label>
                                                    <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
                                                        <Info className="w-3 h-3" />
                                                        Uses local resources only
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <Label className="text-sm text-muted-foreground">Messages kept</Label>
                                                    <span className="text-sm font-semibold">{profile.preferences.contextWindow.ollamaContextWindow.messagesSize}</span>
                                                </div>
                                                <Slider
                                                    value={[profile.preferences.contextWindow.ollamaContextWindow.messagesSize]}
                                                    onValueChange={(value) => {
                                                        updateProfile({
                                                            preferences: {
                                                              ...profile.preferences,
                                                              contextWindow: {
                                                                ...profile.preferences.contextWindow,
                                                                ollamaContextWindow: { messagesSize: value[0] }
                                                              }
                                                            }
                                                        });
                                                    }}
                                                    min={4}
                                                    max={20}
                                                    step={1}
                                                    className="w-full"
                                                />
                                                <div className="flex justify-between text-xs text-muted-foreground">
                                                    <span>Min: 4</span>
                                                    <span>Max: 20</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Online Models (API) */}
                                        <div className="space-y-4 p-4 rounded-lg bg-muted/30 border border-border">
                                            <div className="flex items-start gap-2">
                                                <div className="w-3 h-3 rounded-full bg-blue-500 mt-1 flex-shrink-0" />
                                                <div className="flex-1">
                                                    <Label className="text-base font-semibold">Online Models (API)</Label>
                                                    <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
                                                        <Info className="w-3 h-3" />
                                                        Affects API cost & speed
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <Label className="text-sm text-muted-foreground">Messages kept</Label>
                                                    <span className="text-sm font-semibold">{profile.preferences.contextWindow.apiContextWindow.messagesSize}</span>
                                                </div>
                                                <Slider
                                                    value={[profile.preferences.contextWindow.apiContextWindow.messagesSize]}
                                                    onValueChange={(value) => {
                                                        updateProfile({
                                                            preferences: {
                                                              ...profile.preferences,
                                                              contextWindow: {
                                                                ...profile.preferences.contextWindow,
                                                                apiContextWindow: { messagesSize: value[0] }
                                                              }
                                                            }
                                                        });
                                                    }}
                                                    min={4}
                                                    max={10}
                                                    step={1}
                                                    className="w-full"
                                                />
                                                <div className="flex justify-between text-xs text-muted-foreground">
                                                    <span>Min: 4</span>
                                                    <span>Max: 10</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Save Button */}
                                        <Button 
                                            onClick={() => {
                                                updateProfile({
                                                    preferences: {
                                                      ...profile.preferences,
                                                      contextWindow: profile.preferences.contextWindow
                                                    }
                                                });
                                            }}
                                            className="w-full mt-4"
                                        >
                                            Save Settings
                                        </Button>
                                    </div>
                                )}

                                {/* Smart Mode Info */}
                                {profile.preferences.contextWindow.mode === 'smart' && (
                                    <div className="p-4 rounded-lg bg-primary/10 border border-primary/20 animate-in fade-in duration-300">
                                        <p className="text-sm text-muted-foreground">
                                            <span className="font-semibold text-foreground">Smart mode</span> automatically manages context based on model type and conversation length.
                                            Switch to Custom for manual control.
                                        </p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* AI Behavior Settings */}
                        <Card className="animate-fade-in">
                            <CardHeader>
                                <CardTitle>AI Behavior</CardTitle>
                                <CardDescription>
                                    Configure how AI models process and respond to conversations
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* System Prompt Enable/Disable */}
                                <div className="flex items-center justify-between py-4 border-b">
                                    <div className="space-y-0.5 flex-1">
                                        <Label htmlFor="system-prompt-enabled">System Prompt</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Provide instructions to AI for using conversation history
                                        </p>
                                    </div>
                                    <Switch
                                        id="system-prompt-enabled"
                                        checked={profile.preferences.systemPrompt.enabled}
                                        onCheckedChange={(checked) => {
                                            updateProfile({
                                                preferences: {
                                                  ...profile.preferences,
                                                  systemPrompt: { 
                                                    ...profile.preferences.systemPrompt, 
                                                    enabled: checked 
                                                  }
                                                }
                                            });
                                            toast({
                                                title: checked ? '✓ Enabled' : '✓ Disabled',
                                                description: `System Prompt has been ${checked ? 'enabled' : 'disabled'}.`,
                                            });
                                        }}
                                    />
                                </div>

                                {/* System Prompt Content */}
                                {profile.preferences.systemPrompt.enabled && (
                                    <div className="space-y-3 animate-in fade-in duration-300">
                                        <Label htmlFor="system-prompt-content">System Prompt Content</Label>
                                        <p className="text-xs text-muted-foreground">
                                            This prompt instructs the AI how to use conversation history. It's sent with every message but not stored in chat history.
                                        </p>
                                        <Textarea
                                            id="system-prompt-content"
                                            value={profile.preferences.systemPrompt.content}
                                            onChange={(e) => {
                                                // Prevent empty content
                                                const newContent = e.target.value;
                                                if (newContent.trim().length === 0) {
                                                    return; // Don't allow empty
                                                }
                                                updateProfile({
                                                    preferences: {
                                                      ...profile.preferences,
                                                      systemPrompt: { 
                                                        ...profile.preferences.systemPrompt, 
                                                        content: newContent 
                                                      }
                                                    }
                                                });
                                            }}
                                            rows={8}
                                            className="resize-none font-mono text-sm"
                                            placeholder="Enter system prompt..."
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            💡 Tip: Instruct the AI to check conversation history when users ask about previous messages.
                                        </p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* App Preferences */}
                        <Card className="animate-fade-in">
                            <CardHeader>
                                <CardTitle>App Preferences</CardTitle>
                                <CardDescription>
                                    Customize your experience and notification settings
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="flex items-center justify-between py-4 border-b">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="theme">Theme</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Choose your preferred theme
                                        </p>
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                        {profile.preferences.ui.theme}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between py-4 border-b">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="email-notifications">Email Notifications</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Receive updates via email
                                        </p>
                                    </div>
                                    <Switch
                                        id="email-notifications"
                                        checked={profile.preferences.notifications.emailNotifications}
                                        onCheckedChange={(checked) => {
                                            updateProfile({
                                                preferences: {
                                                  ...profile.preferences,
                                                  notifications: { ...profile.preferences.notifications, emailNotifications: checked }
                                                }
                                            });
                                            toast({
                                                title: checked ? '✓ Enabled' : '✓ Disabled',
                                                description: `Email Notifications have been ${checked ? 'enabled' : 'disabled'}.`,
                                            });
                                        }}
                                    />
                                </div>

                                {/* <div className="flex items-center justify-between py-4 border-b">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="sound-effects">Sound Effects</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Play sounds for notifications
                                        </p>
                                    </div>
                                    <Switch
                                        id="sound-effects"
                                        checked={profile.preferences.ui.soundEffects}
                                        onCheckedChange={(checked) => {
                                            updateProfile({
                                                preferences: {
                                                  ...profile.preferences,
                                                  ui: { ...profile.preferences.ui, soundEffects: checked }
                                                }
                                            });
                                            toast({
                                                title: checked ? '✓ Enabled' : '✓ Disabled',
                                                description: `Sound Effects have been ${checked ? 'enabled' : 'disabled'}.`,
                                            });
                                        }}
                                    />
                                </div> */}

                                {/* <div className="flex items-center justify-between py-4">
                                    <div className="space-y-0.5">
                                        <Label htmlFor="compact-mode">Compact Mode</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Use a more condensed layout
                                        </p>
                                    </div>
                                    <Switch
                                        id="compact-mode"
                                        checked={profile.preferences.ui.compactMode}
                                        onCheckedChange={(checked) => {
                                            updateProfile({
                                                preferences: {
                                                  ...profile.preferences,
                                                  ui: { ...profile.preferences.ui, compactMode: checked }
                                                }
                                            });
                                            toast({
                                                title: checked ? '✓ Enabled' : '✓ Disabled',
                                                description: `Compact Mode has been ${checked ? 'enabled' : 'disabled'}.`,
                                            });
                                        }}
                                    />
                                </div> */}
                            </CardContent>
                        </Card>


                        {/* AI Memory Card */}
                        <Card className="animate-fade-in">
                            <CardHeader>
                                <div className="flex items-center gap-2">
                                    <Brain className="h-5 w-5 text-primary" />
                                    <CardTitle>AI Memory</CardTitle>
                                </div>
                                <CardDescription>
                                    Nexus learns about you across conversations and model switches. This context is automatically injected into every session so models always know who you are.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {!userMemory || userMemory.conversation_count === 0 ? (
                                    <div className="rounded-lg border border-dashed p-6 text-center space-y-2">
                                        <p className="text-sm text-muted-foreground">No memory built yet.</p>
                                        <p className="text-xs text-muted-foreground">Start chatting — Nexus will learn your skills, projects, and preferences automatically.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {userMemory.summary && (
                                            <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                                                {userMemory.summary}
                                            </div>
                                        )}

                                        {userMemory.skills && Object.keys(userMemory.skills).length > 0 && (
                                            <div className="space-y-1">
                                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Known Skills</Label>
                                                <div className="flex flex-wrap gap-1.5 mt-1">
                                                    {Object.entries(userMemory.skills as Record<string, number>)
                                                        .sort((a, b) => b[1] - a[1])
                                                        .slice(0, 12)
                                                        .map(([skill]) => (
                                                            <Badge key={skill} variant="secondary" className="text-xs">{skill}</Badge>
                                                        ))}
                                                </div>
                                            </div>
                                        )}

                                        {userMemory.recent_goals?.length > 0 && (
                                            <div className="space-y-1">
                                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Active Projects</Label>
                                                <ul className="mt-1 space-y-1">
                                                    {userMemory.recent_goals.slice(0, 4).map((goal: string, i: number) => (
                                                        <li key={i} className="text-sm text-muted-foreground pl-2 border-l-2 border-primary/30">{goal}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {userMemory.domains?.length > 0 && (
                                            <div className="space-y-1">
                                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Domains</Label>
                                                <div className="flex flex-wrap gap-1.5 mt-1">
                                                    {userMemory.domains.map((d: string) => (
                                                        <Badge key={d} variant="outline" className="text-xs">{d}</Badge>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <p className="text-xs text-muted-foreground pt-2 border-t">
                                            Built from {userMemory.conversation_count} conversation{userMemory.conversation_count !== 1 ? 's' : ''} · Last updated {new Date(userMemory.last_updated).toLocaleDateString()}
                                        </p>
                                    </div>
                                )}

                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-destructive hover:text-destructive gap-2"
                                    onClick={handleClearMemory}
                                    disabled={clearingMemory || !userMemory}
                                >
                                    <Trash2 className="h-4 w-4" />
                                    {clearingMemory ? 'Clearing...' : 'Clear AI Memory'}
                                </Button>
                            </CardContent>
                        </Card>

                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
};

export default Profile;
