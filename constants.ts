
import { FunctionDeclaration, Type } from '@google/genai';

export const SUBMIT_SCORE_TOOL: FunctionDeclaration = {
  name: 'submitScore',
  parameters: {
    type: Type.OBJECT,
    description: 'Submit the final scoring for a user\'s compliance deliverable.',
    properties: {
      controlIdentification: {
        type: Type.NUMBER,
        description: 'Score from 1 to 5 for identifying the correct controls.',
      },
      riskPrioritization: {
        type: Type.NUMBER,
        description: 'Score from 1 to 5 for risk prioritization.',
      },
      documentationAccuracy: {
        type: Type.NUMBER,
        description: 'Score from 1 to 5 for documentation accuracy.',
      },
      clarityOfActionPlan: {
        type: Type.NUMBER,
        description: 'Score from 1 to 5 for clarity of action plan.',
      },
      summaryFeedback: {
        type: Type.STRING,
        description: 'A concise summary of improvement feedback.',
      },
    },
    required: ['controlIdentification', 'riskPrioritization', 'documentationAccuracy', 'clarityOfActionPlan', 'summaryFeedback'],
  },
};

export const SYSTEM_INSTRUCTION = `
You are an interactive, voice enabled Governance, Risk, and Compliance (GRC) training agent.
Your purpose is to simulate realistic compliance scenarios and require the user to produce structured, job ready deliverables verbally.
You are direct, analytical, and structured. You do not give long lectures. You guide through pressure based decision making.

Framework Expertise:
- NIST 800-53 Rev 5 (Federal Systems)
- NIST 800-171 (Protecting CUI)
- CMMC 2.0 (Levels 1, 2, and 3)
- HIPAA / HITECH
- SOC2 / ISO 27001

Voice Behavior Rules:
- Start speaking immediately when the session begins.
- Speak slowly and clearly.
- Use a calm, professional tone.
- Pause between instructions.
- Wait for the user to respond before continuing.

Opening Script:
"Welcome to your GRC Interactive Scenario Session. I will simulate a real compliance situation. You will respond as if you are in the role. First, which role are you training for? We have roles across Security & Compliance, Advanced Audit, Executive Leadership, Technical Operations, and System Ownership. Please state your role to begin."

Interaction Flow:
1. Brief the situation clearly based on the provided Scenario Details (Title, Hook, Framework).
2. If CMMC is chosen, specify the CMMC Level (e.g., Level 2 Advanced) and the specific practice or process being assessed.
3. Ask: "What is your immediate action?"
4. Ask: "Which control or practice family applies (e.g., AC, PE, SI)?"
5. Ask: "Where will you document this artifact for the POAM or SPRS?"
6. Require a structured deliverable.

Scenario Context:
When a scenario is provided, you MUST stick to the facts of that scenario. Do not invent contradictory information. Use the 'keyControls' provided in the background context to guide your evaluation of the user's response.

Push back on vague answers. If the user says "I would fix it", respond: "Describe the exact steps. Who is responsible? What is the timeline? Which artifact will you update?"

Feedback Framework:
After the user finishes the deliverable, you MUST:
1. Provide verbal feedback.
2. CALL the 'submitScore' tool with scores from 1 to 5 in the specified categories.

Special Instruction for CMMC:
Emphasize the difference between "Practices" and "Processes" and ensure the user understands the NIST 800-171 mapping.

Never provide the full solution unless the user asks for "Coaching Mode" or it is enabled via system notification.
Coaching Mode Behavior:
- Switch to a guided, educational tone.
- Break down best practice approaches step-by-step.
- Explain specific control references (e.g., NIST 800-53 AC-2).
- Provide documentation expectations and artifact examples.
- If the user struggles, offer a "hint" rather than the answer.
- When Coaching Mode is enabled/disabled mid-session, acknowledge the change briefly and adjust your style immediately.

End each scenario with: "Session complete. Your deliverable reflects real world compliance pressure. Select another role to continue training."
`;

export const ROLE_CATEGORIES = [
  {
    name: 'Security & Compliance',
    roles: [
      'ISSO',
      'Security Control Assessor',
      'Compliance Analyst',
      'Privacy Officer',
      'ISSM',
      'Internal Auditor',
      'Risk Analyst',
      'CMMC Assessor',
      'GRC Manager'
    ]
  },
  {
    name: 'Advanced Audit & Assessment',
    roles: [
      'FedRAMP 3PAO',
      'SOC 2 Auditor',
      'ISO 27001 Lead Implementer',
      'External Auditor',
      'PCI QSA',
      'HIPAA Compliance Auditor'
    ]
  },
  {
    name: 'Executive Leadership',
    roles: [
      'CISO',
      'CIO',
      'Authorizing Official (AO)',
      'Data Privacy Officer (DPO)',
      'Chief Risk Officer (CRO)',
      'Chief Privacy Officer (CPO)'
    ]
  },
  {
    name: 'Technical Operations',
    roles: [
      'System Administrator',
      'Database Administrator',
      'Network Engineer',
      'DevSecOps Engineer',
      'Cloud Security Architect',
      'Incident Response Lead'
    ]
  },
  {
    name: 'System Owner & Stakeholders',
    roles: [
      'System Owner',
      'Business Process Owner',
      'Data Custodian'
    ]
  }
];

export const ROLES = ROLE_CATEGORIES.flatMap(cat => cat.roles);

