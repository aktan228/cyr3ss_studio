import './styles.css';
import { socials } from './config/socials';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Application root #app is missing.');

app.innerHTML = `
  <main class="foundation">
    <p class="eyebrow">AI · Digital Products · Automation</p>
    <h1>CYR3S</h1>
    <p>Our universe is taking shape.</p>
    <p class="status">Development preview · Project foundation</p>
    <a href="${socials[0].url}" target="_blank" rel="noopener noreferrer">Contact on Instagram ↗</a>
  </main>
`;

