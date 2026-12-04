import type {
  AgentMember,
  AgentRole,
  Board,
  Card,
  List,
  ScenarioPack,
} from '../types/kanban';

export const BUILTIN_AGENTS: Record<AgentRole, AgentMember> = {
  Coordinator: {
    id: 'agent_coordinator',
    role: 'Coordinator',
    name: '项目协调官',
    description: '拆解母卡、派发任务、汇总结果并把关人工检查点。',
    capabilities: ['board.generate_from_intent', 'card.decompose', 'delegation.handoff'],
    mayDelegate: true,
    readonly: false,
    color: '#5263d9',
  },
  Planner: {
    id: 'agent_planner',
    role: 'Planner',
    name: '需求拆解师',
    description: '把模糊目标变成结构化子任务、依赖和验收标准。',
    capabilities: ['card.decompose', 'field.safe_update', 'context.read_card_graph'],
    mayDelegate: false,
    readonly: false,
    color: '#7b61c9',
  },
  Creator: {
    id: 'agent_creator',
    role: 'Creator',
    name: '内容协作者',
    description: '完成调研、文档、内容与方案起草，并沉淀版本化产物。',
    capabilities: ['artifact.publish', 'field.safe_update', 'context.read_card_graph'],
    mayDelegate: false,
    readonly: false,
    color: '#308c83',
  },
  Reviewer: {
    id: 'agent_reviewer',
    role: 'Reviewer',
    name: '质量审校官',
    description: '按验收标准只读审校产物，不直接修改原产物。',
    capabilities: ['artifact.review', 'pulse.diagnose_portfolio', 'checkpoint.request_approval'],
    mayDelegate: false,
    readonly: true,
    color: '#b06c38',
  },
};

export const SCENARIO_TEMPLATES: ScenarioPack[] = [
  {
    id: 'product-sprint',
    version: '1.0.0',
    title: '产品研发 Sprint',
    description: '从 Sprint 目标、需求拆解、执行到评审验收的 AI Native 研发协作链。',
    industries: ['软件', '互联网', '产品研发'],
    objectives: ['完成下一个产品迭代', '把需求转化为可执行 Sprint', '提高研发交付与验收效率'],
    lists: [
      { title: '需求池', kind: 'intake' },
      { title: '本 Sprint', kind: 'standard' },
      { title: '执行中', kind: 'standard' },
      { title: '待验收', kind: 'review' },
      { title: '已完成', kind: 'done' },
    ],
    fields: [
      {
        id: 'sprint_goal',
        name: 'Sprint 目标',
        type: 'long_text',
        fillMode: 'human',
        readOnly: true,
        purpose: '约束全部拆解，AI 不得改写',
      },
      {
        id: 'acceptance',
        name: '验收标准',
        type: 'long_text',
        fillMode: 'ai_propose_human_confirm',
        purpose: '进入待验收前必须由人确认',
      },
      {
        id: 'story_points',
        name: 'Story Points',
        type: 'number',
        fillMode: 'ai_propose_human_confirm',
        purpose: '基于历史卡片估算并展示置信区间',
      },
      {
        id: 'priority',
        name: '优先级',
        type: 'single_select',
        fillMode: 'ai',
        options: ['P0', 'P1', 'P2'],
        purpose: '按价值、紧迫度与依赖排序',
      },
      {
        id: 'dependency',
        name: '依赖卡片',
        type: 'linked_record',
        fillMode: 'ai',
        purpose: '识别与其他任务的前置关系',
      },
      {
        id: 'risk',
        name: '风险',
        type: 'single_select',
        fillMode: 'ai',
        options: ['低', '中', '高'],
        purpose: '根据停滞、阻塞与负载自动刷新',
      },
      {
        id: 'due_date',
        name: '目标日期',
        type: 'date',
        fillMode: 'human',
        purpose: '关键日期属于人类承诺',
      },
    ],
    roles: {
      Coordinator: '维护依赖、汇总站会摘要与子卡进度',
      Planner: '拆需求、补验收标准与估算',
      Creator: '撰写技术说明、测试材料与交付文档',
      Reviewer: '按验收标准只读检查证据',
    },
    automations: [
      { title: '需求缺口检查', risk: 'L1', humanCheckpoint: '自动挂起等待输入' },
      { title: '依赖与关键路径识别', risk: 'L1', humanCheckpoint: '跨团队依赖需确认' },
      { title: '站会风险摘要', risk: 'L1', humanCheckpoint: '仅生成内部摘要' },
      { title: '最终验收', risk: 'L3', humanCheckpoint: '人类确认后方可移入已完成' },
    ],
    checkpoints: ['Sprint 范围', '关键交付日期', '生产发布', '移入已完成'],
    metrics: ['需求完整率', '计划返工率', '依赖阻塞时长', 'AI 子卡一次验收率'],
  },
  {
    id: 'content-editorial',
    version: '1.0.0',
    title: '内容审稿与排期',
    description: '从选题 Brief、内容生产、事实审校到渠道发布确认的动态内容工作流。',
    industries: ['媒体', '品牌', '内容营销'],
    objectives: ['建立一周内容排期', '把选题 Brief 变成可审稿内容', '提升事实与品牌口径通过率'],
    lists: [
      { title: '选题池', kind: 'intake' },
      { title: '待起草', kind: 'standard' },
      { title: '撰写中', kind: 'standard' },
      { title: '待审稿', kind: 'review' },
      { title: '已发布', kind: 'done' },
    ],
    fields: [
      {
        id: 'audience',
        name: '目标受众',
        type: 'text',
        fillMode: 'human',
        purpose: '决定语气与信息层级',
      },
      {
        id: 'channel',
        name: '渠道与形式',
        type: 'single_select',
        fillMode: 'human',
        options: ['公众号', '社媒', '视频脚本', '邮件'],
        purpose: '约束内容形态与排期',
      },
      {
        id: 'brief',
        name: '选题 Brief',
        type: 'long_text',
        fillMode: 'human',
        purpose: '内容生产核心输入',
      },
      {
        id: 'sources',
        name: '来源与引用',
        type: 'long_text',
        fillMode: 'ai',
        purpose: '无来源内容禁止定稿',
      },
      {
        id: 'core_claim',
        name: '核心主张',
        type: 'text',
        fillMode: 'ai_propose_human_confirm',
        purpose: '从 Brief 提炼并进行人工确认',
      },
      {
        id: 'compliance_risk',
        name: '事实与合规风险',
        type: 'single_select',
        fillMode: 'ai',
        options: ['无', '待核验', '高风险'],
        purpose: '标记敏感表述和待核实事实',
      },
      {
        id: 'publish_at',
        name: '发布时间',
        type: 'date',
        fillMode: 'ai_propose_human_confirm',
        purpose: '结合渠道容量形成排期建议',
      },
    ],
    roles: {
      Coordinator: '管理跨渠道依赖与发布提醒',
      Planner: '生成内容批次、拆选题与发现空档',
      Creator: '生成提纲、初稿和渠道改写版本',
      Reviewer: '做事实、风格与合规初审',
    },
    automations: [
      { title: 'Brief 缺口检查', risk: 'L1', humanCheckpoint: '最多追问三个问题' },
      { title: '引用抽取与事实预检', risk: 'L1', humanCheckpoint: '高风险事实必须人工确认' },
      { title: '排期冲突检测', risk: 'L2', humanCheckpoint: '调整发布时间需确认' },
      { title: '外部账号发布', risk: 'L3', humanCheckpoint: '每次发布前确认内容摘要' },
    ],
    checkpoints: ['选题方向', '事实争议', '法务高风险', '外部账号发布'],
    metrics: ['Brief 到初稿时长', '首次评审通过率', '事实修正率', '逾期发布数'],
  },
  {
    id: 'hr-recruiting',
    version: '1.0.0',
    title: 'HR 招聘流程',
    description: '围绕岗位标准、面试证据与人工决策构建隐私受控的招聘管道。',
    industries: ['人力资源', '企业服务', '招聘'],
    objectives: ['启动新岗位招聘', '提升面试反馈按时率', '建立结构化招聘管道'],
    lists: [
      { title: '新岗位', kind: 'intake' },
      { title: '筛选中', kind: 'standard' },
      { title: '面试中', kind: 'standard' },
      { title: '待决策', kind: 'review' },
      { title: '已入职', kind: 'done' },
    ],
    fields: [
      {
        id: 'role_level',
        name: '岗位与职级',
        type: 'text',
        fillMode: 'human',
        purpose: '确定统一评价标准',
      },
      {
        id: 'hiring_count',
        name: '招聘人数',
        type: 'number',
        fillMode: 'human',
        purpose: '控制招聘管道容量',
      },
      {
        id: 'competencies',
        name: '必备能力',
        type: 'multi_select',
        fillMode: 'human',
        options: ['专业能力', '沟通', '协作', '领导力'],
        purpose: '面试官共同 Rubric',
      },
      {
        id: 'evidence_summary',
        name: '岗位相关证据摘要',
        type: 'long_text',
        fillMode: 'ai',
        purpose: '只提取与能力标准相关的事实',
      },
      {
        id: 'interview_score',
        name: '面试评分',
        type: 'number',
        fillMode: 'human',
        purpose: 'AI 不得代替面试官评分',
      },
      {
        id: 'candidate_stage',
        name: '候选人阶段',
        type: 'single_select',
        fillMode: 'ai_propose_human_confirm',
        options: ['筛选', '一面', '二面', 'Offer', '淘汰'],
        purpose: 'AI 只能建议阶段，不得自行决定',
      },
      {
        id: 'privacy_level',
        name: '隐私保留级别',
        type: 'single_select',
        fillMode: 'human',
        options: ['标准', '敏感', '严格'],
        purpose: '控制候选资料可见范围与保留期',
      },
    ],
    roles: {
      Coordinator: '维护管道、提醒 SLA，但不评价录用',
      Planner: '生成候选人待办和面试安排',
      Creator: '整理授权材料与内部摘要',
      Reviewer: '检查评分表是否覆盖 Rubric 与证据',
    },
    automations: [
      { title: '材料完整度检查', risk: 'L1', humanCheckpoint: '不展示无关敏感属性' },
      { title: '面试时间冲突检测', risk: 'L1', humanCheckpoint: '变更时间需招聘负责人确认' },
      { title: '评分表覆盖检查', risk: 'L2', humanCheckpoint: '不得自动决策推进或淘汰' },
      { title: 'Offer 与候选人外发', risk: 'L3', humanCheckpoint: '人类逐次审批' },
    ],
    checkpoints: ['面试评分', '推进或淘汰', 'Offer', '候选人外部沟通'],
    metrics: ['岗位到面试时长', '反馈按时率', '材料完整率', 'AI 摘要人工修改比例'],
  },
  {
    id: 'sales-pipeline',
    version: '1.0.0',
    title: '销售线索管道',
    description: '从线索分层、需求证据、跟进草稿到报价与 Forecast 审批的销售协作流。',
    industries: ['销售', 'SaaS', 'B2B'],
    objectives: ['建立销售线索管道', '提升本周跟进覆盖率', '降低 Forecast 虚高风险'],
    lists: [
      { title: '新线索', kind: 'intake' },
      { title: '待触达', kind: 'standard' },
      { title: '跟进中', kind: 'standard' },
      { title: '待审批', kind: 'review' },
      { title: '已成交', kind: 'done' },
    ],
    fields: [
      {
        id: 'lead_source',
        name: '线索来源与许可',
        type: 'text',
        fillMode: 'human',
        purpose: '明确触达与数据处理依据',
      },
      {
        id: 'account',
        name: '客户与联系人',
        type: 'linked_record',
        fillMode: 'ai_propose_human_confirm',
        purpose: 'AI 只能在已授权范围补全和关联',
      },
      {
        id: 'demand',
        name: '需求与证据',
        type: 'long_text',
        fillMode: 'ai',
        purpose: '从会谈和授权资料提炼证据',
      },
      {
        id: 'amount',
        name: '预计金额',
        type: 'number',
        fillMode: 'human',
        purpose: '财务敏感字段，AI 不自动修改',
      },
      {
        id: 'stage',
        name: '销售阶段',
        type: 'single_select',
        fillMode: 'ai_propose_human_confirm',
        options: ['初步接洽', '需求确认', '方案', '商务', '赢单'],
        purpose: '基于证据建议，由销售决定',
      },
      {
        id: 'probability',
        name: '成交概率',
        type: 'number',
        fillMode: 'ai_propose_human_confirm',
        unit: '%',
        purpose: '输出依据和置信区间',
      },
      {
        id: 'next_action',
        name: '下次动作',
        type: 'text',
        fillMode: 'ai_propose_human_confirm',
        purpose: '每次互动后形成明确 Follow-up',
      },
    ],
    roles: {
      Coordinator: '维护分层、下一步动作与销售周会摘要',
      Planner: '整理线索待办与跟进节奏',
      Creator: '生成会议材料、方案提纲和跟进草稿',
      Reviewer: '识别停滞、承诺冲突与预测虚高风险',
    },
    automations: [
      { title: '线索去重与 ICP 建议', risk: 'L1', humanCheckpoint: '合并线索需人工确认' },
      { title: '会议纪要转卡', risk: 'L2', humanCheckpoint: '写入前显示卡片预览' },
      { title: '跟进草稿', risk: 'L2', humanCheckpoint: '任何外部发送必须审批' },
      { title: '报价、折扣与 Forecast', risk: 'L3', humanCheckpoint: '逐项人工确认' },
    ],
    checkpoints: ['是否触达', '阶段与金额', '报价折扣', 'Forecast 与客户承诺'],
    metrics: ['线索整理时长', '下一步覆盖率', '超期跟进率', 'AI 草稿采纳率'],
  },
];

function timestamp(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  const randomId =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}_${randomId}`;
}

function starterCard(
  board: Board,
  list: List,
  title: string,
  pack: ScenarioPack,
): Card {
  const createdAt = timestamp();
  const doneList = board.listIds.find((id) => id.includes('done'));
  return {
    id: newId('card'),
    boardId: board.id,
    listId: list.id,
    title,
    description: `${pack.title}的示例任务。可指派 AI 队友继续拆解并推进。`,
    cardKind: 'standard',
    parentCardId: null,
    ownerId: board.ownerId,
    executorId: null,
    aiState: 'idle',
    leaseEpoch: 0,
    revision: 1,
    activeRunId: null,
    humanTakeover: false,
    taskContract: {
      objective: title,
      doneCriteria: ['交付物满足模板验收字段', '高风险动作已经人工确认'],
      writableFields: ['fields.progress', 'fields.latestSummary', 'fields.risk'],
      humanLockedFields: pack.fields
        .filter((field) => field.fillMode === 'human' || field.readOnly)
        .map((field) => `fields.${field.id}`),
      listMapping: {
        inProgressListId: board.listIds[Math.min(2, board.listIds.length - 1)],
        reviewListId: board.listIds[Math.max(0, board.listIds.length - 2)],
        doneListId: doneList,
      },
      riskLevel: 'L2',
      mayDelegate: false,
      maxDepth: 2,
    },
    fields: {
      priority: 'P1',
      risk: '低',
      progress: 0,
      latestSummary: '',
    },
    fieldVersions: {},
    artifactVersions: [],
    traceSteps: [],
    approvalGateIds: [],
    contextPacket: null,
    createdAt,
    updatedAt: createdAt,
  };
}

export interface ScenarioInstantiation {
  board: Board;
  lists: List[];
  cards: Card[];
}

export function instantiateScenario(templateId: string): ScenarioInstantiation {
  const pack = SCENARIO_TEMPLATES.find((candidate) => candidate.id === templateId);
  if (!pack) {
    throw new Error(`Unknown scenario template: ${templateId}`);
  }
  const createdAt = timestamp();
  const boardId = newId('board');
  const lists: List[] = pack.lists.map((item, position) => ({
    id: newId('list'),
    boardId,
    title: item.title,
    position,
    kind: item.kind,
  }));
  const board: Board = {
    id: boardId,
    title: pack.title,
    description: pack.description,
    ownerId: 'human_owner',
    aiConfig: {
      enabled: true,
      showAiSubcards: true,
      defaultMode: 'simulation',
      autonomyLevel: 'L2',
      maxCardCredits: 800,
      maxBoardCredits: 5000,
    },
    fieldDefinitions: pack.fields.map(
      ({ purpose: _purpose, ...definition }) => definition,
    ),
    listIds: lists.map((list) => list.id),
    cardIds: [],
    agentIds: Object.values(BUILTIN_AGENTS).map((agent) => agent.id),
    scenarioTemplateId: pack.id,
    createdAt,
    updatedAt: createdAt,
  };
  const initialTitles = [
    `完成 ${pack.title} 首个闭环`,
    '确认关键输入与验收标准',
    '安排下一轮协作与人工检查点',
  ];
  const cards = initialTitles.map((title, index) =>
    starterCard(board, lists[Math.min(index, lists.length - 1)]!, title, pack),
  );
  board.cardIds = cards.map((card) => card.id);
  return { board, lists, cards };
}

export function instantiateScenarioTemplate(templateId: string): Board {
  return instantiateScenario(templateId).board;
}

export function detectScenarioTemplate(intent: string): ScenarioPack {
  const normalized = intent.toLowerCase();
  const keywordSets: Record<string, string[]> = {
    'product-sprint': ['sprint', '研发', '产品', '需求', '开发', 'prd', '迭代', 'bug'],
    'content-editorial': ['内容', '文章', '公众号', '社媒', '选题', '审稿', '排期', '品牌'],
    'hr-recruiting': ['招聘', 'hr', '候选人', '面试', '岗位', 'offer', '入职'],
    'sales-pipeline': ['销售', '线索', '客户', 'crm', '商机', '报价', '跟进', 'forecast'],
  };
  let selected = SCENARIO_TEMPLATES[0]!;
  let bestScore = 0;
  for (const pack of SCENARIO_TEMPLATES) {
    const score = (keywordSets[pack.id] ?? []).reduce(
      (total, keyword) => total + (normalized.includes(keyword) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      selected = pack;
      bestScore = score;
    }
  }
  return selected;
}

export interface IntentBoardResult {
  board: Board;
  lists: List[];
  cards: Card[];
  matchedTemplate: ScenarioPack;
  confidence: number;
}

export function generateBoardFromIntent(intent: string): IntentBoardResult {
  const matchedTemplate = detectScenarioTemplate(intent);
  const { board, lists, cards } = instantiateScenario(matchedTemplate.id);
  board.title = intent.trim().slice(0, 48) || matchedTemplate.title;
  board.description = `由意图生成：${intent.trim() || matchedTemplate.description}`;
  board.updatedAt = timestamp();
  return {
    board,
    lists,
    cards,
    matchedTemplate,
    confidence: intent.trim().length >= 8 ? 0.86 : 0.68,
  };
}

export function getScenarioTemplate(templateId: string): ScenarioPack | undefined {
  return SCENARIO_TEMPLATES.find((pack) => pack.id === templateId);
}
