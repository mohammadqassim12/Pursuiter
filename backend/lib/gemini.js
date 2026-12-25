import { GoogleGenAI } from "@google/genai";

const DEFAULT_MODEL = "gemini-flash-latest";

export function createGeminiGenerator({ apiKey, model = DEFAULT_MODEL }) {
  if (!apiKey) return null;
  const client = new GoogleGenAI({ apiKey });

  return async (prompt) => {
    const response = await client.models.generateContent({
      model,
      contents: prompt,
    });
    return response.text;
  };
}
