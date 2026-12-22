// What each Claude model accepts and returns, for ai-read-radiograph.
// Same rules as the clinic repository's _shared/ai-runtime.ts.
//
// Pure module (no Deno globals) so it can be unit-tested under Vitest.

// Opus 4.5 retires on 22 Jan 2027.
export const PRIMARY_MODEL = "claude-opus-5-5";
// Also answers when the primary gives no usable reading: its tool call can be forced.
export const FALLBACK_MODEL = "claude-sonnet-4-6";

/**
 * The model-dependent part of a request that must answer through one tool.
 * Opus 5.5 refuses a forced tool call (HTTP 400), counts about a third more
 * tokens for the same text, and always thinks; thinking counts toward max_tokens.
 */
export function claudeRequest(model: string, systemPrompt: string, toolName: string): Record<string, unknown> {
  const system = (text: string) => [{ type: "text", text, cache_control: { type: "ephemeral" } }];
  if (model !== PRIMARY_MODEL) {
    return { max_tokens: 3072, system: system(systemPrompt), tool_choice: { type: "tool", name: toolName } };
  }
  return {
    max_tokens: 12_000,
    system: system(
      `${systemPrompt}\n\nAnswer by calling the tool "${toolName}" exactly once with the complete result. Do not reply in prose.`,
    ),
    output_config: { effort: "medium" },
    tool_choice: { type: "auto", disable_parallel_tool_use: true },
  };
}

/**
 * The reading in a Claude response, or null when there is none to trust: no tool
 * call, a refusal, a cut-off answer, or no findings list. None of these may read
 * as "nothing abnormal".
 */
export function extractClaudeStructured(data: unknown, toolName: string): Record<string, unknown> | null {
  const { stop_reason, content } = (data ?? {}) as { stop_reason?: string; content?: Array<Record<string, unknown>> };
  if (stop_reason === "refusal" || stop_reason === "max_tokens" || !Array.isArray(content)) return null;
  const input = content.find((b) => b?.type === "tool_use" && b?.name === toolName)?.input as
    | Record<string, unknown>
    | undefined;
  return Array.isArray(input?.findings) ? input! : null;
}
