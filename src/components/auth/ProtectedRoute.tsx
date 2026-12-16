import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import type { UserRole } from '../../types/database';
import { BrassCompassBadge } from '../vintage/BrassCompassBadge';

interface ProtectedRouteProps {
  requiredRole: UserRole;
  children: ReactNode;
}

export function ProtectedRoute({ requiredRole, children }: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading || (user && !profile)) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center">
        <BrassCompassBadge size="md" bearing={45} />
        <p className="mt-5 font-display text-xl tracking-[0.14em] uppercase text-[#e2c27a]">
          Verifying Wax Seal
        </p>
        <p className="mt-2 text-sm text-[#f4ebda]/70 italic">
          Synchronizing credentials with the archive…
        </p>
      </div>
    );
  }

  if (!user || !profile) {
    const redirectTo = requiredRole === 'game_master' ? '/gm/login' : '/';
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (profile.role !== requiredRole) {
    const fallback = profile.role === 'game_master' ? '/gm' : '/expedition';
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
