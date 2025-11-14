import {
  ChatSession,
  Content,
  GenerateContentResponse,
  GenerativeModel,
  GoogleGenerativeAI,
  Part,
  Tool,
} from '@google/generative-ai';
import {
  ChatMessage,
  FunctionCallMessage,
  FunctionResponseMessage,
  InlineAttachment,
  SupportedModel,
  ToolDefinition,
  ToolExecutionResult,
  ToolName,
  UserMessage,
} from '../types';

const DEFAULT_TEXT_MODEL: SupportedModel = 'gemini-2.0-pro';
const globalEnv = (typeof process !== 'undefined' && process.env) || {};
const browserEnv =
  (typeof window !== 'undefined' && ((window as unknown) as Record<string, string>)) || {};
const apiKey =
  globalEnv.GOOGLE_API_KEY || globalEnv.VITE_GEMINI_API_KEY || browserEnv.VITE_GEMINI_API_KEY;

const getId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
};

const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

export const modelOptions: { id: SupportedModel; label: string }[] = [
  { id: 'gemini-2.0-pro', label: 'Gemini 2.0 Pro' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
];

export const toolDefinitions: ToolDefinition[] = [
  {
    name: 'generateText',
    description: 'Útil para responder perguntas gerais ou continuar a conversa em linguagem natural.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'O texto solicitado pelo usuário.' },
        model: {
          type: 'string',
          description: 'Modelo opcional a ser usado para geração de texto.',
          enum: modelOptions.map((m) => m.id),
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generateTextWithGoogleSearch',
    description:
      'Útil quando o usuário precisa de informações atualizadas ou em tempo real obtidas a partir da Busca do Google.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Consulta ou pergunta que deve ser enviada ao Google Search.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generateTextWithGoogleMaps',
    description: 'Útil para encontrar lugares, rotas ou informações baseadas em geolocalização usando Google Maps.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Descrição do local, rota ou informação geográfica.' },
        location: { type: 'string', description: 'Cidade ou região opcional para refinar a busca.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generateImage',
    description: 'Útil quando o usuário deseja criar ou gerar uma nova imagem a partir de texto.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Descrição da imagem a ser criada.' },
        aspectRatio: { type: 'string', description: 'Razão de aspecto opcional, ex: 16:9, 1:1.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'editImage',
    description: 'Útil quando o usuário envia uma imagem e deseja realizar uma modificação específica.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Instruções de edição.' },
        imageBase64: {
          type: 'string',
          description: 'Imagem em Base64 a ser editada, se não for usar a última imagem enviada pelo usuário.',
        },
        mimeType: { type: 'string', description: 'MIME type da imagem Base64 fornecida.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'analyzeImage',
    description: 'Útil quando o usuário envia uma imagem e faz perguntas ou solicita análises sobre ela.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Pergunta ou instrução sobre a imagem.' },
        imageBase64: {
          type: 'string',
          description: 'Imagem em Base64 para análise, caso o agente precise referenciar explicitamente.',
        },
        mimeType: { type: 'string', description: 'Tipo da imagem (ex: image/png).' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generateVideoFromText',
    description: 'Útil para criar um vídeo curto a partir de um prompt de texto detalhado.',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Descrição do vídeo desejado.' },
        duration: { type: 'number', description: 'Duração aproximada em segundos.' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'textToSpeech',
    description: 'Útil para converter texto em áudio que pode ser ouvido pelo usuário.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Texto que deve ser narrado.' },
        voice: { type: 'string', description: 'Voz ou idioma desejado.' },
      },
      required: ['text'],
    },
  },
];

export const geminiTools: Tool[] = [
  {
    functionDeclarations: toolDefinitions.map(({ name, description, parameters }) => ({
      name,
      description,
      parameters,
    })),
  },
];

const imagePlaceholder =
  'https://placehold.co/512x512/1e1e1e/ffffff.png?text=Imagem+indisponivel';

type ToolExecutor = (args: Record<string, unknown>) => Promise<ToolExecutionResult>;

const toolExecutors: Record<ToolName, ToolExecutor> = {
  async generateText(args) {
    const prompt = String(args.prompt ?? '');
    const model = String(args.model ?? DEFAULT_TEXT_MODEL) as SupportedModel;
    const text = await runTextModel(prompt, model);
    return { name: 'generateText', result: text };
  },
  async generateTextWithGoogleSearch(args) {
    const prompt = String(args.prompt ?? '');
    const text = await runTextModel(prompt, DEFAULT_TEXT_MODEL, [{ googleSearch: {} }]);
    return { name: 'generateTextWithGoogleSearch', result: text };
  },
  async generateTextWithGoogleMaps(args) {
    const prompt = [args.prompt, args.location].filter(Boolean).join('\n');
    const text = await runTextModel(prompt, DEFAULT_TEXT_MODEL, [{ googleMaps: {} }]);
    return { name: 'generateTextWithGoogleMaps', result: text };
  },
  async generateImage(args) {
    const prompt = String(args.prompt ?? '');
    const aspectRatio = String(args.aspectRatio ?? '1:1');
    const result = await runImageModel(prompt, aspectRatio);
    return { name: 'generateImage', result };
  },
  async editImage(args) {
    const prompt = String(args.prompt ?? '');
    const imageBase64 = String(args.imageBase64 ?? '');
    const mimeType = String(args.mimeType ?? 'image/png');
    const result = await runImageEdit(prompt, imageBase64, mimeType);
    return { name: 'editImage', result };
  },
  async analyzeImage(args) {
    const prompt = String(args.prompt ?? '');
    const imageBase64 = String(args.imageBase64 ?? '');
    const mimeType = String(args.mimeType ?? 'image/png');
    const analysis = await runImageAnalysis(prompt, imageBase64, mimeType);
    return { name: 'analyzeImage', result: analysis };
  },
  async generateVideoFromText(args) {
    const prompt = String(args.prompt ?? '');
    const duration = Number(args.duration ?? 10);
    const result = await runVideo(prompt, duration);
    return { name: 'generateVideoFromText', result };
  },
  async textToSpeech(args) {
    const text = String(args.text ?? args.prompt ?? '');
    const voice = String(args.voice ?? 'pt-BR-Neural2-A');
    const result = await runTextToSpeech(text, voice);
    return { name: 'textToSpeech', result };
  },
};

export async function executeTool(name: ToolName, args: Record<string, unknown>) {
  const executor = toolExecutors[name];
  if (!executor) {
    throw new Error(`Ferramenta ${name} não implementada.`);
  }
  return executor(args);
}

export function ensureClient(): GoogleGenerativeAI {
  if (!genAI) {
    throw new Error('API key do Gemini não encontrada. Defina GOOGLE_API_KEY ou VITE_GEMINI_API_KEY.');
  }
  return genAI;
}

function getModel(modelId: SupportedModel): GenerativeModel {
  return ensureClient().getGenerativeModel({ model: modelId });
}

async function runTextModel(
  prompt: string,
  modelId: SupportedModel,
  tools?: Tool[],
) {
  if (!prompt.trim()) {
    return 'Nenhum prompt fornecido.';
  }
  const model = tools?.length
    ? ensureClient().getGenerativeModel({ model: modelId, tools })
    : getModel(modelId);
  const response = await model.generateContent(prompt);
  return response.response?.text() ?? 'Sem resposta do modelo.';
}

async function runImageModel(prompt: string, aspectRatio: string) {
  try {
    const model = ensureClient().getGenerativeModel({ model: 'imagen-3.0' });
    const response = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { aspectRatio },
    });
    const images = response.response?.candidates?.[0]?.content?.parts?.filter((part) => part.inlineData);
    if (!images || images.length === 0) {
      return { url: imagePlaceholder, prompt };
    }
    const data = images[0].inlineData;
    return {
      base64: data?.data,
      mimeType: data?.mimeType ?? 'image/png',
      prompt,
    };
  } catch (error) {
    console.warn('Erro ao gerar imagem', error);
    return { url: imagePlaceholder, prompt };
  }
}

async function runImageEdit(prompt: string, imageBase64: string, mimeType: string) {
  if (!imageBase64) {
    return 'Nenhuma imagem fornecida para edição.';
  }
  try {
    const model = ensureClient().getGenerativeModel({ model: 'imagen-3.0' });
    const response = await model.generateContent([
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { data: imageBase64, mimeType } },
        ],
      },
    ]);
    return response.response?.text() ?? 'Edição concluída.';
  } catch (error) {
    console.warn('Erro ao editar imagem', error);
    return 'Não foi possível editar a imagem.';
  }
}

async function runImageAnalysis(prompt: string, imageBase64: string, mimeType: string) {
  try {
    const model = getModel('gemini-2.0-pro');
    const parts: Part[] = [{ text: prompt }];
    if (imageBase64) {
      parts.push({ inlineData: { data: imageBase64, mimeType } });
    }
    const response = await model.generateContent({ contents: [{ role: 'user', parts }] });
    return response.response?.text() ?? 'Sem resposta.';
  } catch (error) {
    console.warn('Erro ao analisar imagem', error);
    return 'Não foi possível analisar a imagem.';
  }
}

async function runVideo(prompt: string, duration: number) {
  return {
    status: 'queued',
    prompt,
    duration,
    note:
      'A API de vídeo não está disponível neste ambiente. Este retorno demonstra como a resposta seria estruturada.',
  };
}

async function runTextToSpeech(text: string, voice: string) {
  return {
    audioUrl: null,
    voice,
    text,
    note: 'Integração TTS deve ser implementada com a API Google TTS ou AudioLM.',
  };
}

export function serializeMessagesToHistory(messages: ChatMessage[]): Content[] {
  return messages.map((message) => {
    if (message.role === 'user') {
      return {
        role: 'user',
        parts: buildUserParts(message as UserMessage),
      };
    }
    if (message.role === 'model') {
      return {
        role: 'model',
        parts: [{ text: message.content }],
      };
    }
    const functionMessage = message as FunctionCallMessage | FunctionResponseMessage;
    if (functionMessage.type === 'function_call') {
      return {
        role: 'model',
        parts: [
          {
            functionCall: {
              name: functionMessage.functionName,
              args: JSON.stringify(functionMessage.arguments ?? {}),
            },
          },
        ],
      };
    }
    return {
      role: 'function',
      parts: [
        {
          functionResponse: {
            name: functionMessage.functionName,
            response: functionMessage.result ?? {},
          },
        },
      ],
    };
  });
}

export function buildUserParts(message: UserMessage): Part[] {
  const parts: Part[] = [{ text: message.content }];
  (message.attachments ?? []).forEach((attachment) => {
    if (attachment.dataUrl?.startsWith('data:')) {
      const base64 = attachment.dataUrl.split(',')[1];
      parts.push({ inlineData: { data: base64, mimeType: attachment.mimeType } });
    }
  });
  return parts;
}

export function fileToAttachment(file: File): Promise<InlineAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        id: getId(),
        mimeType: file.type,
        name: file.name,
        dataUrl: reader.result as string,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function startAgentChat(modelId: SupportedModel, history: Content[]): Promise<ChatSession> {
  const model = ensureClient().getGenerativeModel({ model: modelId, tools: geminiTools });
  return model.startChat({ history, tools: geminiTools });
}

export function createFunctionResponsePart(name: ToolName, response: unknown): Part {
  return {
    functionResponse: {
      name,
      response,
    },
  };
}

export function createFunctionCallPart(name: ToolName, args: Record<string, unknown>): Part {
  return {
    functionCall: {
      name,
      args: JSON.stringify(args ?? {}),
    },
  };
}

export function extractFunctionCalls(result: GenerateContentResponse) {
  const calls: { name: ToolName; args: Record<string, unknown> }[] = [];
  const candidates = result.response?.candidates ?? [];
  for (const candidate of candidates) {
    const parts = candidate.content?.parts ?? [];
    for (const part of parts) {
      if (part.functionCall) {
        const parsedArgs = (() => {
          if (!part.functionCall?.args) return {};
          if (typeof part.functionCall.args === 'string') {
            try {
              return JSON.parse(part.functionCall.args);
            } catch (error) {
              console.warn('Falha ao converter argumentos da função.', error);
              return {};
            }
          }
          return part.functionCall.args as Record<string, unknown>;
        })();
        calls.push({
          name: part.functionCall.name as ToolName,
          args: parsedArgs,
        });
      }
    }
  }
  return calls;
}

