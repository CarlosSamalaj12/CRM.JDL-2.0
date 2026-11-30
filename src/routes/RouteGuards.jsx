import React from 'react';
import { Navigate } from 'react-router-dom';
import authService from '../services/authService';

/**
 * Determina la ruta inicial según el rol del usuario autenticado.
 */
function getHomePath(user) {
  if (!user) return '/login';
  const role = String(user.rol || user.role || '').trim().toLowerCase();
  if (['admin', 'vendedor', 'recepcionista', 'frontoffice', 'front_office'].includes(role)) {
    return '/calendar';
  }
  if (['eventos', 'coordinador'].includes(role)) {
    return '/kanban';
  }
  return '/kanban';
}

export function CrmProtectedRoute({ children }) {
  const user = authService.getCurrentUser();
  return user ? children : <Navigate to="/login" replace />;
}

export function RoleRoute({ children, roles }) {
  const user = authService.getCurrentUser();
  if (!user) return <Navigate to="/login" replace />;
  const userRole = String(user.role || '').trim().toLowerCase();
  const normalizedRoles = (roles || []).map((r) => String(r).trim().toLowerCase());
  if (normalizedRoles.includes('recepcionista')) {
    if (!normalizedRoles.includes('frontoffice')) normalizedRoles.push('frontoffice');
    if (!normalizedRoles.includes('front_office')) normalizedRoles.push('front_office');
  }
  if (!normalizedRoles.includes(userRole)) return <Navigate to={getHomePath(user)} replace />;
  return children;
}

export function HomeRedirect() {
  const user = authService.getCurrentUser();
  return <Navigate to={getHomePath(user)} replace />;
}
