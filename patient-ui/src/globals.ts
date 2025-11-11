import { Buffer } from 'buffer';

globalThis.process = {
  env: {
    NODE_ENV: import.meta.env.MODE,
  },
} as unknown as NodeJS.Process;

globalThis.Buffer = Buffer;
