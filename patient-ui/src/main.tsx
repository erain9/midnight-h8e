import './globals';

import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { NetworkId, setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import '@midnight-ntwrk/dapp-connector-api';
import * as pino from 'pino';

import App from './App';
import { theme } from './config/theme';
import { DeployedPatientProvider } from './contexts/DeployedPatientContext';

const networkId = import.meta.env.VITE_NETWORK_ID as NetworkId;
setNetworkId(networkId);

const logger = pino.pino({
  level: (import.meta.env.VITE_LOGGING_LEVEL as string) ?? 'info',
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CssBaseline />
    <ThemeProvider theme={theme}>
      <DeployedPatientProvider logger={logger} networkId={networkId}>
        <App />
      </DeployedPatientProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
