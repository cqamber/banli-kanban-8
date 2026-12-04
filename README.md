# 板栗看板 8.0

板栗看板 8.0 的 AI Native 协作层。当前仓库处于 Stage 1：已交付 React 19 + TypeScript + Vite 6
工程骨架、GitHub Pages 流水线，以及与 UI 解耦的 AI 协作协议、归一化 Zustand Store、
四套场景模板和 Vitest 护栏测试。

## 本地命令

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
```

## Stage 2 消费入口

```ts
import {
  AGENT_ROLES,
  AI_RUN_STATES,
  BUILTIN_AGENTS,
  SCENARIO_TEMPLATES,
  advanceRelayExecution,
  consumeBudget,
  createRelayExecution,
  generateBoardFromIntent,
  resolveApprovalGate,
  runAIWithFallback,
  safeUpdateCardField,
  selectCompatibleViewCards,
  selectPendingApprovals,
  selectVisibleBoardCards,
  useKanbanStore,
} from './src';
```

### 协议模块

- `safeUpdateCardField`：统一 Tool Gateway 写入；执行 `leaseEpoch`/Run 单写锁校验与字段白名单。
- `requestApprovalGate` / `resolveApprovalGate`：审批载荷摘要、TOCTOU 防护、驳回和人工接管。
- `consumeBudget`：卡片/看板 Credits 与 Run 轮次硬熔断。
- `guardPingPong`：同一对 Agent 超过两次委派反弹后打开 `PING_PONG_CIRCUIT_OPEN`。
- `createRelayExecution` / `advanceRelayExecution` / `runRelayDemo`：Coordinator、Planner、Creator、Reviewer 接力链路。

### 数据与状态

- `SCENARIO_TEMPLATES`：产品研发 Sprint、内容审稿与排期、HR 招聘、销售线索管道。
- `generateBoardFromIntent`：一句话意图匹配场景并生成可运行看板。
- `createSeedData`：覆盖人类任务、AI 母子卡、待审批、等待输入和多版本待验收的演示数据。
- `useKanbanStore`：Zustand 归一化实体 Store，使用 localStorage + IndexedDB 双重持久化。
- `selectCompatibleViewCards`：表格、甘特、统计视图默认过滤 `ai_subcard`。
- `selectVisibleBoardCards`：关闭 AI 层后隐藏 AI 子卡与全部 AI 运行态。

### BYOK

`loadBYOKConfig` / `saveBYOKConfig` 仅将 OpenAI 兼容接口配置保存在浏览器 `localStorage`。
`runAIWithFallback` 在未配置 Key、请求失败或网络异常时自动降级为本地仿真引擎。

## 运行态契约

AI 运行态严格为：`idle`、`running`、`waiting_input`、`waiting_approval`、`blocked`、
`ready_for_review`。不存在 AI `done` 状态；移入“已完成”必须由人类验收或审批放行。

内置角色严格为：`Coordinator`、`Planner`、`Creator`、`Reviewer`。
