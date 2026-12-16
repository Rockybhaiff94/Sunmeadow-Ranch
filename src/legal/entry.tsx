import React from 'react';
import { createRoot } from 'react-dom/client';
import { initWebAnalytics } from '../analytics';
import type { LegalPageKind } from './content';
import { LegalPage } from './LegalPage';
import './legal.css';

initWebAnalytics();

const metaKind = document
  .querySelector('meta[name="sunmeadow-legal-page"]')
  ?.getAttribute('content');

const kind: LegalPageKind =
  metaKind === 'terms' || metaKind === 'privacy' ? metaKind : 'combined';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LegalPage kind={kind} />
  </React.StrictMode>
);
