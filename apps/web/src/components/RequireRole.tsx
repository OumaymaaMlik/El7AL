import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore, type UserRole } from '../store/useAuthStore';

/** Each role's own first page. */
export const homeOf = (role: UserRole) =>
  role === 'ADMIN' ? '/dashboard_admin' : role === 'PROVIDER' ? '/provider/home' : '/client/home';

/** Shows the page only to a signed-in account of this role; anyone else is sent where they belong. */
export const RequireRole: React.FC<{ role: UserRole; children: React.ReactElement }> = ({ role, children }) => {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  if (!user || !token) return <Navigate to={role === 'ADMIN' ? '/admin' : '/login'} replace />;
  if (user.role !== role) return <Navigate to={homeOf(user.role)} replace />;
  return children;
};
