import { defineConfig, devices } from '@playwright/test';

// Os testes e2e abrem o HTML único (dist-single) direto do disco, como o usuário fará com duplo clique.
// Rode `npm run build:single` antes (o script test:e2e já faz isso).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { trace: 'off', viewport: { width: 1400, height: 900 } },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1400, height: 900 } } },
    {
      name: 'celular',
      use: { ...devices['Pixel 5'], viewport: { width: 390, height: 780 } },
      grep: /@mobile/,
    },
  ],
});
