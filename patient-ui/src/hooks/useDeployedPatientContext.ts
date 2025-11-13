import { useContext } from 'react';
import { DeployedPatientContext } from '../contexts/DeployedPatientContext';
import { type DeployedPatientAPIProvider } from '../contexts/BrowserDeployedPatientManager';

export const useDeployedPatientContext = (): DeployedPatientAPIProvider => {
  const context = useContext(DeployedPatientContext);

  if (!context) {
    throw new Error('A <DeployedPatientProvider /> is required.');
  }

  return context;
};
