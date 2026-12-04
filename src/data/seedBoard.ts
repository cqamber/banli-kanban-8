import type {
  ApprovalGateItem,
  ArtifactVersion,
  Board,
  Card,
  List,
  TraceStep,
} from '../types/kanban';
import { BUILTIN_AGENTS, instantiateScenarioTemplate } from './templates';

const CREATED_AT = '2026-12-04T08:00:00.000Z';

const seedLists: List[] = [
  { id: 'list_intake_seed', boardId: 'board_seed', title: '需求池', position: 0, kind: 'intake' },
  { id: 'list_todo_seed', boardId: 'board_seed', title: '待开始', position: 1, kind: 'standard' },
  { id: 'list_running_seed', boardId: 'board_seed', title: '执行中', position: 2, kind: 'standard' },
  { id: 'list_review_seed', boardId: 'board_seed', title: '待验收', position: 3, kind: 'review' },
  { id: 'list_done_seed', boardId: 'board_seed', title: '已完成', position: 4, kind: 'done' },
];

function artifact(
  id: string,
  cardId: string,
  version: number,
  title: string,
  content: string,
  createdBy: string,
): ArtifactVersion {
  return {
    id,
    artifactId: `${cardId}_deliverable`,
    cardId,
    version,
    title,
    format: 'markdown',
    content,
    summary: version === 1 ? '首版交付已发布。' : '按审校意见完成精修。',
    sourceRefs: ['card_intake_seed', 'approval_seed'],
    createdBy,
    createdAt: `2026-12-04T09:${version}0:00.000Z`,
  };
}

function trace(
  id: string,
  cardId: string,
  agentId: string,
  action: string,
  summary: string,
  status: TraceStep['status'] = 'succeeded',
): TraceStep {
  return {
    id,
    traceId: 'trace_seed_relay',
    cardId,
    runId: 'run_seed_relay',
    agentId,
    leaseEpoch: 1,
    action,
    toolName: action,
    summary,
    status,
    permissionDecision: status === 'rejected' ? 'denied' : 'allowed',
    credits: 12,
    inputArtifactIds: [],
    outputArtifactIds: [],
    createdAt: '2026-12-04T09:00:00.000Z',
  };
}

function baseContract(objective: string) {
  return {
    objective,
    doneCriteria: ['产物覆盖模板验收字段', '人类确认最终结果'],
    writableFields: ['fields.progress', 'fields.latestSummary', 'fields.risk'],
    humanLockedFields: ['fields.sprint_goal', 'fields.due_date'],
    listMapping: {
      inProgressListId: 'list_running_seed',
      reviewListId: 'list_review_seed',
      doneListId: 'list_done_seed',
    },
    riskLevel: 'L2' as const,
    mayDelegate: false,
    maxDepth: 2,
  };
}

const humanCard: Card = {
  id: 'card_human_seed',
  boardId: 'board_seed',
  listId: 'list_todo_seed',
  title: '确认 8.0 灰度范围与目标客户',
  description: '人类负责人需要确认首批灰度客户和不可妥协的验收项。',
  cardKind: 'standard',
  parentCardId: null,
  ownerId: 'human_owner',
  executorId: null,
  aiState: 'idle',
  leaseEpoch: 0,
  revision: 1,
  activeRunId: null,
  humanTakeover: false,
  taskContract: baseContract('确认 8.0 灰度范围与目标客户'),
  fields: {
    priority: 'P0',
    risk: '低',
    progress: 0,
    latestSummary: '',
    sprint_goal: '完成 8.0 灰度闭环',
  },
  fieldVersions: { 'fields.priority': 1 },
  artifactVersions: [],
  traceSteps: [],
  approvalGateIds: [],
  contextPacket: null,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

const parentCard: Card = {
  ...humanCard,
  id: 'card_ai_parent_seed',
  listId: 'list_running_seed',
  title: '生成 8.0 灰度启用指南与 FAQ',
  description: '由 Coordinator 拆分，Planner 与 Creator 正在接力产出。',
  executorId: BUILTIN_AGENTS.Coordinator.id,
  aiState: 'running',
  leaseEpoch: 2,
  revision: 5,
  activeRunId: 'run_seed_relay',
  taskContract: {
    ...baseContract('生成 8.0 灰度启用指南与 FAQ'),
    mayDelegate: true,
    maxDepth: 2,
  },
  fields: {
    priority: 'P0',
    risk: '中',
    progress: 62,
    latestSummary: 'Planner 已完成结构规划，Creator 正在补充回滚步骤。',
    sprint_goal: '完成 8.0 灰度闭环',
  },
  traceSteps: [
    trace('trace_seed_decompose', 'card_ai_parent_seed', 'agent_coordinator', 'card.decompose', 'Coordinator 已拆出规划与内容子卡。'),
  ],
};

function subcard(
  id: string,
  executorId: string,
  title: string,
  aiState: Card['aiState'],
  progress: number,
): Card {
  return {
    ...humanCard,
    id,
    listId: 'list_running_seed',
    title,
    description: `${title} · 由 ${executorId} 执行`,
    cardKind: 'ai_subcard',
    parentCardId: 'card_ai_parent_seed',
    executorId,
    aiState,
    leaseEpoch: 1,
    revision: 2,
    activeRunId: aiState === 'running' ? 'run_seed_relay' : null,
    taskContract: {
      ...baseContract(title),
      writableFields: ['fields.progress', 'fields.latestSummary'],
      maxDepth: 0,
    },
    fields: {
      progress,
      latestSummary: aiState === 'running' ? '正在执行当前步骤' : '已产出结构化规划',
    },
    traceSteps: [
      trace(`trace_${id}`, id, executorId, 'artifact.publish', `${executorId} 已提交版本化进展。`),
    ],
  };
}

const plannerCard = subcard(
  'card_ai_planner_seed',
  BUILTIN_AGENTS.Planner.id,
  'Planner · 拆解灰度指南章节',
  'ready_for_review',
  100,
);
const creatorCard = subcard(
  'card_ai_creator_seed',
  BUILTIN_AGENTS.Creator.id,
  'Creator · 起草灰度指南与 FAQ',
  'running',
  48,
);

const approvalProposedAction = {
  action: 'move_to_done',
  cardId: 'card_approval_seed',
  listId: 'list_done_seed',
};

const pendingApproval: ApprovalGateItem = {
  id: 'approval_seed',
  boardId: 'board_seed',
  cardId: 'card_approval_seed',
  runId: 'run_seed_approval',
  type: 'move_to_done',
  risk: 'high',
  status: 'pending',
  reason: 'AI 请求将交付卡移入已完成列表。',
  proposedAction: approvalProposedAction,
  payloadDigest: 'f32cb6c376653a9dd3520a4f25056a0509391c7735b3d9703992490e8c9e58f5',
  targetCardRevision: 4,
  targetFieldVersions: { 'fields.progress': 3 },
  requestedBy: BUILTIN_AGENTS.Coordinator.id,
  createdAt: '2026-12-04T09:20:00.000Z',
};

const approvalCard: Card = {
  ...humanCard,
  id: 'card_approval_seed',
  listId: 'list_review_seed',
  title: '灰度 FAQ 已完成，等待人工验收',
  description: 'AI 已提交 12 条 FAQ，请求移入已完成。',
  executorId: BUILTIN_AGENTS.Creator.id,
  aiState: 'waiting_approval',
  leaseEpoch: 3,
  revision: 4,
  activeRunId: 'run_seed_approval',
  taskContract: baseContract('完成灰度 FAQ'),
  fields: {
    priority: 'P1',
    risk: '中',
    progress: 100,
    latestSummary: '12 条 FAQ 已通过 Reviewer 审校，等待人类批准移入完成。',
  },
  fieldVersions: { 'fields.progress': 3 },
  approvalGateIds: ['approval_seed'],
};

const reviewArtifactV1 = artifact(
  'artifact_review_v1',
  'card_review_seed',
  1,
  '灰度启用说明 v1',
  '# 灰度启用说明\n\n- 创建演示看板\n- 启用 AI 协作层\n',
  BUILTIN_AGENTS.Creator.id,
);
const reviewArtifactV2 = artifact(
  'artifact_review_v2',
  'card_review_seed',
  2,
  '灰度启用说明 v2',
  '# 灰度启用说明\n\n- 创建演示看板\n- 启用 AI 协作层\n- 一键回滚与老看板兼容说明\n',
  BUILTIN_AGENTS.Creator.id,
);

const reviewCard: Card = {
  ...humanCard,
  id: 'card_review_seed',
  listId: 'list_review_seed',
  title: '8.0 种子客户灰度指南',
  description: '含两个交付版本的待验收母卡。',
  executorId: BUILTIN_AGENTS.Coordinator.id,
  aiState: 'ready_for_review',
  leaseEpoch: 5,
  revision: 8,
  activeRunId: null,
  taskContract: baseContract('产出 8.0 种子客户灰度指南'),
  fields: {
    priority: 'P0',
    risk: '低',
    progress: 100,
    latestSummary: 'Reviewer 已通过，v2 已补充兼容与回滚说明。',
  },
  artifactVersions: [reviewArtifactV1, reviewArtifactV2],
  traceSteps: [
    trace('trace_review_plan', 'card_review_seed', 'agent_planner', 'artifact.publish', 'Planner 完成执行计划。'),
    trace('trace_review_create', 'card_review_seed', 'agent_creator', 'artifact.publish', 'Creator 交付 v1 与 v2。'),
    trace('trace_review_check', 'card_review_seed', 'agent_reviewer', 'artifact.review', 'Reviewer 只读审校通过。'),
  ],
};

const waitingInputCard: Card = {
  ...humanCard,
  id: 'card_waiting_input_seed',
  listId: 'list_intake_seed',
  title: '补全 Beta 客户成功指标',
  description: '缺少目标时间范围与验收口径。',
  executorId: BUILTIN_AGENTS.Planner.id,
  aiState: 'waiting_input',
  leaseEpoch: 1,
  revision: 2,
  taskContract: baseContract('补全 Beta 客户成功指标'),
  fields: {
    priority: 'P1',
    risk: '中',
    progress: 10,
    latestSummary: '需要人类确认指标周期与目标阈值。',
  },
};

const seedCards = [
  humanCard,
  parentCard,
  plannerCard,
  creatorCard,
  approvalCard,
  reviewCard,
  waitingInputCard,
];

export const seedBoard: Board = {
  ...instantiateScenarioTemplate('product-sprint'),
  id: 'board_seed',
  title: '板栗看板 8.0 · 灰度发布',
  description: '完整演示人类任务、AI 母子卡、待审批、等待输入与多版本待验收。',
  ownerId: 'human_owner',
  listIds: seedLists.map((list) => list.id),
  cardIds: seedCards.map((card) => card.id),
  createdAt: CREATED_AT,
  updatedAt: '2026-12-04T09:30:00.000Z',
};

export interface SeedData {
  boards: Record<string, Board>;
  lists: Record<string, List>;
  cards: Record<string, Card>;
  approvals: Record<string, ApprovalGateItem>;
}

export function createSeedData(): SeedData {
  return {
    boards: { [seedBoard.id]: structuredClone(seedBoard) },
    lists: Object.fromEntries(seedLists.map((list) => [list.id, structuredClone(list)])),
    cards: Object.fromEntries(seedCards.map((card) => [card.id, structuredClone(card)])),
    approvals: { [pendingApproval.id]: structuredClone(pendingApproval) },
  };
}
