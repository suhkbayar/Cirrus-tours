import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { NuqsAdapter } from 'nuqs/adapters/react-router/v7';
import { Toaster } from 'sonner';
import App from './App';
import { CatalogProvider } from './catalog';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <NuqsAdapter>
        <CatalogProvider>
          <App />
          <Toaster richColors />
        </CatalogProvider>
      </NuqsAdapter>
    </BrowserRouter>
  </StrictMode>,
);
