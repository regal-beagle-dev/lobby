import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { start } from '../jamma/start';
import { router } from './router';
import './lobby.css';

// The lobby does what every game's jamma does on loading: it joins this device to the arcade
// and sends whatever the device is still holding.
start();

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root to draw the lobby in');
}

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
