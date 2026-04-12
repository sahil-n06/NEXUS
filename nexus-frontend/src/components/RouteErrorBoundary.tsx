import { useRouteError, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AlertTriangle, Home, ArrowLeft } from 'lucide-react';

export default function RouteErrorBoundary() {
  const error = useRouteError() as any;
  const navigate = useNavigate();

  console.error('Route Error:', error);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-orange-50 dark:from-gray-900 dark:to-gray-800 p-4">
      <Card className="w-full max-w-lg shadow-xl p-8">
        <div className="flex justify-center mb-6">
          <div className="bg-red-100 dark:bg-red-900/30 p-4 rounded-full">
            <AlertTriangle className="w-12 h-12 text-red-600 dark:text-red-400" />
          </div>
        </div>

        <div className="text-center space-y-4 mb-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Page Error
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            {error?.statusText || error?.message || 'An unexpected error occurred on this page'}
          </p>
        </div>

        {process.env.NODE_ENV === 'development' && error?.stack && (
          <div className="mb-6 p-4 bg-gray-100 dark:bg-gray-800 rounded-lg overflow-auto max-h-40">
            <pre className="text-xs text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
              {error.stack}
            </pre>
          </div>
        )}

        <div className="flex gap-3 justify-center">
          <Button
            onClick={() => navigate(-1)}
            variant="outline"
            size="lg"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Go Back
          </Button>

          <Button
            onClick={() => navigate('/')}
            className="bg-blue-600 hover:bg-blue-700"
            size="lg"
          >
            <Home className="w-4 h-4 mr-2" />
            Go Home
          </Button>
        </div>
      </Card>
    </div>
  );
}
