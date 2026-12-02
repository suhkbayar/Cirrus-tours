import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import App from './App';
import AuthProvider from './components/AuthProvider';
import './index.css';

// A data router, because `useBlocker` (the "unsaved changes" prompt) does not work under <BrowserRouter>.
// One splat route renders the whole app, so the <Routes> in App.tsx keep working unchanged.
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <>
        <AuthProvider>
          <App />
        </AuthProvider>
        <Toaster richColors />
      </>
    ),
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
