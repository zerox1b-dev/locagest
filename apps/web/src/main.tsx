import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { SessaoProvider } from '@/lib/sessao';
import { iniciarModo } from '@/lib/modo';
import { iniciarTema } from '@/lib/tema';
import { SeloDesenvolvimento } from '@/componentes/SeloDesenvolvimento';
import { App } from './App';
import './index.css';

iniciarModo();
iniciarTema();

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessaoProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
        <Toaster position="top-right" />
        {import.meta.env.DEV && <SeloDesenvolvimento />}
      </SessaoProvider>
    </QueryClientProvider>
  </StrictMode>,
);
