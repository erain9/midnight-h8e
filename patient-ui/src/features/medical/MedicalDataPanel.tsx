import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import Grid from '@mui/material/GridLegacy';
import AssignmentIcon from '@mui/icons-material/AssignmentOutlined';
import LockPersonIcon from '@mui/icons-material/LockPersonOutlined';
import VisibilityIcon from '@mui/icons-material/VisibilityOutlined';
import MedicalInformationIcon from '@mui/icons-material/HealthAndSafetyOutlined';
import UploadFileIcon from '@mui/icons-material/UploadFileOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import { type PatientDataAPI } from '../../api';
import { type PatientIdentity } from '../../contexts/BrowserDeployedPatientManager';
import type { MedicalRecordInput } from '@midnight-ntwrk/h8s-contract';
import { computeMedicalRecordCommitment, generateMedicalDataNonce } from '../../utils/medical-commitment';
import { bytesToHex } from '../../utils/hex';
import { cachePatientRecord, loadPatientRecord, savePatientRecord, type PatientRecordEntry } from '../../state/patient-record-store';
import { fetchRemotePatientRecord, persistRemotePatientRecord } from '../../api/patient-records-client';
import { fromShareablePatientId, isShareablePatientId } from '../../utils/patient-id-format';
import { parseFHIRPatient } from '../../utils/fhir-parser';

export interface MedicalDataPanelProps {
  readonly activeApi?: PatientDataAPI;
  readonly identity?: PatientIdentity;
  readonly contractAddress?: string;
}

interface WriteFeedback {
  readonly commitmentHex: string;
  readonly nonceHex: string;
}

type InputMode = 'manual' | 'file';
type RecordSource = 'local' | 'firebase';

export const MedicalDataPanel: React.FC<MedicalDataPanelProps> = ({ activeApi, identity, contractAddress }) => {
  const [inputMode, setInputMode] = useState<InputMode>('manual');
  const [patientName, setPatientName] = useState('');
  const [patientYear, setPatientYear] = useState('');
  const [patientMonth, setPatientMonth] = useState('');
  const [patientDay, setPatientDay] = useState('');
  const [fileError, setFileError] = useState<string>();
  const [parsedRecord, setParsedRecord] = useState<MedicalRecordInput | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const [readRecordSource, setReadRecordSource] = useState<RecordSource>();
  const [checkedFirebaseForRead, setCheckedFirebaseForRead] = useState(false);

  const [storedRecord, setStoredRecord] = useState<PatientRecordEntry>();
  const [storedRecordSource, setStoredRecordSource] = useState<RecordSource>();
  const [firebaseWarning, setFirebaseWarning] = useState<string>();

  const canInteract = activeApi !== undefined && identity !== undefined;

  useEffect(() => {
    if (!identity) {
      setStoredRecord(undefined);
      setStoredRecordSource(undefined);
      setFirebaseWarning(undefined);
      return;
    }
    const localRecord = loadPatientRecord(identity.patientIdHex);
    if (localRecord) {
      setStoredRecord(localRecord);
      setStoredRecordSource('local');
    } else {
      setStoredRecord(undefined);
      setStoredRecordSource(undefined);
    }

    let cancelled = false;
    void fetchRemotePatientRecord(identity.patientIdHex).then((result) => {
      if (cancelled) {
        return;
      }
      if (result.status === 'ok') {
        cachePatientRecord(identity.patientIdHex, result.record);
        setStoredRecord(result.record);
        setStoredRecordSource('firebase');
        setFirebaseWarning(undefined);
      } else if (result.status === 'not_found') {
        setFirebaseWarning(undefined);
      } else if (result.status === 'unavailable') {
        setFirebaseWarning(result.message ?? 'Firebase patient record store is not configured.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [identity]);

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

  const handleFileUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        return;
      }

      setFileError(undefined);
      setParsedRecord(null);

      try {
        const fileContent = await file.text();
        const record = parseFHIRPatient(fileContent);
        setParsedRecord(record);

        // Auto-populate form fields
        setPatientName(record.name);
        setPatientYear(record.birthday.year.toString());
        setPatientMonth(record.birthday.month.toString());
        setPatientDay(record.birthday.day.toString());
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setFileError(err.message);
        // Clear form fields on error
        setPatientName('');
        setPatientYear('');
        setPatientMonth('');
        setPatientDay('');
      }
    },
    [],
  );

  const handleInputModeChange = useCallback((_event: React.MouseEvent<HTMLElement>, newMode: InputMode | null) => {
    if (newMode !== null) {
      setInputMode(newMode);
      setFileError(undefined);
      setParsedRecord(null);
      if (newMode === 'manual') {
        // Clear file input when switching to manual mode
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    }
  }, []);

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
        let record: MedicalRecordInput;

        if (inputMode === 'file') {
          if (!parsedRecord) {
            throw new Error('Please upload a FHIR Patient JSON file first.');
          }
          // Use parsed record from file
          record = parsedRecord;
        } else {
          // Use manual entry
          if (!patientName.trim().length) {
            throw new Error('Patient name is required.');
          }
          const year = validateDateComponent(patientYear, 'Year', 1900, 2100);
          const month = validateDateComponent(patientMonth, 'Month', 1, 12);
          const day = validateDateComponent(patientDay, 'Day', 1, 31);

          record = {
            name: patientName.trim(),
            birthday: {
              year: BigInt(year),
              month: BigInt(month),
              day: BigInt(day),
            },
          };
        }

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
        const latestLocalRecord = loadPatientRecord(identity.patientIdHex);
        if (latestLocalRecord) {
          setStoredRecord(latestLocalRecord);
          setStoredRecordSource('local');
        }
        const remotePersistResult = await persistRemotePatientRecord({
          patientIdHex: identity.patientIdHex,
          commitmentHex,
          nonceHex,
          record,
        });
        if (remotePersistResult.status === 'ok') {
          cachePatientRecord(identity.patientIdHex, remotePersistResult.record);
          setStoredRecord(remotePersistResult.record);
          setStoredRecordSource('firebase');
          setFirebaseWarning(undefined);
        } else if (remotePersistResult.status === 'unavailable') {
          setFirebaseWarning(
            remotePersistResult.message ?? 'Firebase patient record store is not configured. Data stored locally only.',
          );
        }
        setWriteFeedback({ commitmentHex, nonceHex });
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        setWriteError(err.message);
      } finally {
        setIsWriting(false);
      }
    },
    [activeApi, identity, inputMode, parsedRecord, patientDay, patientMonth, patientName, patientYear],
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
      setReadRecordSource(undefined);
      setCheckedFirebaseForRead(false);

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
        const localMatch = loadPatientRecord(patientIdHex);
        if (localMatch) {
          setReadMatchingRecord(localMatch);
          setReadRecordSource('local');
        }
        const remoteResult = await fetchRemotePatientRecord(patientIdHex);
        if (remoteResult.status === 'ok') {
          cachePatientRecord(patientIdHex, remoteResult.record);
          setReadMatchingRecord(remoteResult.record);
          setReadRecordSource('firebase');
          setCheckedFirebaseForRead(true);
          setFirebaseWarning(undefined);
        } else if (remoteResult.status === 'not_found') {
          setCheckedFirebaseForRead(true);
          setFirebaseWarning(undefined);
        } else if (remoteResult.status === 'unavailable') {
          setFirebaseWarning(remoteResult.message ?? 'Firebase patient record store is not configured.');
        }
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));
        let errorMessage = err.message;
        
        // Provide helpful error messages for common authorization issues
        if (errorMessage.includes('Patient record not found')) {
          errorMessage = `Patient record not found for ${readPatientId}.\n\nThis could mean:\n• The patient has not written any medical data to this contract yet\n• The patient ID is incorrect\n• The patient wrote data to a different contract address`;
        } else if (errorMessage.includes('not authorized') || errorMessage.includes('Caller is not authorized')) {
          const yourPatientId = identity?.patientIdShareable ?? 'your patient ID';
          errorMessage = `You are not authorized to read this patient's data.\n\nAsk the patient owner to allowlist your patient ID:\n${yourPatientId}\n\nThen you can read their data using their shareable patient ID: ${readPatientId}`;
        }
        
        setReadError(errorMessage);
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
              Last stored record ({storedRecordSource === 'firebase' ? 'Firebase' : 'this browser'}) for{' '}
              {identity?.patientIdShareable}: {storedRecord.record.name} (Commitment {storedRecord.commitmentHex.slice(0, 8)}…)
            </Alert>
          )}
          {firebaseWarning && (
            <Alert severity="warning" variant="outlined">
              {firebaseWarning}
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
              <ToggleButtonGroup
                value={inputMode}
                exclusive
                onChange={handleInputModeChange}
                aria-label="input mode"
                size="small"
                disabled={!canInteract}
              >
                <ToggleButton value="manual" aria-label="manual entry">
                  <EditIcon sx={{ mr: 1 }} />
                  Manual Entry
                </ToggleButton>
                <ToggleButton value="file" aria-label="file upload">
                  <UploadFileIcon sx={{ mr: 1 }} />
                  Upload FHIR JSON
                </ToggleButton>
              </ToggleButtonGroup>
              {inputMode === 'file' && (
                <Box>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    style={{ display: 'none' }}
                    id="fhir-file-upload"
                    disabled={!canInteract}
                  />
                  <label htmlFor="fhir-file-upload">
                    <Button variant="outlined" component="span" disabled={!canInteract} startIcon={<UploadFileIcon />}>
                      Choose FHIR Patient JSON File
                    </Button>
                  </label>
                  {fileError && (
                    <Alert severity="error" variant="outlined" sx={{ mt: 1 }}>
                      {fileError}
                    </Alert>
                  )}
                  {parsedRecord && (
                    <Alert severity="success" variant="outlined" sx={{ mt: 1 }}>
                      Successfully parsed FHIR Patient data:
                      <Typography variant="body2" component="div" sx={{ mt: 0.5 }}>
                        Name: {parsedRecord.name}
                        <br />
                        Birthday: {parsedRecord.birthday.year.toString()}-
                        {parsedRecord.birthday.month.toString().padStart(2, '0')}-
                        {parsedRecord.birthday.day.toString().padStart(2, '0')}
                      </Typography>
                    </Alert>
                  )}
                </Box>
              )}
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="Patient name"
                    value={patientName}
                    onChange={(event) => {
                      setPatientName(event.target.value);
                      setParsedRecord(null); // Clear parsed record when manually editing
                    }}
                    fullWidth
                    required
                    disabled={!canInteract || (inputMode === 'file' && !!parsedRecord)}
                    helperText={inputMode === 'file' && parsedRecord ? 'Populated from FHIR file' : ''}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Year"
                    value={patientYear}
                    onChange={(event) => {
                      setPatientYear(event.target.value);
                      setParsedRecord(null); // Clear parsed record when manually editing
                    }}
                    fullWidth
                    required
                    disabled={!canInteract || (inputMode === 'file' && !!parsedRecord)}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Month"
                    value={patientMonth}
                    onChange={(event) => {
                      setPatientMonth(event.target.value);
                      setParsedRecord(null); // Clear parsed record when manually editing
                    }}
                    fullWidth
                    required
                    disabled={!canInteract || (inputMode === 'file' && !!parsedRecord)}
                  />
                </Grid>
                <Grid item xs={4} md={2}>
                  <TextField
                    label="Day"
                    value={patientDay}
                    onChange={(event) => {
                      setPatientDay(event.target.value);
                      setParsedRecord(null); // Clear parsed record when manually editing
                    }}
                    fullWidth
                    required
                    disabled={!canInteract || (inputMode === 'file' && !!parsedRecord)}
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
                  <Typography component="div" sx={{ whiteSpace: 'pre-line' }}>
                    {readError}
                  </Typography>
                </Alert>
              )}
              {readCommitmentHex && (
                <Alert severity="info" variant="outlined">
                  Commitment: {readCommitmentHex}
                  {readMatchingRecord ? (
                    <Typography variant="body2" component="div" color="text.secondary">
                      Matching plaintext record ({readRecordSource === 'firebase' ? 'Firebase' : 'local cache'}):{' '}
                      {readMatchingRecord.record.name} (DOB {readMatchingRecord.record.birthday.year.toString()}-
                      {readMatchingRecord.record.birthday.month.toString()}-
                      {readMatchingRecord.record.birthday.day.toString()})
                    </Typography>
                  ) : (
                    <Typography variant="body2" component="div" color="text.secondary">
                      {checkedFirebaseForRead
                        ? 'No matching plaintext record found locally or in Firebase.'
                        : 'No matching plaintext record found locally.'}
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

