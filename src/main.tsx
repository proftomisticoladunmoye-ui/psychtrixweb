import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './components/AuthProvider';
import App from './App.tsx';
// Chart.js registration is loaded on demand once a signed-in user opens the app
// (see App.tsx) so signed-out visitors — landing, guides, public survey — don't
// download the ~200 KB charts bundle on first paint.
import './index.css';
import { registerServiceWorker, initBackgroundSync } from './registerSW';
import { flushOutbox, pendingWriteCount } from './lib/supabase';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>
);

registerServiceWorker();
initBackgroundSync(flushOutbox, pendingWriteCount);
