export {
  buildContextPacket,
  buildTakeoverSnapshot,
  consumeBudget,
  createPayloadDigest,
  createRelayExecution,
  advanceRelayExecution,
  guardPingPong,
  requestApprovalGate,
  resolveApprovalGate,
  runRelayDemo,
  safeUpdateCardField,
} from './protocol';
export type {
  BudgetGuardInput,
  FieldUpdate,
  PingPongGuardInput,
  ProtocolErrorCode,
  ProtocolErrorShape,
  ProtocolResult,
  RelayAdvanceInput,
  RequestApprovalInput,
  ResolveApprovalInput,
  SafeUpdateCardFieldInput,
} from './protocol';
export {
  BYOK_STORAGE_KEY,
  EMPTY_BYOK_CONFIG,
  clearBYOKConfig,
  loadBYOKConfig,
  requestOpenAICompatible,
  runAIWithFallback,
  saveBYOKConfig,
  simulateAI,
} from './llmAdapter';
export type { AIRequest, AIResponse } from './llmAdapter';
