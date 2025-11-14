import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { SendPayload, SupportedModel } from '../types';
import { modelOptions } from '../services/geminiService';

interface PromptInputProps {
  isLoading: boolean;
  onSend: (payload: SendPayload) => Promise<void> | void;
  selectedModel: SupportedModel;
  onModelChange: (model: SupportedModel) => void;
}

function PromptInput({ isLoading, onSend, selectedModel, onModelChange }: PromptInputProps) {
  const [prompt, setPrompt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt.trim() && !file) {
      return;
    }

    await onSend({ prompt: prompt.trim(), file });
    setPrompt('');
    setFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextFile = event.target.files?.[0] ?? null;
    setFile(nextFile);
    setPreviewUrl(nextFile ? URL.createObjectURL(nextFile) : null);
  };

  return (
    <form className="prompt-input" onSubmit={handleSubmit}>
      <div className="prompt-toolbar">
        <label className="model-picker" htmlFor="model">
          Modelo
          <select
            id="model"
            value={selectedModel}
            onChange={(event) => onModelChange(event.target.value as SupportedModel)}
            disabled={isLoading}
          >
            {modelOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="file-picker">
          <span>Anexar imagem</span>
          <input type="file" accept="image/*" onChange={handleFileChange} disabled={isLoading} />
        </label>
      </div>

      <textarea
        placeholder="Descreva sua intenção..."
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        disabled={isLoading}
      />

      {previewUrl && (
        <div className="preview">
          <img src={previewUrl} alt="Pré-visualização do anexo" />
        </div>
      )}

      <button type="submit" disabled={isLoading || (!prompt.trim() && !file)}>
        {isLoading ? 'Enviando...' : 'Enviar'}
      </button>
    </form>
  );
}

export default PromptInput;
