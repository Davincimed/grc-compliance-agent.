
export enum Role {
  ISSO = 'ISSO',
  SCA = 'Security Control Assessor',
  COMPLIANCE_ANALYST = 'Compliance Analyst',
  PRIVACY_OFFICER = 'Privacy Officer',
  ISSM = 'ISSM',
  INTERNAL_AUDITOR = 'Internal Auditor',
  RISK_ANALYST = 'Risk Analyst',
  CMMC_ASSESSOR = 'CMMC Assessor'
}

export interface TranscriptionEntry {
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface SessionState {
  isActive: boolean;
  selectedRole: Role | null;
  transcriptions: TranscriptionEntry[];
  error: string | null;
}
