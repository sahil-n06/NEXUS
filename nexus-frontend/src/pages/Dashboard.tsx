// src/pages/Dashboard.tsx

import React from 'react';
import { useDashboard } from '@/hooks/useDashboard';
import { ChatVolumeLineChart } from '@/components/dashboard/ChatVolumeLineChart';
import { ChatTimelineChart } from '@/components/dashboard/ChatTimelineChart';
import { ModelUsagePieChart } from '@/components/dashboard/ModelUsagePieChart';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MessageSquare, TrendingUp, Clock, Sparkles, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

const Dashboard = () => {
  const { stats, isLoading } = useDashboard();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading dashboard...</div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-muted-foreground">No dashboard data available</div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gradient-to-br from-background via-background to-muted/20 overflow-y-auto custom-scrollbar">
      <div className="container max-w-7xl mx-auto py-6 px-4 space-y-8">

        <div className='flex justify-between'>
          {/* Header */}
          <div className="space-y-2">
            <h1 className="text-4xl font-bold text-balance">Your Dashboard</h1>
            <p className="text-lg text-muted-foreground">
              Track your conversations and AI model usage
            </p>
          </div>

          {/* Back Button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/chat')}
            className="mb-4"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Chat
          </Button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="relative overflow-hidden animate-fade-in hover:shadow-lg transition-shadow">
            <div
              className="absolute inset-0 opacity-10"
              style={{ background: 'linear-gradient(135deg, hsl(160 84% 39% / 0.1), hsl(160 84% 39% / 0.05))' }}
            />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Chats</CardTitle>
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalChats}</div>
              <p className="text-xs text-muted-foreground">
                +{stats.chatsThisMonth} this month
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden animate-fade-in hover:shadow-lg transition-shadow" style={{ animationDelay: '0.1s' }}>
            <div
              className="absolute inset-0 opacity-10"
              style={{ background: 'linear-gradient(135deg, hsl(243 75% 59% / 0.1), hsl(243 75% 59% / 0.05))' }}
            />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Favorite Model</CardTitle>
              <Sparkles className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.favoriteModel.name}</div>
              <p className="text-xs text-muted-foreground">
                {stats.favoriteModel.usage}% usage
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden animate-fade-in hover:shadow-lg transition-shadow" style={{ animationDelay: '0.2s' }}>
            <div
              className="absolute inset-0 opacity-10"
              style={{ background: 'linear-gradient(135deg, hsl(43 96% 51% / 0.1), hsl(43 96% 51% / 0.05))' }}
            />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.avgResponseTime}s</div>
              <p className="text-xs text-muted-foreground">
                -0.3s vs last week
              </p>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden animate-fade-in hover:shadow-lg transition-shadow" style={{ animationDelay: '0.3s' }}>
            <div
              className="absolute inset-0 opacity-10"
              style={{ background: 'linear-gradient(135deg, hsl(258 90% 66% / 0.1), hsl(258 90% 66% / 0.05))' }}
            />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">This Week</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.chatsThisWeek}</div>
              <p className="text-xs text-muted-foreground">
                +12% from last week
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="animate-fade-in" style={{ animationDelay: '0.4s' }}>
            <CardHeader>
              <CardTitle>Chat Volume</CardTitle>
              <CardDescription>Your conversation activity over the last 7 days</CardDescription>
            </CardHeader>
            <CardContent>
              <ChatVolumeLineChart data={stats.chatVolume} />
            </CardContent>
          </Card>

          <Card className="animate-fade-in" style={{ animationDelay: '0.5s' }}>
            <CardHeader>
              <CardTitle>Model Usage</CardTitle>
              <CardDescription>Distribution of AI models you've used</CardDescription>
            </CardHeader>
            <CardContent>
              <ModelUsagePieChart data={stats.modelUsage} />
            </CardContent>
          </Card>
        </div>

        {/* Timeline Chart - Full Width */}
        <Card className="animate-fade-in" style={{ animationDelay: '0.6s' }}>
          <CardHeader>
            <CardTitle>Chat Timeline</CardTitle>
            <CardDescription>Peak usage hours throughout the day</CardDescription>
          </CardHeader>
          <CardContent>
            <ChatTimelineChart data={stats.chatTimeline} />
          </CardContent>
        </Card>

        {/* Recent Conversations */}
        <Card className="animate-fade-in" style={{ animationDelay: '0.7s' }}>
          <CardHeader>
            <CardTitle>Recent Conversations</CardTitle>
            <CardDescription>Your latest chat sessions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.recentChats.map((chat) => (
                <div
                  key={chat.id}
                  className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
                >
                  <div className="space-y-1">
                    <p className="font-medium">{chat.title}</p>
                    <p className="text-sm text-muted-foreground">{chat.timestamp}</p>
                  </div>
                  <Badge variant="secondary">{chat.model}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
