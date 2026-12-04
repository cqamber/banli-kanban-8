import type {
  AIRunState,
  AgentMember,
  ApprovalGateItem,
  ArtifactVersion,
  BudgetLedger,
  Card,
  ContextPacket,
  DelegationAttempt,
  RelayExecution,
  TakeoverSnapshot,
  TraceStep,
} from '../types/kanban';
import { isAIRunState } from '../types/kanban';

export type ProtocolErrorCode =
  | 'STALE_LEASE_EPOCH'
  | 'FIELD_NOT_WRITABLE'
  | 'AI_TERMINAL_TRANSITION_FORBIDDEN'
  | 'APPROVAL_DIGEST_MISMATCH'
  | 'APPROVAL_NOT_PENDING'
  | 'BUDGET_EXCEEDED'
  | 'PING_PONG_CIRCUIT_OPEN'
  | 'INVALID_PROTOCOL_INPUT';

export interface ProtocolErrorShape {
  code: ProtocolErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface ProtocolResult<T> {
  ok: boolean;
  value?: T;
  error?: ProtocolErrorShape;
  card?: Card;
  approval?: ApprovalGateItem;
}

export interface FieldUpdate {
  field: string;
  value: unknown;
}

export interface SafeUpdateCardFieldInput {
  card: Card;
  actor: 'human' | 'agent';
  runId?: string;
  leaseEpoch: number;
  updates: FieldUpdate[];
  actorId: string;
}

export interface RequestApprovalInput {
  card: Card;
  runId: string;
  requestedBy: string;
  type: ApprovalGateItem['type'];
  reason: string;
  proposedAction: Record<string, unknown>;
}

export interface ResolveApprovalInput {
  card: Card;
  approval: ApprovalGateItem;
  decision: 'approve' | 'reject' | 'takeover';
  reviewerId: string;
  comment?: string;
  currentPayload?: Record<string, unknown>;
  currentFieldVersions?: Record<string, number>;
}

export interface BudgetGuardInput {
  card: Card;
  ledgers: BudgetLedger[];
  runId: string;
  addCredits: number;
  addRun?: boolean;
}

export interface PingPongGuardInput {
  card: Card;
  attempts: DelegationAttempt[];
  fromAgentId: string;
  toAgentId: string;
  traceId?: string;
  maxBounces?: number;
}

const TERMINAL_WORDS = new Set(['done', 'complete', 'completed', 'finished']);

function now(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  const randomId =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}_${randomId}`;
}

function cloneCard(card: Card): Card {
  return structuredClone(card);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`;
}

export async function createPayloadDigest(payload: Record<string, unknown>): Promise<string> {
  const bytes = new TextEncoder().encode(stableStringify(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function failure<T>(
  error: ProtocolErrorShape,
  extra: Omit<ProtocolResult<T>, 'ok' | 'error'> = {},
): ProtocolResult<T> {
  return { ok: false, error, ...extra };
}

function incrementCard(card: Card, timestamp: string): Card {
  return {
    ...card,
    revision: card.revision + 1,
    updatedAt: timestamp,
  };
}

function getCardField(card: Card, path: string): unknown {
  if (path.startsWith('fields.')) {
    return card.fields[path.slice('fields.'.length)];
  }
  if (path.startsWith('taskContract.')) {
    return (card.taskContract as unknown as Record<string, unknown>)[
      path.slice('taskContract.'.length)
    ];
  }
  return (card as unknown as Record<string, unknown>)[path];
}

function setCardField(card: Card, path: string, value: unknown): void {
  if (path.startsWith('fields.')) {
    card.fields[path.slice('fields.'.length)] = value;
    return;
  }
  if (path.startsWith('taskContract.')) {
    const key = path.slice('taskContract.'.length);
    (card.taskContract as unknown as Record<string, unknown>)[key] = value;
    return;
  }
  (card as unknown as Record<string, unknown>)[path] = value;
}

function forbiddenReason(card: Card, update: FieldUpdate): string | null {
  if (
    update.field === 'aiState' &&
    (!isAIRunState(update.value) ||
      (typeof update.value === 'string' && TERMINAL_WORDS.has(update.value.toLowerCase())))
  ) {
    return 'AI 不能写入“完成”态；卡片只能由人类验收后进入完成列表。';
  }
  if (
    update.field === 'listId' &&
    card.taskContract.listMapping.doneListId === update.value
  ) {
    return 'AI 不能将卡片自主移入“已完成”列表。';
  }
  if (
    update.field === 'taskContract.objective' ||
    update.field === 'fields.objective'
  ) {
    return '修改母卡目标属于高风险动作，必须由人类确认。';
  }
  if (card.taskContract.humanLockedFields.includes(update.field)) {
    return `字段 ${update.field} 已被人类锁定。`;
  }
  if (!card.taskContract.writableFields.includes(update.field)) {
    return `字段 ${update.field} 不在任务合同的可写白名单内。`;
  }
  return null;
}

function approvalTypeFor(card: Card, update: FieldUpdate): ApprovalGateItem['type'] {
  if (
    update.field === 'listId' &&
    card.taskContract.listMapping.doneListId === update.value
  ) {
    return 'move_to_done';
  }
  if (
    update.field === 'taskContract.objective' ||
    update.field === 'fields.objective'
  ) {
    return 'modify_goal';
  }
  return 'unauthorized_field';
}

function errorCodeFor(card: Card, update: FieldUpdate): ProtocolErrorCode {
  if (
    update.field === 'aiState' &&
    typeof update.value === 'string' &&
    TERMINAL_WORDS.has(update.value.toLowerCase())
  ) {
    return 'AI_TERMINAL_TRANSITION_FORBIDDEN';
  }
  if (
    update.field === 'listId' &&
    card.taskContract.listMapping.doneListId === update.value
  ) {
    return 'AI_TERMINAL_TRANSITION_FORBIDDEN';
  }
  return 'FIELD_NOT_WRITABLE';
}

export async function requestApprovalGate(
  input: RequestApprovalInput,
): Promise<ApprovalGateItem> {
  const timestamp = now();
  const targetFieldVersions = Object.fromEntries(
    Object.entries(input.card.fieldVersions).map(([key, version]) => [
      key,
      version,
    ]),
  );
  const payloadDigest = await createPayloadDigest(input.proposedAction);
  return {
    id: newId('approval'),
    boardId: input.card.boardId,
    cardId: input.card.id,
    runId: input.runId,
    type: input.type,
    risk: 'high',
    status: 'pending',
    reason: input.reason,
    proposedAction: input.proposedAction,
    payloadDigest,
    targetCardRevision: input.card.revision,
    targetFieldVersions,
    requestedBy: input.requestedBy,
    createdAt: timestamp,
  };
}

export async function safeUpdateCardField(
  input: SafeUpdateCardFieldInput,
): Promise<ProtocolResult<Card>> {
  const timestamp = now();
  if (input.leaseEpoch !== input.card.leaseEpoch) {
    return failure(
      {
        code: 'STALE_LEASE_EPOCH',
        message: '本次写入使用的 leaseEpoch 已过期，可能是人类接管或新执行者获得租约。',
        details: {
          expected: input.card.leaseEpoch,
          received: input.leaseEpoch,
        },
      },
      { card: input.card },
    );
  }

  if (
    input.actor === 'agent' &&
    input.card.activeRunId !== null &&
    input.runId !== input.card.activeRunId
  ) {
    return failure(
      {
        code: 'STALE_LEASE_EPOCH',
        message: '执行 Run 不再持有该卡片的单写锁。',
        details: { activeRunId: input.card.activeRunId, received: input.runId },
      },
      { card: input.card },
    );
  }

  let nextCard = cloneCard(input.card);

  if (input.actor === 'human') {
    nextCard.leaseEpoch += 1;
    nextCard.activeRunId = null;
    nextCard.humanTakeover = true;
    nextCard.aiState = 'waiting_input';
    for (const update of input.updates) {
      setCardField(nextCard, update.field, update.value);
      nextCard.fieldVersions[update.field] =
        (nextCard.fieldVersions[update.field] ?? 0) + 1;
    }
    nextCard = incrementCard(nextCard, timestamp);
    return { ok: true, value: nextCard, card: nextCard };
  }

  const forbidden = input.updates.find((update) => forbiddenReason(input.card, update));
  if (forbidden) {
    const reason = forbiddenReason(input.card, forbidden) ?? '高风险写入';
    const approval = await requestApprovalGate({
      card: nextCard,
      runId: input.runId ?? nextCard.activeRunId ?? 'unknown_run',
      requestedBy: input.actorId,
      type: approvalTypeFor(input.card, forbidden),
      reason,
      proposedAction: {
        updates: input.updates,
        cardId: input.card.id,
        leaseEpoch: input.leaseEpoch,
      },
    });
    nextCard.aiState = 'waiting_approval';
    nextCard.approvalGateIds = [...nextCard.approvalGateIds, approval.id];
    nextCard = incrementCard(nextCard, timestamp);
    return failure(
      {
        code: errorCodeFor(input.card, forbidden),
        message: reason,
        details: {
          field: forbidden.field,
          approvalId: approval.id,
          writableFields: input.card.taskContract.writableFields,
        },
      },
      { card: nextCard, approval },
    );
  }

  for (const update of input.updates) {
    setCardField(nextCard, update.field, update.value);
    nextCard.fieldVersions[update.field] =
      (nextCard.fieldVersions[update.field] ?? 0) + 1;
  }
  nextCard = incrementCard(nextCard, timestamp);
  return { ok: true, value: nextCard, card: nextCard };
}

export function buildTakeoverSnapshot(
  card: Card,
  spentCredits = 0,
  nextStep = '检查最新产物并决定继续执行、重新指派或关闭任务。',
): TakeoverSnapshot {
  const latestArtifacts = [...card.artifactVersions].sort((a, b) => b.version - a.version);
  return {
    id: newId('snapshot'),
    cardId: card.id,
    previousRunId: card.activeRunId,
    frozenLeaseEpoch: card.leaseEpoch + 1,
    objective: card.taskContract.objective,
    latestArtifactIds: latestArtifacts.map((artifact) => artifact.id),
    unresolvedRisks: card.traceSteps
      .filter((step) => step.status === 'blocked' || step.status === 'rejected')
      .map((step) => step.summary),
    pendingApprovalIds: card.approvalGateIds,
    spentCredits,
    nextStep,
    createdAt: now(),
  };
}

export async function resolveApprovalGate(
  input: ResolveApprovalInput,
): Promise<ProtocolResult<ApprovalGateItem>> {
  if (input.approval.status !== 'pending') {
    return failure({
      code: 'APPROVAL_NOT_PENDING',
      message: '该审批已经处理，不能重复执行。',
      details: { status: input.approval.status },
    });
  }

  const timestamp = now();

  if (input.decision === 'approve') {
    if (input.currentPayload) {
      const currentDigest = await createPayloadDigest(input.currentPayload);
      if (currentDigest !== input.approval.payloadDigest) {
        return failure(
          {
            code: 'APPROVAL_DIGEST_MISMATCH',
            message: '拟执行内容已变化，原审批摘要失效。',
            details: {
              expected: input.approval.payloadDigest,
              actual: currentDigest,
            },
          },
          { card: input.card },
        );
      }
    }

    const changedField = Object.entries(input.currentFieldVersions ?? {}).find(
      ([field, version]) =>
        input.approval.targetFieldVersions[field] !== undefined &&
        input.approval.targetFieldVersions[field] !== version,
    );
    if (changedField) {
      return failure(
        {
          code: 'APPROVAL_DIGEST_MISMATCH',
          message: `目标字段 ${changedField[0]} 在审批后已被修改。`,
          details: { field: changedField[0] },
        },
        { card: input.card },
      );
    }
  }

  let nextCard = cloneCard(input.card);
  const approval: ApprovalGateItem = {
    ...input.approval,
    status:
      input.decision === 'approve'
        ? 'approved'
        : input.decision === 'reject'
          ? 'rejected'
          : 'taken_over',
    reviewerId: input.reviewerId,
    resolutionComment: input.comment,
    resolvedAt: timestamp,
  };

  if (input.decision === 'takeover') {
    const snapshot = buildTakeoverSnapshot(nextCard);
    approval.takeoverSnapshot = snapshot;
    nextCard.leaseEpoch += 1;
    nextCard.activeRunId = null;
    nextCard.humanTakeover = true;
    nextCard.aiState = 'waiting_input';
  } else if (input.decision === 'reject') {
    nextCard.aiState = 'running';
  } else {
    nextCard.aiState = 'running';
  }

  nextCard = incrementCard(nextCard, timestamp);
  return { ok: true, value: approval, approval, card: nextCard };
}

export function consumeBudget(input: BudgetGuardInput): ProtocolResult<BudgetLedger[]> {
  const exceeded = input.ledgers.find(
    (ledger) =>
      ledger.creditsSpent + input.addCredits > ledger.creditsLimit ||
      (input.addRun && ledger.runCount + 1 > ledger.maxRuns),
  );
  if (exceeded) {
    return failure(
      {
        code: 'BUDGET_EXCEEDED',
        message: 'Credits 或执行轮次已达到硬上限，AI 已停止推进。',
        details: {
          ledgerId: exceeded.id,
          scope: exceeded.scope,
          creditsSpent: exceeded.creditsSpent,
          creditsLimit: exceeded.creditsLimit,
          runCount: exceeded.runCount,
          maxRuns: exceeded.maxRuns,
        },
      },
      { card: { ...input.card, aiState: 'blocked' } },
    );
  }

  return {
    ok: true,
    value: input.ledgers.map((ledger) => ({
      ...ledger,
      creditsSpent: ledger.creditsSpent + input.addCredits,
      runCount: ledger.runCount + (input.addRun ? 1 : 0),
    })),
  };
}

export function guardPingPong(input: PingPongGuardInput): ProtocolResult<DelegationAttempt[]> {
  const pair = [input.fromAgentId, input.toAgentId].sort().join('::');
  const attempts = [...input.attempts, {
    id: newId('delegation'),
    traceId: input.traceId ?? newId('trace'),
    fromAgentId: input.fromAgentId,
    toAgentId: input.toAgentId,
    createdAt: now(),
  }];
  const samePairCount = attempts.filter(
    (attempt) =>
      [attempt.fromAgentId, attempt.toAgentId].sort().join('::') === pair,
  ).length;
  const maxBounces = input.maxBounces ?? 2;

  if (samePairCount > maxBounces) {
    return failure(
      {
        code: 'PING_PONG_CIRCUIT_OPEN',
        message: '同一对 Agent 的委派反弹超过上限，协作链已冻结。',
        details: { pair, samePairCount, maxBounces },
      },
      { card: { ...input.card, aiState: 'blocked' } },
    );
  }
  return { ok: true, value: attempts };
}

function createArtifact(
  card: Card,
  agentId: string,
  version: number,
  content: string,
): ArtifactVersion {
  const timestamp = now();
  return {
    id: newId('artifact'),
    artifactId: `${card.id}_deliverable`,
    cardId: card.id,
    version,
    title: `${card.title} · v${version}`,
    format: 'markdown',
    content,
    summary: version === 1 ? '形成首版结构化交付。' : '按评审意见补充证据与验收说明。',
    sourceRefs: [card.id],
    createdBy: agentId,
    createdAt: timestamp,
  };
}

function createTrace(
  cardId: string,
  traceId: string,
  runId: string,
  agentId: string,
  leaseEpoch: number,
  action: string,
  summary: string,
  outputArtifactIds: string[] = [],
): TraceStep {
  return {
    id: newId('trace'),
    traceId,
    cardId,
    runId,
    agentId,
    leaseEpoch,
    action,
    toolName: action,
    summary,
    status: 'succeeded',
    permissionDecision: 'allowed',
    credits: 12,
    inputArtifactIds: [],
    outputArtifactIds,
    createdAt: now(),
  };
}

function subcard(
  source: Card,
  agent: AgentMember,
  listId: string,
  objective: string,
): Card {
  const timestamp = now();
  return {
    ...structuredClone(source),
    id: newId('card'),
    title: `${agent.role} · ${source.title}`,
    description: objective,
    cardKind: 'ai_subcard',
    parentCardId: source.id,
    executorId: agent.id,
    aiState: 'idle',
    leaseEpoch: 0,
    revision: 1,
    activeRunId: null,
    humanTakeover: false,
    taskContract: {
      ...structuredClone(source.taskContract),
      objective,
      writableFields:
        agent.role === 'Reviewer'
          ? ['fields.reviewConclusion']
          : ['fields.progress', 'fields.latestSummary'],
      mayDelegate: false,
      maxDepth: 0,
      listMapping: { ...source.taskContract.listMapping, inProgressListId: listId },
    },
    fields: {
      progress: 0,
      latestSummary: '',
      reviewConclusion: agent.role === 'Reviewer' ? '待审校' : undefined,
    },
    fieldVersions: {},
    artifactVersions: [],
    traceSteps: [],
    approvalGateIds: [],
    contextPacket: buildContextPacket(source, objective, agent),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function buildContextPacket(
  source: Card,
  objective: string,
  agent: AgentMember,
): ContextPacket {
  return {
    id: newId('context'),
    version: 1,
    traceId: newId('trace'),
    parentRunId: source.activeRunId ?? source.id,
    objective,
    deliverable: `${agent.role} 的版本化协作产物`,
    doneCriteria: source.taskContract.doneCriteria,
    inputs: source.artifactVersions.map((artifact) => ({
      artifactId: artifact.id,
      version: artifact.version,
      digest: `v${artifact.version}:${artifact.artifactId}`,
      purpose: artifact.summary,
    })),
    constraints: ['只使用任务授权范围', '不得变更母卡目标', '高风险动作必须请求人工审批'],
    permissions: {
      readableScopes: [source.boardId, source.id],
      writableFields:
        agent.role === 'Reviewer' ? [] : ['fields.progress', 'fields.latestSummary'],
      mayDelegate: agent.mayDelegate,
      maySendExternally: false,
    },
    budget: { maxRuns: 4, maxCredits: 120, maxDurationMinutes: 30 },
    decisionDigest: '沿用母卡目标与验收标准；Reviewer 仅提交只读结论。',
    openQuestions: [],
    expectedReturn: ['结构化交付摘要', '版本化产物', '风险与下一步建议'],
    visibility: 'project',
  };
}

export function createRelayExecution(sourceCard: Card): RelayExecution {
  const traceId = newId('trace');
  return {
    traceId,
    sourceCardId: sourceCard.id,
    stage: 'idle',
    subcards: [],
    artifacts: [],
    traceSteps: [],
    resultCard: {
      ...structuredClone(sourceCard),
      aiState: 'running',
      activeRunId: newId('run'),
    },
  };
}

export interface RelayAdvanceInput {
  relay: RelayExecution;
  agents: Record<string, AgentMember>;
  plannerListId: string;
  creatorListId: string;
  reviewerListId: string;
}

export function advanceRelayExecution(input: RelayAdvanceInput): RelayExecution {
  const { relay, agents } = input;
  if (relay.stage === 'ready_for_review') {
    return relay;
  }

  const planner = agents.Planner;
  const creator = agents.Creator;
  const reviewer = agents.Reviewer;
  if (!planner || !creator || !reviewer) {
    throw new Error('Relay requires Planner, Creator and Reviewer agents.');
  }

  const next: RelayExecution = structuredClone(relay);
  const source = next.resultCard;
  const runId = source.activeRunId ?? newId('run');

  if (next.stage === 'idle') {
    next.subcards = [
      subcard(source, planner, input.plannerListId, '把母卡拆成结构化任务与验收清单'),
      subcard(source, creator, input.creatorListId, '依据规划产出正式交付物'),
      subcard(source, reviewer, input.reviewerListId, '只读审校交付物并给出结论'),
    ];
    const trace = createTrace(
      source.id,
      next.traceId,
      runId,
      agents.Coordinator?.id ?? 'agent_coordinator',
      source.leaseEpoch,
      'card.decompose',
      'Coordinator 已拆解母卡并生成 Planner、Creator、Reviewer 子卡。',
      next.subcards.map((card) => card.id),
    );
    next.traceSteps.push(trace);
    source.traceSteps.push(trace);
    source.aiState = 'running';
    next.stage = 'decomposed';
    return next;
  }

  if (next.stage === 'decomposed') {
    const plannerCard = next.subcards.find((card) => card.executorId === planner.id);
    if (plannerCard) {
      const artifact = createArtifact(
        plannerCard,
        planner.id,
        1,
        '# 结构化执行计划\n\n1. 需求澄清\n2. 分阶段完成交付\n3. 按验收标准复核',
      );
      plannerCard.artifactVersions.push(artifact);
      plannerCard.aiState = 'ready_for_review';
      next.artifacts.push(artifact);
      const trace = createTrace(
        plannerCard.id,
        next.traceId,
        runId,
        planner.id,
        plannerCard.leaseEpoch,
        'artifact.publish',
        'Planner 已产出版本化执行计划。',
        [artifact.id],
      );
      plannerCard.traceSteps.push(trace);
      next.traceSteps.push(trace);
    }
    next.stage = 'planned';
    return next;
  }

  if (next.stage === 'planned') {
    const creatorCard = next.subcards.find((card) => card.executorId === creator.id);
    if (creatorCard) {
      const artifactV1 = createArtifact(
        creatorCard,
        creator.id,
        1,
        '# 首版交付\n\n已基于计划完成初稿，并保留来源与开放问题。',
      );
      const artifactV2 = {
        ...createArtifact(
          creatorCard,
          creator.id,
          2,
          '# 精修交付\n\n已补全验收证据、风险说明与可执行下一步。',
        ),
        artifactId: artifactV1.artifactId,
      };
      creatorCard.artifactVersions.push(artifactV1, artifactV2);
      creatorCard.aiState = 'waiting_approval';
      next.artifacts.push(artifactV1, artifactV2);
      const trace = createTrace(
        creatorCard.id,
        next.traceId,
        runId,
        creator.id,
        creatorCard.leaseEpoch,
        'artifact.publish',
        'Creator 已发布 v1 与 v2，等待 Reviewer 只读审校。',
        [artifactV1.id, artifactV2.id],
      );
      creatorCard.traceSteps.push(trace);
      next.traceSteps.push(trace);
    }
    next.stage = 'created';
    return next;
  }

  if (next.stage === 'created') {
    const reviewerCard = next.subcards.find((card) => card.executorId === reviewer.id);
    if (reviewerCard) {
      reviewerCard.aiState = 'ready_for_review';
      reviewerCard.fields.reviewConclusion = '通过：交付覆盖验收标准，未发现越权写入。';
      const trace = createTrace(
        reviewerCard.id,
        next.traceId,
        runId,
        reviewer.id,
        reviewerCard.leaseEpoch,
        'artifact.review',
        'Reviewer 只读审校完成，结论为通过。',
        next.artifacts.map((artifact) => artifact.id),
      );
      reviewerCard.traceSteps.push(trace);
      next.traceSteps.push(trace);
    }
    next.stage = 'reviewed';
    return next;
  }

  if (next.stage === 'reviewed') {
    const aggregate = createArtifact(
      source,
      agents.Coordinator?.id ?? 'agent_coordinator',
      1,
      '# 汇总交付\n\n已采纳 Planner 的执行计划与 Creator 的精修产物，Reviewer 审校通过。',
    );
    source.artifactVersions.push(aggregate);
    source.aiState = 'ready_for_review';
    source.activeRunId = null;
    source.fields.latestSummary = '多 AI 接力完成，已汇总至母卡等待人类验收。';
    next.artifacts.push(aggregate);
    const trace = createTrace(
      source.id,
      next.traceId,
      runId,
      agents.Coordinator?.id ?? 'agent_coordinator',
      source.leaseEpoch,
      'artifact.aggregate',
      'Coordinator 已汇总产物；母卡进入待验收，未自主移入完成。',
      [aggregate.id],
    );
    source.traceSteps.push(trace);
    next.traceSteps.push(trace);
    next.stage = 'ready_for_review';
  }

  return next;
}

export function runRelayDemo(input: RelayAdvanceInput): RelayExecution {
  let relay = input.relay;
  while (relay.stage !== 'ready_for_review') {
    relay = advanceRelayExecution({ ...input, relay });
  }
  return relay;
}
