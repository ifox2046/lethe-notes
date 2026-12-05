import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lethenotes.mobile',
  appName: '忘川笔记',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true,
  },
  android: {
    backgroundColor: '#f6f2e9',
    allowMixedContent: true,
  },
  plugins: {
    CapacitorHttp: {
      // Routes fetch() through native Android OkHttp so BYOK LLM & LAN Ollama calls bypass WebView CORS
      enabled: true,
    },
  },
};

export default config;
