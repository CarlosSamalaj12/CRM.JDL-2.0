import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout/MainLayout';
import { SupportModule } from '../modules/shared/GenericModule';
import SafeRoute from '../components/SafeRoute';
import ProtectedRoute from '../modules/informes/components/ProtectedRoute';
import Kanban from '../modules/informes/pages/Kanban';
import ReportsLayout from '../modules/informes/components/ReportsLayout';
import { CrmProtectedRoute, RoleRoute, HomeRedirect } from './RouteGuards';

const Login = lazy(() => import('../modules/auth/Login'));
const Calendar = lazy(() => import('../modules/calendar/Calendar'));
const CustomersModule = lazy(() => import('../modules/customers/CustomersModule'));
const ReportsModule = lazy(() => import('../modules/reports/ReportsModule'));
const SearchModule = lazy(() => import('../modules/search/SearchModule'));
const PosiblesVentasModule = lazy(() => import('../modules/posiblesVentas/PosiblesVentasModule'));
const HabitacionesModule = lazy(() => import('../modules/habitaciones/HabitacionesModule'));
const SettingsMain = lazy(() => import('../modules/settings/SettingsMain'));
const Catalog = lazy(() => import('../modules/informes/pages/Catalog'));
const ConstructorInforme = lazy(() => import('../modules/informes/pages/ConstructorInforme'));
const InformeCreator = lazy(() => import('../modules/informes/pages/InformeCreator'));
const InformeView = lazy(() => import('../modules/informes/pages/InformeView'));
const Configuracion = lazy(() => import('../modules/informes/pages/Configuracion'));
const Dashboard = lazy(() => import('../modules/informes/pages/Dashboard'));
const PublicChecklistPage = lazy(() => import('../modules/checklist/PublicChecklistPage'));
const AutorizacionesModule = lazy(() => import('../modules/autorizaciones/AutorizacionesModule'));

/**
 * Mapa centralizado de rutas del CRM, módulo de informes y rutas públicas.
 */
export default function AppRoutes() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/login" element={<SafeRoute><Login /></SafeRoute>} />

        {/* Ruta pública para evaluación de checklist sin login */}
        <Route path="/checklist-public/:token" element={<PublicChecklistPage />} />

        <Route element={<ReportsLayout />}>
          <Route path="/informes" element={<ProtectedRoute><SafeRoute><Dashboard /></SafeRoute></ProtectedRoute>} />
          <Route path="/kanban" element={<ProtectedRoute><SafeRoute><Kanban /></SafeRoute></ProtectedRoute>} />
          <Route path="/catalog" element={<ProtectedRoute allowedRoles={['Admin', 'Vendedor', 'FrontOffice', 'Eventos']}><SafeRoute><Catalog /></SafeRoute></ProtectedRoute>} />
          <Route path="/informe/pos/:id_ocupacion" element={<ProtectedRoute allowedRoles={['Admin', 'Vendedor', 'FrontOffice']}><SafeRoute><ConstructorInforme /></SafeRoute></ProtectedRoute>} />
          <Route path="/informe/create/:id_ocupacion" element={<ProtectedRoute allowedRoles={['Admin', 'Vendedor', 'FrontOffice']}><SafeRoute><InformeCreator /></SafeRoute></ProtectedRoute>} />
          <Route path="/informe/:id" element={<ProtectedRoute allowedRoles={['Admin', 'Vendedor', 'FrontOffice', 'Eventos', 'Coordinador']}><SafeRoute><InformeView /></SafeRoute></ProtectedRoute>} />
          <Route path="/config" element={<ProtectedRoute allowedRoles={['Admin', 'Vendedor', 'FrontOffice', 'Eventos']}><SafeRoute><Configuracion /></SafeRoute></ProtectedRoute>} />
        </Route>

        <Route path="/" element={<CrmProtectedRoute><MainLayout /></CrmProtectedRoute>}>
          <Route index element={<HomeRedirect />} />
          <Route path="calendar" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><Calendar /></SafeRoute></RoleRoute>} />
          <Route path="nueva-reserva" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><Calendar /></SafeRoute></RoleRoute>} />
          <Route path="reserva/:id" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><Calendar /></SafeRoute></RoleRoute>} />
          <Route path="customers" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><CustomersModule /></SafeRoute></RoleRoute>} />
          <Route path="reports" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><ReportsModule /></SafeRoute></RoleRoute>} />
          <Route path="settings" element={<RoleRoute roles={['admin']}><SafeRoute><SettingsMain /></SafeRoute></RoleRoute>} />
          <Route path="support" element={<SupportModule />} />
          <Route path="search" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><SearchModule /></SafeRoute></RoleRoute>} />
          <Route path="posibles-ventas" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><PosiblesVentasModule /></SafeRoute></RoleRoute>} />
          <Route path="habitaciones" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista']}><SafeRoute><HabitacionesModule /></SafeRoute></RoleRoute>} />
          <Route path="autorizaciones" element={<RoleRoute roles={['admin', 'vendedor', 'recepcionista', 'eventos', 'coordinador']}><SafeRoute><AutorizacionesModule /></SafeRoute></RoleRoute>} />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
