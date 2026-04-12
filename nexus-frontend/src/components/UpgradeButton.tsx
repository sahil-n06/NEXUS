import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Crown, Loader2 } from 'lucide-react';
import { useSubscription } from '@/hooks/useSubscription';
import { PlanDetailsDialog } from '@/components/PlanDetailsDialog';

interface UpgradeButtonProps {
  variant?: 'default' | 'outline' | 'ghost';
  className?: string;
}
export default function UpgradeButton({ variant = 'default', className = '' }: UpgradeButtonProps) {
  return null;
}
