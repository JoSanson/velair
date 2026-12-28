import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/global.css';
import { installWindowDrag } from '../lib/windowDrag';
import { LittleApp } from './LittleApp';

installWindowDrag();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <LittleApp />
    </StrictMode>,
  );
}
