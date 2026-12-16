import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { PrivateGatePage } from './pages/PrivateGatePage';
import { BrassCompassBadge } from './components/vintage/BrassCompassBadge';

// Route-level code splitting so Mie's mobile bundle never downloads GM Admin code
const GmLoginPage = lazy(() =>
  import('./pages/GmLoginPage').then((m) => ({ default: m.GmLoginPage }))
);
const PlayerExpeditionPage = lazy(() =>
  import('./pages/PlayerExpeditionPage').then((m) => ({
    default: m.PlayerExpeditionPage,
  }))
);
const ChapterPlayPage = lazy(() =>
  import('./pages/ChapterPlayPage').then((m) => ({
    default: m.ChapterPlayPage,
  }))
);
const GameMasterDashboardPage = lazy(() =>
  import('./pages/GameMasterDashboardPage').then((m) => ({
    default: m.GameMasterDashboardPage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center bg-[#061017]">
      <BrassCompassBadge size="md" bearing={28} />
      <p className="mt-5 font-display text-xl tracking-[0.14em] uppercase text-[#e3c178]">
        Charting Course…
      </p>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Public Private Access Gates */}
              <Route path="/" element={<PrivateGatePage />} />
              <Route path="/hunt/:slug" element={<PrivateGatePage />} />
              <Route path="/gm/login" element={<GmLoginPage />} />

              {/* Role-Protected Player Experience (Mie) */}
              <Route
                path="/expedition"
                element={
                  <ProtectedRoute requiredRole="player">
                    <PlayerExpeditionPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/expedition/chapter/:chapterNumber"
                element={
                  <ProtectedRoute requiredRole="player">
                    <ChapterPlayPage />
                  </ProtectedRoute>
                }
              />

              {/* Role-Protected Content Studio & Admin */}
              <Route
                path="/gm"
                element={
                  <ProtectedRoute requiredRole="game_master">
                    <GameMasterDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/gm/content"
                element={
                  <ProtectedRoute requiredRole="game_master">
                    <GameMasterDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Safe Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
}
