import React, { useEffect, useMemo, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import Grid from '@mui/material/GridLegacy';
import { MainLayout } from './components';
import { WalletConnectionCard } from './features/wallet/WalletConnectionCard';
import { IdentityCard } from './features/identity/IdentityCard';
import { ContractManager } from './features/contracts/ContractManager';
import { MedicalDataPanel } from './features/medical/MedicalDataPanel';
import { useDeployedPatientContext, useObservable } from './hooks';
import { type PatientDataAPI } from './api';
import { type PatientIdentity } from './contexts/BrowserDeployedPatientManager';

interface AvailableApiEntry {
  readonly address: string;
  readonly api: PatientDataAPI;
}

const toApiEntries = (record: Record<string, PatientDataAPI>): AvailableApiEntry[] =>
  Object.entries(record).map(([address, api]) => ({ address, api }));

const selectInitialAddress = (
  currentAddress: string | undefined,
  availableApis: AvailableApiEntry[],
): string | undefined => {
  if (!availableApis.length) {
    return undefined;
  }
  if (currentAddress && availableApis.some((entry) => entry.address === currentAddress)) {
    return currentAddress;
  }
  return availableApis[0]?.address;
};

const App: React.FC = () => {
  const provider = useDeployedPatientContext();
  const deployments = useObservable(provider.deployments$, []);
  const identity = useObservable<PatientIdentity | undefined>(provider.secretIdentity$);

  const [apiMap, setApiMap] = useState<Record<string, PatientDataAPI>>({});
  const [selectedAddress, setSelectedAddress] = useState<string | undefined>();

  useEffect(() => {
    if (!deployments || deployments.length === 0) {
      setApiMap({});
      return;
    }

    const subscriptions = deployments.map((deployment$) => {
      let lastAddress: string | undefined;
      return deployment$.subscribe((deployment) => {
        setApiMap((prev) => {
          const next = { ...prev };
          if (deployment.status === 'deployed') {
            const address = deployment.api.deployedContractAddress;
            lastAddress = address;
            next[address] = deployment.api;
          } else if (lastAddress) {
            delete next[lastAddress];
            lastAddress = undefined;
          }
          return next;
        });
      });
    });

    return () => {
      subscriptions.forEach((subscription) => {
        subscription.unsubscribe();
      });
    };
  }, [deployments]);

  useEffect(() => {
    const availableApis = toApiEntries(apiMap);
    setSelectedAddress((current) => selectInitialAddress(current, availableApis));
  }, [apiMap]);

  const availableApis = useMemo(() => toApiEntries(apiMap), [apiMap]);
  const activeApi = useMemo(
    () => availableApis.find((entry) => entry.address === selectedAddress)?.api,
    [availableApis, selectedAddress],
  );

  return (
    <MainLayout>
      <Stack spacing={6}>
        <Stack spacing={2}>
          <Typography variant="h4" color="primary.light">
            Midnight Patient Records Playground
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Connect your Midnight Lace wallet, configure a patient identity, and interact with the privacy-preserving
            patient record contract. Use this playground to commit encrypted medical information, manage access control,
            and verify stored commitments.
          </Typography>
        </Stack>

        <Grid container spacing={3}>
          <Grid xs={12} md={6}>
            <WalletConnectionCard />
          </Grid>
          <Grid xs={12} md={6}>
            <IdentityCard />
          </Grid>
        </Grid>

        <ContractManager
          deployments={deployments ?? []}
          selectedAddress={selectedAddress}
          onSelect={setSelectedAddress}
          onDeploy={() => {
            provider.resolve();
          }}
          onJoin={(address) => {
            provider.resolve(address);
          }}
        />

        <MedicalDataPanel activeApi={activeApi} identity={identity} contractAddress={selectedAddress} />
      </Stack>
    </MainLayout>
  );
};

export default App;

