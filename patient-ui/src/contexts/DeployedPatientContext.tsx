import React, { type PropsWithChildren, createContext } from 'react';
import { type Logger } from 'pino';
import { BrowserDeployedPatientManager, type DeployedPatientAPIProvider } from './BrowserDeployedPatientManager';
import { type NetworkId } from '@midnight-ntwrk/midnight-js-network-id';

export const DeployedPatientContext = createContext<DeployedPatientAPIProvider | undefined>(undefined);

export interface DeployedPatientProviderProps extends PropsWithChildren {
  readonly logger: Logger;
  readonly networkId: NetworkId;
}

export const DeployedPatientProvider: React.FC<Readonly<DeployedPatientProviderProps>> = ({
  logger,
  networkId,
  children,
}) => {
  const provider = React.useMemo(() => new BrowserDeployedPatientManager(logger, networkId), [logger, networkId]);

  return <DeployedPatientContext.Provider value={provider}>{children}</DeployedPatientContext.Provider>;
};
