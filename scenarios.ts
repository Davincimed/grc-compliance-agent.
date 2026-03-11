
export interface GRCScenario {
  id: string;
  title: string;
  framework: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  hook: string;
  keyControls: string[];
}

export const SCENARIO_LIBRARY: GRCScenario[] = [
  {
    id: 'SCEN-001',
    title: 'The Exposed S3 Bucket',
    framework: 'SOC2 / NIST 800-53',
    difficulty: 'Intermediate',
    hook: 'A security researcher has just emailed the CISO with a screenshot showing an unencrypted S3 bucket containing PII (Personally Identifiable Information) that is publicly accessible. The bucket belongs to a production system you oversee.',
    keyControls: ['AC-3 (Access Enforcement)', 'SC-28 (Protection of Information at Rest)', 'AU-6 (Audit Record Review)']
  },
  {
    id: 'SCEN-002',
    title: 'CMMC Level 2 Scoping Challenge',
    framework: 'CMMC 2.0 / NIST 800-171',
    difficulty: 'Advanced',
    hook: 'During a pre-assessment, you discover that the engineering team is using a personal Dropbox account to share CAD drawings marked as CUI (Controlled Unclassified Information) because the corporate VPN was "too slow".',
    keyControls: ['AC.L2-3.1.1 (Access Control)', 'MP.L2-3.8.1 (Media Protection)', 'CA.L2-3.12.4 (System Security Plan)']
  },
  {
    id: 'SCEN-003',
    title: 'The Terminated Admin',
    framework: 'ISO 27001 / NIST 800-53',
    difficulty: 'Beginner',
    hook: 'A senior system administrator was terminated for cause two hours ago. You just received an alert that their credentials were used to log into the primary data center management console from a residential IP address.',
    keyControls: ['AC-2 (Account Management)', 'IA-2 (Identification and Authentication)', 'IR-4 (Incident Handling)']
  },
  {
    id: 'SCEN-004',
    title: 'HIPAA Ransomware Scare',
    framework: 'HIPAA / HITECH',
    difficulty: 'Advanced',
    hook: 'A nurse in the oncology department reports that their workstation screen has turned red with a message demanding 5 Bitcoin to decrypt patient files. Several other machines in the same wing are showing the same behavior.',
    keyControls: ['Security Management Process (164.308(a)(1))', 'Contingency Plan (164.308(a)(7))', 'Transmission Security (164.312(e)(1))']
  },
  {
    id: 'SCEN-005',
    title: 'Supply Chain Compromise',
    framework: 'NIST 800-161 / FedRAMP',
    difficulty: 'Intermediate',
    hook: 'You receive a notification from your primary cloud monitoring vendor that their latest software update, which you installed yesterday, contained a malicious backdoor. This vendor has "Read" access to your entire cloud environment.',
    keyControls: ['SR-3 (Supply Chain Risk Management Plan)', 'SA-12 (Supply Chain Protection)', 'SI-7 (Software, Firmware, and Information Integrity)']
  },
  {
    id: 'SCEN-006',
    title: 'Physical Security Breach',
    framework: 'NIST 800-53 / SOC2',
    difficulty: 'Beginner',
    hook: 'A janitor found an unidentified USB drive plugged into a server in the restricted server room. CCTV footage shows a person in a delivery uniform tailgating an employee through the secure entrance earlier that morning.',
    keyControls: ['PE-3 (Physical Access Control)', 'PS-6 (Access Agreements)', 'MP-7 (Media Use)']
  },
  {
    id: 'SCEN-007',
    title: 'The Shadow IT Database',
    framework: 'NIST 800-53 / ISO 27001',
    difficulty: 'Intermediate',
    hook: 'During a routine network scan, you discover an unauthorized SQL database running on a developer\'s local machine that contains a full export of the production customer table. The developer says they needed it for "testing performance".',
    keyControls: ['CM-2 (Baseline Configuration)', 'AC-6 (Least Privilege)', 'SC-7 (Boundary Protection)']
  },
  {
    id: 'SCEN-008',
    title: 'Privacy Policy Violation',
    framework: 'GDPR / Privacy Act',
    difficulty: 'Advanced',
    hook: 'The marketing department has started using a new AI tool to analyze customer behavior. You realize they are uploading raw customer chat logs, which include names and addresses, to a third-party AI provider whose servers are located in a non-equivalent jurisdiction.',
    keyControls: ['Data Protection Impact Assessment (DPIA)', 'Privacy Impact Assessment (PIA)', 'TR-1 (Privacy Notice)']
  }
];
