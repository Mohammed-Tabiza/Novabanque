import {
  CopilotRuntime,
  type CopilotServiceAdapter,
  type CopilotRuntimeChatCompletionRequest,
  type CopilotRuntimeChatCompletionResponse,
  copilotRuntimeNextJSAppRouterEndpoint,
} from "@copilotkit/runtime";

const runtime = new CopilotRuntime({
  remoteEndpoints: [
    { url: process.env.AGENT_URL ?? "http://localhost:8000/adk" },
  ],
});

const fallbackAdapter: CopilotServiceAdapter = {
  name: "RemoteFallbackAdapter",
  provider: "openai",
  model: "minimax-m2.5:cloud",
  async process(
    request: CopilotRuntimeChatCompletionRequest,
  ): Promise<CopilotRuntimeChatCompletionResponse> {
    return { threadId: request.threadId ?? `thread-${Date.now()}` };
  },
};

const { handleRequest } = copilotRuntimeNextJSAppRouterEndpoint({
  runtime,
  serviceAdapter: fallbackAdapter,
  endpoint: "/api/copilotkit",
});

export const POST = async (req: Request) => handleRequest(req);
