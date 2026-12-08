import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';

/** Site publicado (GitHub Pages) que o APK abre quando há internet — ver src/remote.ts. */
const { remoteUrl } = JSON.parse(readFileSync('update.config.json', 'utf8')) as { remoteUrl: string };
const host = remoteUrl ? new URL(remoteUrl).hostname : '';

const config: CapacitorConfig = {
  appId: 'br.simulador.cappo200',
  appName: 'Simulador CAPPO 200',
  webDir: 'dist',
  android: {
    backgroundColor: '#202124',
  },
  server: host ? { allowNavigation: [host] } : undefined,
};

export default config;
