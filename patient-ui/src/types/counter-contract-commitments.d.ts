declare module '@midnight-ntwrk/counter-contract/commitments' {
  export type { MedicalRecordInput, BirthdayInput } from '@midnight-ntwrk/counter-contract/dist/commitments';
  export { generateMedicalDataNonce, computeMedicalRecordCommitment } from '../utils/medical-commitment';
}


