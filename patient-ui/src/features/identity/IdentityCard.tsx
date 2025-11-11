import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import KeyIcon from '@mui/icons-material/KeyOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined';
import RefreshIcon from '@mui/icons-material/AutorenewOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutline';
import { useDeployedPatientContext, useObservable } from '../../hooks';
import { bytesToHex, hexToBytes, validateHexLength } from '../../utils/hex';
import { type PatientIdentity } from '../../contexts/BrowserDeployedPatientManager';

const copyToClipboard = async (value: string): Promise<void> => {
  await navigator.clipboard.writeText(value);
};

export const IdentityCard: React.FC = () => {
  const provider = useDeployedPatientContext();
  const identity = useObservable(provider.secretIdentity$);
  const [secretKeyInput, setSecretKeyInput] = useState<string>('');
  const [inputError, setInputError] = useState<string>();
  const [feedbackMessage, setFeedbackMessage] = useState<string>();
  const [feedbackSeverity, setFeedbackSeverity] = useState<'success' | 'error'>('success');

  const handleSetSecretKey = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setFeedbackMessage(undefined);
      setInputError(undefined);

      try {
        validateHexLength(secretKeyInput, 32);
        const bytes = hexToBytes(secretKeyInput);
        provider.setSecretKey(bytes);
        setFeedbackSeverity('success');
        setFeedbackMessage('Secret key configured successfully.');
        setSecretKeyInput('');
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setInputError(err.message);
        setFeedbackSeverity('error');
        setFeedbackMessage(err.message);
      }
    },
    [provider, secretKeyInput],
  );

  const handleGenerateSecretKey = useCallback(() => {
    setFeedbackMessage(undefined);
    const generatedKey = provider.generateSecretKey();
    setFeedbackSeverity('success');
    setFeedbackMessage(`Generated new secret key (${bytesToHex(generatedKey)}).`);
  }, [provider]);

  const handleClearSecretKey = useCallback(() => {
    provider.clearSecretKey();
    setFeedbackSeverity('success');
    setFeedbackMessage('Cleared stored secret key.');
  }, [provider]);

  const formattedIdentity = useMemo(() => {
    if (!identity) {
      return undefined;
    }
    return [
      { label: 'Secret key (hex)', value: bytesToHex(identity.secretKey) },
      { label: 'Patient ID (hex)', value: identity.patientIdHex },
      { label: 'Shareable patient ID', value: identity.patientIdShareable },
    ] satisfies Array<{ label: string; value: string }>;
  }, [identity]);

  const actionsDisabled = !identity;

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardHeader
        title="Patient Identity"
        avatar={<KeyIcon color="primary" />}
        titleTypographyProps={{ variant: 'h6', color: 'primary.main', fontWeight: 500 }}
        subheader="Generate or import your patient secret key to derive a shareable patient identifier."
        subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
      />
      <CardContent>
        <Stack spacing={3}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<RefreshIcon />}
              onClick={handleGenerateSecretKey}
            >
              Generate Secret Key
            </Button>
            <Button
              variant="outlined"
              color="primary"
              startIcon={<DeleteIcon />}
              disabled={actionsDisabled}
              onClick={handleClearSecretKey}
            >
              Clear Secret Key
            </Button>
          </Stack>

          <Box component="form" onSubmit={handleSetSecretKey} noValidate>
            <Stack spacing={1.5}>
              <Typography variant="body2" color="text.secondary">
                Already have a key? Paste a 32-byte hex value (with or without `0x`) to import it.
              </Typography>
              <TextField
                value={secretKeyInput}
                onChange={(event) => {
                  setSecretKeyInput(event.target.value);
                  setInputError(undefined);
                }}
                label="Secret key (hex)"
                placeholder="e.g. 7c4f..."
                error={!!inputError}
                helperText={inputError ?? ' '}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Set secret key">
                        <IconButton type="submit" edge="end">
                          <CheckCircleIcon color="primary" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                  sx: { fontFamily: 'monospace' },
                }}
                fullWidth
              />
            </Stack>
          </Box>

          {feedbackMessage && (
            <Alert severity={feedbackSeverity} variant="outlined">
              {feedbackMessage}
            </Alert>
          )}

          {formattedIdentity ? (
            <Stack spacing={2}>
              {formattedIdentity.map((item) => (
                <Stack key={item.label} spacing={1}>
                  <Typography variant="caption" color="text.secondary">
                    {item.label}
                  </Typography>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="body2" color="primary.light" sx={{ wordBreak: 'break-all', flexGrow: 1 }}>
                      {item.value}
                    </Typography>
                    <Tooltip title="Copy to clipboard">
                      <IconButton
                        onClick={() => {
                          void copyToClipboard(item.value);
                        }}
                        size="small"
                      >
                        <ContentCopyIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>
              ))}
            </Stack>
          ) : (
            <Alert severity="info" variant="outlined">
              Generate a new secret key or import an existing one to derive your patient identifier.
            </Alert>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
};

