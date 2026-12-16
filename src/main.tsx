import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/zcool-kuaile/400.css';
import '@fontsource-variable/fredoka';
import '@fontsource-variable/noto-sans-sc';
import './styles/app.css';
import './auth/auth.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
