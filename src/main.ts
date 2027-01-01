import { ChalkForgeApp } from './app/ChalkForgeApp.ts';

const mount = document.getElementById('app');
if (mount) {
  const app = new ChalkForgeApp(mount);
  app.init();
}
