import React from 'react';
import ReactDOM from 'react-dom/client';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { App } from './App';
import { I18nProvider } from './i18n/translations';
import './index.css';

const manifestUrl = `${window.location.origin}/tonconnect-manifest.json`;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <TonConnectUIProvider manifestUrl={manifestUrl}>
      <I18nProvider>
        <App />
      </I18nProvider>
    </TonConnectUIProvider>
  </React.StrictMode>
);
