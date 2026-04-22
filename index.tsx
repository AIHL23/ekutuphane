
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerPushServiceWorker } from './services/pushNotificationService';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Root element bulunamadı");
}

void registerPushServiceWorker();

const root = createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
