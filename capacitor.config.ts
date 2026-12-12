import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chuse.app',
  appName: 'chuse',
  webDir: 'dist',
  plugins: {
    SystemBars: {
      style: 'LIGHT',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
