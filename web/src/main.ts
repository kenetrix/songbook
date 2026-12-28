import { mount } from 'svelte';
import App from './App.svelte';
import './lib/state/theme.svelte'; // Applies the stored theme before the first render.
import './app.css';

mount(App, { target: document.getElementById('app')! });
