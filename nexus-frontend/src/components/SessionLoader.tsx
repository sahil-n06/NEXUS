import React from 'react';
import { Loader2 } from 'lucide-react';

const SessionLoader: React.FC = () => {
  return (
    <div className="h-screen w-full flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="text-center space-y-4">
        <img 
          src="./Logos/Nexus-Square.png" 
          alt="Nexus" 
          className="w-20 h-20 mx-auto opacity-80" 
        />
        <div className="flex items-center gap-3 text-gray-600 dark:text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <p className="text-lg font-medium">Checking your session...</p>
        </div>
        <p className="text-sm text-gray-500">Please wait while we verify your authentication</p>
      </div>
    </div>
  );
};

export default SessionLoader;