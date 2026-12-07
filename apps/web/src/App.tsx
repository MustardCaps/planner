import { Route, Routes } from 'react-router-dom';
import { AppRoutes } from '@/AppRoutes';
import { SessionGate } from '@/components/SessionGate';
import { OidcCallback } from '@/features/session/OidcCallback';

export function App() {
  return (
    <Routes>
      {/* The identity provider returns here before there is a session. */}
      <Route path="/auth/callback" element={<OidcCallback />} />
      <Route
        path="*"
        element={
          <SessionGate>
            <AppRoutes />
          </SessionGate>
        }
      />
    </Routes>
  );
}
