import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/GridLegacy';
import AssignmentIcon from '@mui/icons-material/AssignmentOutlined';
import LockPersonIcon from '@mui/icons-material/LockPersonOutlined';
import VisibilityIcon from '@mui/icons-material/VisibilityOutlined';
import MedicalInformationIcon from '@mui/icons-material/HealthAndSafetyOutlined';
import { type PatientDataAPI } from '../../api';
import { type PatientIdentity } from '../../contexts/BrowserDeployedPatientManager';
import type { MedicalRecordInput } from '@midnight-ntwrk/counter-contract';
import { computeMedicalRecordCommitment, generateMedicalDataNonce } from '../../utils/medical-commitment';
import { bytesToHex } from '../../utils/hex';
import { savePatientRecord, loadPatientRecord, type PatientRecordEntry } from '../../state/patient-record-store';
import { fromShareablePatientId, isShareablePatientId } from '../../utils/patient-id-format';

export interface MedicalDataPanelProps {
  readonly activeApi?: PatientDataAPI;
  readonly identity?: PatientIdentity;
  readonly contractAddress?: string;
}

interface WriteFeedback {
  readonly commitmentHex: string;
  readonly nonceHex: string;
}

export const MedicalDataPanel: React.FC<MedicalDataPanelProps> = ({ activeApi, identity, contractAddress }) => {
  const [patientName, setPatientName] = useState('');
  const [patientYear, setPatientYear] = useState('');
  const [patientMonth, setPatientMonth] = useState('');
  const [patientDay, setPatientDay] = useState('');
  const [isWriting, setIsWriting] = useState(false);
  const [writeFeedback, setWriteFeedback] = useState<WriteFeedback>();
  const [writeError, setWriteError] = useState<string>();

  const [delegateId, setDelegateId] = useState('');
  const [isAllowlisting, setIsAllowlisting] = useState(false);
  const [allowlistMessage, setAllowlistMessage] = useState<string>();
  const [allowlistError, setAllowlistError] = useState<string>();

  const [readPatientId, setReadPatientId] = useState('');
  const [isReading, setIsReading] = useState(false);
  const [readError, setReadError] = useState<string>();
  const [readCommitmentHex, setReadCommitmentHex] = useState<string>();
  const [readMatchingRecord, setReadMatchingRecord] = useState<PatientRecordEntry>();

  const storedRecord = useMemo(() => {
    if (!identity) {
      return undefined;
    }
    return loadPatientRecord(identity.patientIdHex);
  }, [identity]);

  const canInteract = activeApi !== undefined && identity !== undefined;

  const validateDateComponent = (value: string, label: string, min: number, max: number): number => {
    if (!value.trim().length) {
      throw new Error(`${label} is required.`);
    }
    const numberValue = Number(value);
    if (!Number.isInteger(numberValue)) {
      throw new Error(`${label} must be an integer.`);
    }
    if (numberValue < min || numberValue > max) {
      throw new Error(`${label} must be between ${min} and ${max}.`);
    }
    return numberValue;
  };

  const handleWriteMedicalRecord = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!activeApi || !identity) {
        setWriteError('Select a deployed contract and configure your secret key before writing data.');
        return;
      }
      setIsWriting(true);
      setWriteError(undefined);
      setWriteFeedback(undefined);

      try {
        if (!patientName.trim().length) {
          throw new Error('Patient name is required.');
        }
        const year = validateDateComponent(patientYear, 'Year', 1900, 2100);
        const month = validateDateComponent(patientMonth, 'Month', 1, 12);
        const day = validateDateComponent(patientDay, 'Day', 1, 31);

        const record: MedicalRecordInput = {
          name: patientName.trim(),
          birthday: {
            year: BigInt(year),
            month: BigInt(month),
            day: BigInt(day),
          },
        };

        const nonce = generateMedicalDataNonce();
        const commitment = computeMedicalRecordCommitment(record, nonce);
        await activeApi.writeMedicalCommitment(commitment);

        const commitmentHex = bytesToHex(commitment);
        const nonceHex = bytesToHex(nonce);
        savePatientRecord(identity.patientIdHex, {
          commitmentHex,
          nonceHex,
          record,
        });
        setWriteFeedback({ commitmentHex, nonceHex });
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setWriteError(err.message);
      } finally {
        setIsWriting(false);
      }
    },
    [activeApi, identity, patientDay, patientMonth, patientName, patientYear],
  );

  const handleAllowlistDelegate = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!activeApi || !identity) {
        setAllowlistError('Select a deployed contract and configure your secret key before allowlisting.');
        return;
      }
      setIsAllowlisting(true);
      setAllowlistError(undefined);
      setAllowlistMessage(undefined);

      try {
        if (!delegateId.trim().length) {
          throw new Error('Provide the shareable patient ID of the delegate.');
        }
        if (!isShareablePatientId(delegateId)) {
          throw new Error('Delegate ID must start with "pt1-" and contain Crockford base32 characters.');
        }
        const delegateBytes = fromShareablePatientId(delegateId);
        await activeApi.allowlistDelegate(delegateBytes);
        setAllowlistMessage(`Delegate ${delegateId} now has access to your medical data.`);
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setAllowlistError(err.message);
      } finally {
        setIsAllowlisting(false);
      }
    },
    [activeApi, identity, delegateId],
  );

  const handleReadMedicalData = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!activeApi || !identity) {
        setReadError('Select a deployed contract and configure your secret key before reading records.');
        return;
      }
      setIsReading(true);
      setReadError(undefined);
      setReadCommitmentHex(undefined);
      setReadMatchingRecord(undefined);

      try {
        if (!readPatientId.trim().length) {
          throw new Error('Provide the shareable patient ID to read.');
        }
        if (!isShareablePatientId(readPatientId)) {
          throw new Error('Patient ID must start with "pt1-" and contain Crockford base32 characters.');
        }
        const patientIdBytes = fromShareablePatientId(readPatientId);
        const { commitment } = await activeApi.readMedicalCommitment(patientIdBytes);
        const commitmentHex = bytesToHex(commitment);
        setReadCommitmentHex(commitmentHex);
        const patientIdHex = bytesToHex(patientIdBytes);
        const match = loadPatientRecord(patientIdHex);
        setReadMatchingRecord(match);
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setReadError(err.message);
      } finally {
        setIsReading(false);
      }
    },
    [activeApi, identity, readPatientId],
  );

  return (
    <Card variant="outlined">
      <CardHeader
        avatar={<MedicalInformationIcon color="primary" />}
        title="Medical Data Operations"
        titleTypographyProps={{ variant: 'h6', color: 'primary.main', fontWeight: 500 }}
        subheader="Commit medical information, manage allowlists, and retrieve encrypted data from the patient records contract."
        subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
      />
      <CardContent>
        <Stack spacing={4}>
          {!canInteract && (
            <Alert severity="warning" variant="outlined">
              Connect your wallet, configure a secret key, and select a contract to enable patient data interactions.
            </Alert>
          )}
          {contractAddress && (
            <Alert severity="info" variant="outlined">
              Interacting with contract{' '}
              <Typography component="span" variant="body2" color="primary.light" sx={{ fontFamily: 'monospace' }}>
                {contractAddress}
              </Typography>
              .
            </Alert>
          )}
          {storedRecord && (
            <Alert severity="success" variant="outlined">
              Last stored record for {identity?.patientIdShareable}: {storedRecord.record.name} (Commitment{' '}
              {storedRecord.commitmentHex.slice(0, 8)}…)
            </Alert>
          )}

          <Box component="form" onSubmit={handleWriteMedicalRecord} noValidate>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <AssignmentIcon color="primary" />
                <Typography variant="subtitle1" color="primary.light">
                  1. Write medical information
                </Typography>
              </Stack>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="Patient name"
                    value={patientName}
                    onChange={(event) => {
                      setPatientName(event.target.value);
                    }}
                    fullWidth
                    required
                    disabled={!canInteract}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Year"
                    value={patientYear}
                    onChange={(event) => {
                      setPatientYear(event.target.value);
                    }}
                    fullWidth
                    required
                    disabled={!canInteract}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Month"
                    value={patientMonth}
                    onChange={(event) => {
                      setPatientMonth(event.target.value);
                    }}
                    fullWidth
                    required
                    disabled={!canInteract}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Day"
                    value={patientDay}
                    onChange={(event) => {
                      setPatientDay(event.target.value);
                    }}
                    fullWidth
                    required
                    disabled={!canInteract}
                  />
                </Grid>
              </Grid>
              {writeError && (
                <Alert severity="error" variant="outlined">
                  {writeError}
                </Alert>
              )}
              {writeFeedback && (
                <Alert severity="success" variant="outlined">
                  Commitment stored on-chain. Commitment: {writeFeedback.commitmentHex} • Nonce: {writeFeedback.nonceHex}
                </Alert>
              )}
              <Button type="submit" variant="contained" disabled={!canInteract || isWriting}>
                {isWriting ? 'Writing...' : 'Write medical record'}
              </Button>
            </Stack>
          </Box>

          <Divider />

          <Box component="form" onSubmit={handleAllowlistDelegate} noValidate>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <LockPersonIcon color="primary" />
                <Typography variant="subtitle1" color="primary.light">
                  2. Allowlist a delegate
                </Typography>
              </Stack>
              <TextField
                label="Delegate shareable patient ID (pt1-…)"
                value={delegateId}
                onChange={(event) => {
                  setDelegateId(event.target.value);
                }}
                fullWidth
                disabled={!canInteract}
              />
              {allowlistError && (
                <Alert severity="error" variant="outlined">
                  {allowlistError}
                </Alert>
              )}
              {allowlistMessage && (
                <Alert severity="success" variant="outlined">
                  {allowlistMessage}
                </Alert>
              )}
              <Button type="submit" variant="contained" disabled={!canInteract || isAllowlisting}>
                {isAllowlisting ? 'Submitting...' : 'Allowlist delegate'}
              </Button>
            </Stack>
          </Box>

          <Divider />

          <Box component="form" onSubmit={handleReadMedicalData} noValidate>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center">
                <VisibilityIcon color="primary" />
                <Typography variant="subtitle1" color="primary.light">
                  3. Read patient record commitment
                </Typography>
              </Stack>
              <TextField
                label="Patient shareable ID (pt1-…)"
                value={readPatientId}
                onChange={(event) => {
                  setReadPatientId(event.target.value);
                }}
                fullWidth
                disabled={!canInteract}
              />
              {readError && (
                <Alert severity="error" variant="outlined">
                  {readError}
                </Alert>
              )}
              {readCommitmentHex && (
                <Alert severity="info" variant="outlined">
                  Commitment: {readCommitmentHex}
                  {readMatchingRecord ? (
                    <Typography variant="body2" component="div" color="text.secondary">
                      Matching local record: {readMatchingRecord.record.name} (DOB {readMatchingRecord.record.birthday.year.toString()}-
                      {readMatchingRecord.record.birthday.month.toString()}-
                      {readMatchingRecord.record.birthday.day.toString()})
                    </Typography>
                  ) : (
                    <Typography variant="body2" component="div" color="text.secondary">
                      No matching plaintext record found locally.
                    </Typography>
                  )}
                </Alert>
              )}
              <Button type="submit" variant="contained" disabled={!canInteract || isReading}>
                {isReading ? 'Reading...' : 'Read medical record'}
              </Button>
            </Stack>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
};

