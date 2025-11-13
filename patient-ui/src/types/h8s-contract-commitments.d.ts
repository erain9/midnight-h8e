declare module '@midnight-ntwrk/h8s-contract/commitments' {
  export type { MedicalRecordInput, BirthdayInput } from '@midnight-ntwrk/h8s-contract/dist/commitments';
  export { generateMedicalDataNonce, computeMedicalRecordCommitment } from '../utils/medical-commitment';
}


