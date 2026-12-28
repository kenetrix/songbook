import { mount } from 'svelte';
import App from './App.svelte';
import './lib/state/theme.svelte'; // Applies the stored theme before the first render.
import './app.css';

mount(App, { target: document.getElementById('app')! });

// Browsers offer service workers only over HTTPS and on localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // After loading, so that it does not slow down the start.
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.error(e));
  });
}
