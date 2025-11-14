import { useCallback, useState } from 'react';
import { ChatSession } from '@google/generative-ai';
import PromptInput from './components/PromptInput';
import {
  ChatMessage,
  FunctionCallMessage,
  FunctionResponseMessage,
  ModelMessage,
  SendPayload,
  SupportedModel,
  ToolName,
  UserMessage,
} from './types';
import {
  buildUserParts,
  executeTool,
  extractFunctionCalls,
  fileToAttachment,
  serializeMessagesToHistory,
  startAgentChat,
} from './services/geminiService';

const getId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedModel, setSelectedModel] = useState<SupportedModel>('gemini-2.0-pro');
  const [isLoading, setIsLoading] = useState(false);

  const appendMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => [...prev, message]);
  }, []);

  const handleSend = useCallback(
    async ({ prompt, file }: SendPayload) => {
      if (!prompt.trim() && !file) {
        return;
      }

      setIsLoading(true);

      const attachment = file ? await fileToAttachment(file) : undefined;
      const userMessage: UserMessage = {
        id: getId(),
        role: 'user',
        type: 'user',
        content: prompt,
        timestamp: Date.now(),
        attachments: attachment ? [attachment] : undefined,
      };

      appendMessage(userMessage);

      try {
        const history = serializeMessagesToHistory(messages);
        const chat = await startAgentChat(selectedModel, history);
        const response = await chat.sendMessage([{ role: 'user', parts: buildUserParts(userMessage) }]);
        await processChatResponse(response, chat);
      } catch (error) {
        console.error('Erro no loop do agente:', error);
        const errorMessage: ModelMessage = {
          id: getId(),
          role: 'model',
          type: 'model',
          content: 'Ops! Não consegui concluir sua solicitação. Tente novamente em instantes.',
          timestamp: Date.now(),
        };
        appendMessage(errorMessage);
      } finally {
        setIsLoading(false);
      }
    },
    [appendMessage, messages, selectedModel],
  );

  const processChatResponse = useCallback(
    async (response: Awaited<ReturnType<ChatSession['sendMessage']>>, chat: ChatSession) => {
      let currentResponse = response;
      let safetyCounter = 0;

      while (safetyCounter < 8) {
        safetyCounter += 1;
        const functionCalls = currentResponse ? extractFunctionCalls(currentResponse) : [];

        if (functionCalls.length === 0) {
          const finalText = currentResponse.response?.text?.() ?? 'Sem resposta do modelo.';
          const modelMessage: ModelMessage = {
            id: getId(),
            role: 'model',
            type: 'model',
            content: finalText,
            timestamp: Date.now(),
          };
          appendMessage(modelMessage);
          break;
        }

        for (const call of functionCalls) {
          const args = call.args ?? {};
          const callMessage: FunctionCallMessage = {
            id: getId(),
            role: 'function',
            type: 'function_call',
            content: `Chamando ${call.name}`,
            timestamp: Date.now(),
            functionName: call.name as ToolName,
            arguments: args,
          };
          appendMessage(callMessage);

          try {
            const execution = await executeTool(call.name as ToolName, args);
            const responseMessage: FunctionResponseMessage = {
              id: getId(),
              role: 'function',
              type: 'function_response',
              content:
                typeof execution.result === 'string'
                  ? execution.result
                  : JSON.stringify(execution.result, null, 2),
              timestamp: Date.now(),
              functionName: execution.name,
              result: execution.result,
            };
            appendMessage(responseMessage);

            currentResponse = await chat.sendMessage({
              role: 'function',
              parts: [
                {
                  functionResponse: {
                    name: execution.name,
                    response: execution.result,
                  },
                },
              ],
            });
          } catch (error) {
            console.error('Erro ao executar ferramenta', error);
            const errorResponse: FunctionResponseMessage = {
              id: getId(),
              role: 'function',
              type: 'function_response',
              content: 'Erro ao executar ferramenta.',
              timestamp: Date.now(),
              functionName: call.name as ToolName,
              result: { error: (error as Error).message },
            };
            appendMessage(errorResponse);
            currentResponse = await chat.sendMessage({
              role: 'function',
              parts: [
                {
                  functionResponse: {
                    name: call.name,
                    response: { error: (error as Error).message },
                  },
                },
              ],
            });
          }
        }
      }
    },
    [appendMessage],
  );

  return (
    <div className="app">
      <header>
        <h1>Jarvis Autônomo</h1>
      </header>

      <main>
        <ul className="messages">
          {messages.map((message) => (
            <li key={message.id} className={`message ${message.role}`}>
              <span className="meta">
                {message.role === 'user' && 'Você'}
                {message.role === 'model' && 'Jarvis'}
                {message.role === 'function' && message.type === 'function_call' && `→ ${message.functionName}`}
                {message.role === 'function' && message.type === 'function_response' && `✓ ${message.functionName}`}
              </span>
              <p>{message.content}</p>
            </li>
          ))}
        </ul>
      </main>

      <PromptInput
        isLoading={isLoading}
        onSend={handleSend}
        selectedModel={selectedModel}
        onModelChange={setSelectedModel}
      />
    </div>
  );
}

export default App;
