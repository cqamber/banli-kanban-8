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
  summary?: string,
): ArtifactVersion {
  return {
    id,
    artifactId: `${cardId}_deliverable`,
    cardId,
    version,
    title,
    format: 'markdown',
    content,
    summary: summary ?? (version === 1 ? '首版交付已发布。' : '按审校意见完成精修。'),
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
  permissionDecision?: TraceStep['permissionDecision'],
  credits = 12,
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
    permissionDecision:
      permissionDecision ?? (status === 'rejected' ? 'denied' : 'allowed'),
    credits,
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
  description: '人类负责人需要确认首批灰度客户和不可妥协的验收项，锁定企业试用名单与回滚窗口。',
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
    progress: 15,
    story_points: 5,
    start_date: '2026-12-05',
    due_date: '2026-12-10',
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

const parentArtifactV1 = artifact(
  'artifact_parent_v1',
  'card_ai_parent_seed',
  1,
  '灰度启用指南与 FAQ 草案 v1',
  [
    '# 8.0 灰度启用指南（v1 草案）',
    '',
    '## 1. 灰度开启步骤',
    '- 看板管理员在顶部工具栏开启「8.0 AI 协作层」开关',
    '- 已有看板默认保持老视图零退化，AI 子卡不进入统计与甘特',
    '',
    '## 2. 风险与回滚',
    '- 关闭「8.0 AI 协作层」可一键切回纯经典看板',
    '- 所有高风险外发与终局移动均受 ApprovalGate 拦截',
  ].join('\n'),
  BUILTIN_AGENTS.Coordinator.id,
  '汇总 Planner 章节大纲与 Creator 初稿。',
);

const externalApprovalAction = {
  action: 'external_send',
  cardId: 'card_ai_parent_seed',
  channel: '飞书 #8.0-灰度发布大群 (128人)',
  message: '板栗看板 8.0 灰度启用指南与 FAQ 草案已汇总，请研发与运营团队进入卡片审阅。',
};

const externalApproval: ApprovalGateItem = {
  id: 'approval_external_seed',
  boardId: 'board_seed',
  cardId: 'card_ai_parent_seed',
  runId: 'run_seed_relay',
  type: 'external_send',
  risk: 'high',
  status: 'pending',
  reason: 'Coordinator 请求向飞书发布大群外发 8.0 灰度评审预告（不可逆外部副作用）。',
  proposedAction: externalApprovalAction,
  payloadDigest: '72e321f032547eb130b3dd285569bcc9e7d2039456201eca4d05e32f6c042690',
  targetCardRevision: 5,
  targetFieldVersions: { 'fields.priority': 1 },
  requestedBy: BUILTIN_AGENTS.Coordinator.id,
  createdAt: '2026-12-04T09:24:00.000Z',
};

const parentCard: Card = {
  ...humanCard,
  id: 'card_ai_parent_seed',
  listId: 'list_running_seed',
  title: '生成 8.0 灰度启用指南与 FAQ',
  description: '由 Coordinator 拆分为规划与起草子卡，Planner 与 Creator 正在接力产出面向内部评审与种子客户的完整启用材料。',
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
    story_points: 8,
    start_date: '2026-12-04',
    due_date: '2026-12-12',
    latestSummary: 'Planner 已完成结构规划，Creator 正在补充回滚步骤。',
    sprint_goal: '完成 8.0 灰度闭环',
  },
  artifactVersions: [parentArtifactV1],
  approvalGateIds: ['approval_external_seed'],
  traceSteps: [
    trace(
      'trace_seed_decompose',
      'card_ai_parent_seed',
      'agent_coordinator',
      'card.decompose',
      'Coordinator 已拆出 Planner 与 Creator 子卡，写入白名单互斥隔离。',
      'succeeded',
      'allowed',
      14,
    ),
    trace(
      'trace_seed_external_gate',
      'card_ai_parent_seed',
      'agent_coordinator',
      'checkpoint.request_approval',
      '检测到外发飞书群通知为 L3 不可逆副作用，已挂起等待人类拍板。',
      'blocked',
      'approval_required',
      6,
    ),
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
      latestSummary: aiState === 'running' ? '正在执行当前步骤，补充一键回滚清单' : '已产出结构化规划大纲',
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
  reason: 'AI 请求将交付卡移入「已完成」列表（终局流转必须由人类确认）。',
  proposedAction: approvalProposedAction,
  payloadDigest: 'f32cb6c376653a9dd3520a4f25056a0509391c7735b3d9703992490e8c9e58f5',
  targetCardRevision: 4,
  targetFieldVersions: { 'fields.progress': 3 },
  requestedBy: BUILTIN_AGENTS.Coordinator.id,
  createdAt: '2026-12-04T09:20:00.000Z',
};

const approvalArtifactV1 = artifact(
  'artifact_approval_v1',
  'card_approval_seed',
  1,
  '灰度客户高频 FAQ 清单 v1',
  [
    '# 8.0 灰度高频 FAQ（12 条）',
    '',
    '1. **关闭 AI 协作层会影响老看板数据吗？** 不会，关闭后自动隐藏 AI 徽章与子卡，原有数据完全保留。',
    '2. **AI 会自动把卡片标记为已完成吗？** 不会，AI 运行态不包含完成态，终局移动必须经过人类验收或拍板。',
    '3. **支持接入企业自有大模型吗？** 支持，通过顶部 BYOK 模型设置配置 OpenAI 兼容端点，零配置默认走内置仿真引擎。',
  ].join('\n'),
  BUILTIN_AGENTS.Creator.id,
  '12 条 FAQ 已通过 Reviewer 只读审校。',
);

const approvalCard: Card = {
  ...humanCard,
  id: 'card_approval_seed',
  listId: 'list_review_seed',
  title: '灰度 FAQ 已完成，等待人工验收',
  description: 'AI 已提交 12 条面向灰度客户的高频 FAQ 并通过 Reviewer 审校，请求人工拍板移入「已完成」。',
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
    story_points: 3,
    start_date: '2026-12-03',
    due_date: '2026-12-08',
    latestSummary: '12 条 FAQ 已通过 Reviewer 审校，等待人类批准移入完成。',
  },
  fieldVersions: { 'fields.progress': 3 },
  artifactVersions: [approvalArtifactV1],
  traceSteps: [
    trace('trace_faq_create', 'card_approval_seed', 'agent_creator', 'artifact.publish', 'Creator 产出 12 条灰度 FAQ v1。', 'succeeded', 'allowed', 18),
    trace('trace_faq_gate', 'card_approval_seed', 'agent_coordinator', 'list.move_to_done', '拦截 AI 自主移入已完成列表，已生成高风险审批项 approval_seed。', 'blocked', 'approval_required', 4),
  ],
  approvalGateIds: ['approval_seed'],
};

const reviewArtifactV1 = artifact(
  'artifact_review_v1',
  'card_review_seed',
  1,
  '灰度启用说明 v1',
  [
    '# 灰度启用说明（v1）',
    '',
    '- 创建演示看板并检查 6 态流转规则',
    '- 启用 8.0 AI 协作层与白名单字段校验',
    '- 配置首批 15 家种子客户名单',
  ].join('\n'),
  BUILTIN_AGENTS.Creator.id,
  '首版启用说明，覆盖基础开启流程。',
);
const reviewArtifactV2 = artifact(
  'artifact_review_v2',
  'card_review_seed',
  2,
  '灰度启用说明 v2',
  [
    '# 灰度启用说明（v2 审校精修版）',
    '',
    '## 启用清单',
    '- 创建演示看板并验证 6 态流转（无 AI 完成态）',
    '- 启用 8.0 AI 协作层与单写锁 `leaseEpoch` 保护',
    '',
    '## 一键回滚与老看板兼容说明',
    '- 任意时刻关闭顶部「8.0 AI 协作层」即可 100% 回归经典视图',
    '- 表格 / 甘特 / 统计视图自动隔离 `ai_subcard`，不污染工时与进度',
  ].join('\n'),
  BUILTIN_AGENTS.Creator.id,
  '按 Reviewer 意见补充一键回滚与兼容视图说明。',
);

const reviewCard: Card = {
  ...humanCard,
  id: 'card_review_seed',
  listId: 'list_review_seed',
  title: '8.0 种子客户灰度指南',
  description: '含两个版本化交付产物的待验收母卡，已由 Reviewer 完成只读审校。',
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
    story_points: 5,
    start_date: '2026-12-02',
    due_date: '2026-12-09',
    latestSummary: 'Reviewer 已通过，v2 已补充兼容与回滚说明。',
  },
  artifactVersions: [reviewArtifactV1, reviewArtifactV2],
  traceSteps: [
    trace('trace_review_plan', 'card_review_seed', 'agent_planner', 'artifact.publish', 'Planner 完成执行计划与章节结构。', 'succeeded', 'allowed', 10),
    trace('trace_review_create', 'card_review_seed', 'agent_creator', 'artifact.publish', 'Creator 交付 v1 与精修版 v2。', 'succeeded', 'allowed', 24),
    trace('trace_review_check', 'card_review_seed', 'agent_reviewer', 'artifact.review', 'Reviewer 只读审校通过，无越权写入。', 'succeeded', 'allowed', 8),
  ],
};

const goalApprovalAction = {
  action: 'modify_goal',
  cardId: 'card_waiting_input_seed',
  nextObjective: '补全 Beta 客户成功指标（覆盖留存率、AI 子卡一次验收率与老看板零退化指标）',
};

const goalApproval: ApprovalGateItem = {
  id: 'approval_goal_seed',
  boardId: 'board_seed',
  cardId: 'card_waiting_input_seed',
  runId: 'run_seed_goal',
  type: 'modify_goal',
  risk: 'high',
  status: 'pending',
  reason: 'Planner 建议扩展母卡目标以纳入「AI 子卡一次验收率」指标，修改目标需人类确认。',
  proposedAction: goalApprovalAction,
  payloadDigest: '5458d7f8a3061ff5f9cec304e1d7909799a1599f0c03408322ecfbffc8608d2a',
  targetCardRevision: 2,
  targetFieldVersions: { 'fields.priority': 1 },
  requestedBy: BUILTIN_AGENTS.Planner.id,
  createdAt: '2026-12-04T09:16:00.000Z',
};

const waitingInputCard: Card = {
  ...humanCard,
  id: 'card_waiting_input_seed',
  listId: 'list_intake_seed',
  title: '补全 Beta 客户成功指标',
  description: '当前缺少目标时间范围与验收口径，Planner 已暂停推进并请求人类澄清及目标扩展确认。',
  executorId: BUILTIN_AGENTS.Planner.id,
  aiState: 'waiting_input',
  leaseEpoch: 1,
  revision: 2,
  taskContract: baseContract('补全 Beta 客户成功指标'),
  fields: {
    priority: 'P1',
    risk: '中',
    progress: 10,
    story_points: 3,
    start_date: '2026-12-06',
    due_date: '2026-12-14',
    latestSummary: '需要人类确认指标周期与目标阈值。',
  },
  approvalGateIds: ['approval_goal_seed'],
  traceSteps: [
    trace('trace_input_gap', 'card_waiting_input_seed', 'agent_planner', 'field.gap_check', '发现指标周期缺失，主动进入 waiting_input 并提请扩展目标范围。', 'succeeded', 'approval_required', 7),
  ],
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
    approvals: {
      [pendingApproval.id]: structuredClone(pendingApproval),
      [externalApproval.id]: structuredClone(externalApproval),
      [goalApproval.id]: structuredClone(goalApproval),
    },
  };
}
