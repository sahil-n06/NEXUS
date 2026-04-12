// src/components/profile/AvatarUploader.tsx

import React, { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Camera, Upload, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface AvatarUploaderProps {
  currentAvatar?: string;
  userName?: string;
  onAvatarChange?: (avatarPath: string) => void;
}

export const AvatarUploader: React.FC<AvatarUploaderProps> = ({ currentAvatar, userName, onAvatarChange }) => {
  const [preview, setPreview] = useState<string | undefined>(currentAvatar);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB');
      return;
    }

    setIsUploading(true);

    try {
      // Read file as base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        setPreview(base64String);

        // Save to Electron storage
        if ((window as any).electronAPI) {
          const result = await (window as any).electronAPI.profile.updateAvatar(base64String);
          if (result.success) {
            toast.success('Avatar updated successfully!');
            onAvatarChange?.(base64String);
          } else {
            toast.error('Failed to update avatar');
          }
        }
        setIsUploading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('[AvatarUploader] Error:', error);
      toast.error('Failed to upload avatar');
      setIsUploading(false);
    }
  };

  // ✅ New function to delete avatar
  const handleDeleteAvatar = async () => {
    try {
      setIsUploading(true);
      
      // Delete avatar via IPC
      if ((window as any).electronAPI) {
        const result = await (window as any).electronAPI.profile.deleteAvatar();
        if (result.success) {
          setPreview(undefined); // Clear preview
          toast.success('Avatar deleted successfully!');
          onAvatarChange?.(undefined as any); // Notify parent
        } else {
          toast.error('Failed to delete avatar');
        }
      }
    } catch (error) {
      console.error('[AvatarUploader] Delete error:', error);
      toast.error('Failed to delete avatar');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative group">
        <Avatar className="h-32 w-32 border-4 border-border shadow-lg transition-all group-hover:scale-105">
          <AvatarImage src={preview} alt="Profile avatar" />
          <AvatarFallback className="text-4xl font-bold bg-primary/10 text-primary">
            {userName?.[0]?.toUpperCase() || '?'}
          </AvatarFallback>
        </Avatar>

        {/* Upload overlay */}
        <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
          <Camera className="h-8 w-8 text-white" />
        </div>

        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/70">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-white" />
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-2">
        <input
          type="file"
          id="avatar-upload"
          className="hidden"
          accept="image/*"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => document.getElementById('avatar-upload')?.click()}
          disabled={isUploading}
        >
          <Upload className="mr-2 h-4 w-4" />
          {isUploading ? 'Uploading...' : 'Change Avatar'}
        </Button>
        
        {/* ✅ Show delete button only when avatar exists */}
        {preview && (
          <Button
            variant="destructive"
            size="sm"
            onClick={handleDeleteAvatar}
            disabled={isUploading}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            {isUploading ? 'Deleting...' : 'Delete Avatar'}
          </Button>
        )}
        
        <p className="text-xs text-muted-foreground text-center">
          JPG, PNG or GIF • Max 5MB
        </p>
      </div>
    </div>
  );
};
