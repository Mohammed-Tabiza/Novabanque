import {
  CopilotRuntime,
  OpenAIAdapter,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";
import OpenAI from "openai";

// Client OpenAI pointant vers Ollama (API compatible)
const ollama = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434/v1",
  apiKey: process.env.OLLAMA_API_KEY ?? "ollama", // valeur quelconque, Ollama n'en a pas besoin
});

const serviceAdapter = new OpenAIAdapter({
  openai: ollama,
  model: process.env.OLLAMA_MODEL ?? "minimax-m2.5:cloud",
});

const runtime = new CopilotRuntime({
  remoteEndpoints: [
    { url: process.env.AGENT_URL ?? "http://localhost:8000/adk" },
  ],
});

const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
  runtime,
  serviceAdapter,
  endpoint: "/api/copilotkit",
});

export const POST = async (req: Request) => handleRequest(req);