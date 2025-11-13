import React, { useCallback, useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import WalletIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ErrorIcon from '@mui/icons-material/ErrorOutline';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutline';
import HourglassBottomIcon from '@mui/icons-material/HourglassBottomOutlined';
import { useDeployedPatientContext, useObservable } from '../../hooks';
import { type WalletConnectionState } from '../../contexts/BrowserDeployedPatientManager';

const statusIcon = (state: WalletConnectionState): ReactNode => {
  switch (state.status) {
    case 'idle':
      return <WalletIcon color="primary" />;
    case 'connecting':
      return <HourglassBottomIcon color="warning" />;
    case 'connected':
      return <CheckCircleIcon color="success" />;
    case 'error':
      return <ErrorIcon color="error" />;
    default:
      return <WalletIcon color="primary" />;
  }
};

const statusLabel = (state: WalletConnectionState): string => {
  switch (state.status) {
    case 'idle':
      return 'Wallet connection required';
    case 'connecting':
      return 'Connecting to Midnight Lace wallet...';
    case 'connected':
      return 'Wallet connected';
    case 'error':
      return 'Wallet connection failed';
    default:
      return 'Wallet status unknown';
  }
};

export const WalletConnectionCard: React.FC = () => {
  const provider = useDeployedPatientContext();
  const walletState =
    useObservable(provider.walletConnectionState$, {
      status: 'idle',
    } satisfies WalletConnectionState) ?? ({ status: 'idle' } as WalletConnectionState);
  const [errorMessage, setErrorMessage] = useState<string>();

  const onConnect = useCallback(async () => {
    setErrorMessage(undefined);
    try {
      await provider.connectWallet();
    } catch (error: unknown) {
      const err = error instanceof Error ? error : new Error(String(error));
      setErrorMessage(err.message);
    }
  }, [provider]);

  const isConnecting = walletState.status === 'connecting';
  const isConnected = walletState.status === 'connected';

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardHeader
        title="Wallet Connection"
        titleTypographyProps={{ variant: 'h6', color: 'primary.main', fontWeight: 500 }}
        subheader="Authenticate with your Midnight Lace wallet to interact with the patient records contract."
        subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
      />
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} alignItems="center">
            {statusIcon(walletState)}
            <Typography variant="body1" color="primary.light">
              {statusLabel(walletState)}
            </Typography>
          </Stack>
          {walletState.status === 'connected' && (
            <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>
              Coin public key:&nbsp;
              <Typography component="span" variant="body2" color="primary.light">
                {walletState.coinPublicKey || 'Unknown'}
              </Typography>
            </Typography>
          )}
          {walletState.status === 'error' && !errorMessage && walletState.error && (
            <Alert severity="error" variant="outlined">
              {walletState.error.message}
            </Alert>
          )}
          {errorMessage && (
            <Alert severity="error" variant="outlined">
              {errorMessage}
            </Alert>
          )}
          <Button
            variant="contained"
            color="primary"
            onClick={onConnect}
            startIcon={!isConnecting ? <WalletIcon /> : undefined}
            disabled={isConnecting || isConnected}
            sx={{ alignSelf: 'flex-start' }}
          >
            {isConnecting ? (
              <Stack direction="row" spacing={1} alignItems="center">
                <CircularProgress size={18} color="inherit" />
                <span>Connecting</span>
              </Stack>
            ) : isConnected ? (
              'Connected'
            ) : (
              'Connect Wallet'
            )}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
};

