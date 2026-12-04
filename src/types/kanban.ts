export const AI_RUN_STATES = [
  'idle',
  'running',
  'waiting_input',
  'waiting_approval',
  'blocked',
  'ready_for_review',
] as const;

export type AIRunState = (typeof AI_RUN_STATES)[number];

export const AGENT_ROLES = ['Coordinator', 'Planner', 'Creator', 'Reviewer'] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

export type CardKind = 'standard' | 'ai_subcard';
export type BoardView = 'kanban' | 'relay' | 'table' | 'gantt' | 'stats';
export type RiskLevel = 'L1' | 'L2' | 'L3';
export type ActorType = 'human' | 'agent' | 'system';

export interface ActorRef {
  id: string;
  name: string;
  type: ActorType;
}

export interface FieldDefinition {
  id: string;
  name: string;
  type:
    | 'text'
    | 'long_text'
    | 'number'
    | 'date'
    | 'single_select'
    | 'multi_select'
    | 'checkbox'
    | 'person'
    | 'linked_record'
    | 'formula';
  fillMode: 'human' | 'ai' | 'ai_propose_human_confirm' | 'system';
  options?: string[];
  unit?: string;
  readOnly?: boolean;
}

export interface AgentMember {
  id: string;
  role: AgentRole;
  name: string;
  description: string;
  capabilities: string[];
  mayDelegate: boolean;
  readonly: boolean;
  color: string;
}

export interface BoardAIConfig {
  enabled: boolean;
  showAiSubcards: boolean;
  defaultMode: 'simulation' | 'byok';
  autonomyLevel: RiskLevel;
  maxCardCredits: number;
  maxBoardCredits: number;
}

export interface List {
  id: string;
  boardId: string;
  title: string;
  position: number;
  kind: 'standard' | 'intake' | 'review' | 'done';
}

export interface TaskContract {
  objective: string;
  doneCriteria: string[];
  writableFields: string[];
  humanLockedFields: string[];
  listMapping: {
    inProgressListId?: string;
    reviewListId?: string;
    doneListId?: string;
  };
  riskLevel: RiskLevel;
  mayDelegate: boolean;
  maxDepth: number;
}

export interface ArtifactVersion {
  id: string;
  artifactId: string;
  cardId: string;
  version: number;
  title: string;
  format: 'markdown' | 'json' | 'text';
  content: string;
  summary: string;
  sourceRefs: string[];
  createdBy: string;
  createdAt: string;
}

export interface TraceStep {
  id: string;
  traceId: string;
  cardId: string;
  runId: string;
  agentId: string;
  leaseEpoch: number;
  action: string;
  toolName?: string;
  summary: string;
  status: 'started' | 'succeeded' | 'rejected' | 'blocked';
  permissionDecision: 'allowed' | 'approval_required' | 'denied';
  credits: number;
  inputArtifactIds: string[];
  outputArtifactIds: string[];
  createdAt: string;
}

export interface ContextPacket {
  id: string;
  version: number;
  traceId: string;
  parentRunId: string;
  objective: string;
  deliverable: string;
  doneCriteria: string[];
  inputs: Array<{ artifactId: string; version: number; digest: string; purpose: string }>;
  constraints: string[];
  permissions: {
    readableScopes: string[];
    writableFields: string[];
    mayDelegate: boolean;
    maySendExternally: boolean;
  };
  budget: {
    maxRuns: number;
    maxCredits: number;
    maxDurationMinutes: number;
  };
  decisionDigest: string;
  openQuestions: string[];
  expectedReturn: string[];
  visibility: 'public' | 'project' | 'private';
}

export interface DelegationAttempt {
  id: string;
  traceId: string;
  fromAgentId: string;
  toAgentId: string;
  createdAt: string;
}

export interface TakeoverSnapshot {
  id: string;
  cardId: string;
  previousRunId: string | null;
  frozenLeaseEpoch: number;
  objective: string;
  latestArtifactIds: string[];
  unresolvedRisks: string[];
  pendingApprovalIds: string[];
  spentCredits: number;
  nextStep: string;
  createdAt: string;
}

export interface ApprovalGateItem {
  id: string;
  boardId: string;
  cardId: string;
  runId: string;
  type:
    | 'move_to_done'
    | 'modify_goal'
    | 'external_send'
    | 'budget_override'
    | 'unauthorized_field'
    | 'high_risk';
  risk: 'high';
  status: 'pending' | 'approved' | 'rejected' | 'taken_over';
  reason: string;
  proposedAction: Record<string, unknown>;
  payloadDigest: string;
  targetCardRevision: number;
  targetFieldVersions: Record<string, number>;
  requestedBy: string;
  createdAt: string;
  resolvedAt?: string;
  reviewerId?: string;
  resolutionComment?: string;
  takeoverSnapshot?: TakeoverSnapshot;
}

export interface BudgetLedger {
  id: string;
  scope: 'card' | 'board' | 'workspace';
  scopeId: string;
  creditsLimit: number;
  creditsSpent: number;
  runCount: number;
  maxRuns: number;
}

export interface Card {
  id: string;
  boardId: string;
  listId: string;
  title: string;
  description: string;
  cardKind: CardKind;
  parentCardId: string | null;
  ownerId: string;
  executorId: string | null;
  aiState: AIRunState;
  leaseEpoch: number;
  revision: number;
  activeRunId: string | null;
  humanTakeover: boolean;
  taskContract: TaskContract;
  fields: Record<string, unknown>;
  fieldVersions: Record<string, number>;
  artifactVersions: ArtifactVersion[];
  traceSteps: TraceStep[];
  approvalGateIds: string[];
  contextPacket: ContextPacket | null;
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  aiConfig: BoardAIConfig;
  fieldDefinitions: FieldDefinition[];
  listIds: string[];
  cardIds: string[];
  agentIds: string[];
  scenarioTemplateId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScenarioField extends FieldDefinition {
  purpose: string;
}

export interface ScenarioPack {
  id: string;
  version: string;
  title: string;
  description: string;
  industries: string[];
  objectives: string[];
  lists: Array<Pick<List, 'title' | 'kind'>>;
  fields: ScenarioField[];
  roles: Record<AgentRole, string>;
  automations: Array<{
    title: string;
    risk: RiskLevel;
    humanCheckpoint: string;
  }>;
  checkpoints: string[];
  metrics: string[];
}

export interface RelayExecution {
  traceId: string;
  sourceCardId: string;
  stage:
    | 'idle'
    | 'decomposed'
    | 'planned'
    | 'created'
    | 'reviewed'
    | 'aggregated'
    | 'ready_for_review';
  subcards: Card[];
  artifacts: ArtifactVersion[];
  traceSteps: TraceStep[];
  resultCard: Card;
}

export interface BYOKConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export function isAIRunState(value: unknown): value is AIRunState {
  return typeof value === 'string' && (AI_RUN_STATES as readonly string[]).includes(value);
}
