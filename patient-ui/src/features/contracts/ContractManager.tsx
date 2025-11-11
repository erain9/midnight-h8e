import React, { useCallback, useState } from 'react';
import {
  Button,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Radio,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/AddCircleOutline';
import LinkIcon from '@mui/icons-material/AddLinkOutlined';
import ApartmentIcon from '@mui/icons-material/ApartmentOutlined';
import ErrorIcon from '@mui/icons-material/ErrorOutline';
import HourglassBottomIcon from '@mui/icons-material/HourglassBottomOutlined';
import { type Observable } from 'rxjs';
import { type PatientDeployment } from '../../contexts/BrowserDeployedPatientManager';
import { useObservable } from '../../hooks';
import { type PatientLedgerState } from '../../api';

export interface ContractManagerProps {
  readonly deployments: Array<Observable<PatientDeployment>>;
  readonly selectedAddress?: string;
  readonly onSelect: (contractAddress: string) => void;
  readonly onDeploy: () => void;
  readonly onJoin: (contractAddress: string) => void;
}

const DeploymentStatusRow: React.FC<{
  deployment$: Observable<PatientDeployment>;
  selectedAddress?: string;
  onSelect: (contractAddress: string) => void;
}> = ({ deployment$, selectedAddress, onSelect }) => {
  const deployment = useObservable(deployment$);
  const [ledgerState, setLedgerState] = useState<PatientLedgerState>();

  React.useEffect(() => {
    if (!deployment || deployment.status !== 'deployed') {
      setLedgerState(undefined);
      return;
    }

    const subscription = deployment.api.state$.subscribe(setLedgerState);
    return () => {
      subscription.unsubscribe();
    };
  }, [deployment]);

  if (!deployment) {
    return (
      <ListItem disableGutters>
        <ListItemIcon>
          <HourglassBottomIcon color="disabled" />
        </ListItemIcon>
        <ListItemText primary="Waiting for deployment..." secondary="Initializing contract" />
      </ListItem>
    );
  }

  if (deployment.status === 'failed') {
    return (
      <ListItem disableGutters>
        <ListItemIcon>
          <ErrorIcon color="error" />
        </ListItemIcon>
        <ListItemText
          primary="Deployment failed"
          primaryTypographyProps={{ color: 'error', fontWeight: 500 }}
          secondary={deployment.error.message}
        />
      </ListItem>
    );
  }

  if (deployment.status === 'in-progress') {
    return (
      <ListItem disableGutters>
        <ListItemIcon>
          <HourglassBottomIcon color="warning" />
        </ListItemIcon>
        <ListItemText primary="Deployment in progress..." secondary="Awaiting transaction finality" />
      </ListItem>
    );
  }

  const contractAddress = deployment.api.deployedContractAddress;
  const isSelected = contractAddress === selectedAddress;

  return (
    <ListItem disableGutters>
      <ListItemButton
        onClick={() => {
          onSelect(contractAddress);
        }}
        selected={isSelected}
        sx={{ borderRadius: 2 }}
      >
        <ListItemIcon>
          <Radio color="primary" checked={isSelected} />
        </ListItemIcon>
        <ListItemText
          primaryTypographyProps={{ fontFamily: 'monospace', fontSize: '0.95rem' }}
          primary={contractAddress}
          secondary={
            ledgerState ? (
              <Typography variant="caption" color="text.secondary" component="span">
                Round: {ledgerState.round.toString()} • Records: {ledgerState.patientCount.toString()} • Allowlists:{' '}
                {ledgerState.allowlistCount.toString()}
              </Typography>
            ) : (
              'Retrieving contract state...'
            )
          }
        />
      </ListItemButton>
    </ListItem>
  );
};

export const ContractManager: React.FC<ContractManagerProps> = ({
  deployments,
  selectedAddress,
  onSelect,
  onDeploy,
  onJoin,
}) => {
  const [isJoinDialogOpen, setJoinDialogOpen] = useState(false);
  const [joinAddress, setJoinAddress] = useState('');
  const [joinError, setJoinError] = useState<string>();

  const hasDeployments = deployments.length > 0;

  const handleJoinSubmit = useCallback(() => {
    const trimmed = joinAddress.trim();
    if (!trimmed.length) {
      setJoinError('Enter a valid contract address.');
      return;
    }
    setJoinError(undefined);
    setJoinDialogOpen(false);
    onJoin(trimmed);
    setJoinAddress('');
  }, [joinAddress, onJoin]);

  return (
    <Card variant="outlined">
      <CardHeader
        avatar={<ApartmentIcon color="primary" />}
        title="Patient Record Contracts"
        titleTypographyProps={{ variant: 'h6', color: 'primary.main', fontWeight: 500 }}
        subheader="Deploy a new contract or join an existing patient records ledger to interact with stored commitments."
        subheaderTypographyProps={{ variant: 'body2', color: 'text.secondary' }}
      />
      <CardActions sx={{ px: 3, pb: 0 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            color="primary"
            onClick={onDeploy}
            sx={{ minWidth: 180 }}
          >
            Deploy Contract
          </Button>
          <Button
            variant="outlined"
            startIcon={<LinkIcon />}
            color="primary"
            onClick={() => {
              setJoinError(undefined);
              setJoinDialogOpen(true);
            }}
            sx={{ minWidth: 180 }}
          >
            Join Contract
          </Button>
        </Stack>
      </CardActions>
      <Divider sx={{ mt: 2 }} />
      <CardContent>
        {hasDeployments ? (
          <React.Fragment>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Select a deployed contract to use for write, allowlist, and read actions.
            </Typography>
            <List dense sx={{ bgcolor: 'background.paper', borderRadius: 2, py: 1 }}>
              {deployments.map((deployment$, index) => (
                <DeploymentStatusRow
                  key={`deployment-${index}`}
                  deployment$={deployment$}
                  selectedAddress={selectedAddress}
                  onSelect={onSelect}
                />
              ))}
            </List>
          </React.Fragment>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No patient record contracts yet. Deploy a new contract or join an existing instance to get started.
          </Typography>
        )}
      </CardContent>
      <Dialog
        open={isJoinDialogOpen}
        onClose={() => {
          setJoinDialogOpen(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Join existing contract</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              Paste the deployed contract address that you would like to join.
            </Typography>
            <TextField
              label="Contract address"
              value={joinAddress}
              onChange={(event) => {
                setJoinAddress(event.target.value);
                setJoinError(undefined);
              }}
              error={!!joinError}
              helperText={joinError ?? ' '}
              autoFocus
              fullWidth
              placeholder="0x..."
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => {
              setJoinAddress('');
              setJoinDialogOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button variant="contained" onClick={handleJoinSubmit}>
            Join
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
};

