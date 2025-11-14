export type SupportedModel = 'gemini-2.0-pro' | 'gemini-2.0-flash';

export type ChatRole = 'user' | 'model' | 'function';

export interface InlineAttachment {
  id: string;
  mimeType: string;
  name: string;
  dataUrl?: string;
}

export interface BaseMessage {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: number;
  attachments?: InlineAttachment[];
}

export interface UserMessage extends BaseMessage {
  role: 'user';
  type: 'user';
}

export interface ModelMessage extends BaseMessage {
  role: 'model';
  type: 'model';
  toolCalls?: ToolCallRecord[];
}

export interface FunctionCallMessage extends BaseMessage {
  role: 'function';
  type: 'function_call';
  functionName: ToolName;
  arguments: Record<string, unknown>;
}

export interface FunctionResponseMessage extends BaseMessage {
  role: 'function';
  type: 'function_response';
  functionName: ToolName;
  result: unknown;
}

export type ChatMessage =
  | UserMessage
  | ModelMessage
  | FunctionCallMessage
  | FunctionResponseMessage;

export interface ToolCallRecord {
  id: string;
  name: ToolName;
  arguments: Record<string, unknown>;
  status: 'called' | 'completed' | 'failed';
  resultSummary?: string;
}

export interface SendPayload {
  prompt: string;
  file?: File | null;
}

export interface ToolDefinition {
  name: ToolName;
  description: string;
  parameters: Record<string, unknown>;
}

export type ToolName =
  | 'generateText'
  | 'generateTextWithGoogleSearch'
  | 'generateTextWithGoogleMaps'
  | 'generateImage'
  | 'editImage'
  | 'analyzeImage'
  | 'generateVideoFromText'
  | 'textToSpeech';

export interface ToolExecutionResult {
  name: ToolName;
  result: unknown;
}

