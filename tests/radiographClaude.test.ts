import { describe, expect, it } from 'vitest';
import {
  claudeRequest,
  extractClaudeStructured,
  FALLBACK_MODEL,
  PRIMARY_MODEL,
} from '../supabase/functions/ai-read-radiograph/claude.ts';

const TOOL = 'report_radiograph_findings';

describe('claudeRequest', () => {
  it('never forces the tool on Opus 5.5 and leaves it room to think', () => {
    const body = claudeRequest(PRIMARY_MODEL, 'rules', TOOL) as any;
    expect(body.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(body.output_config).toEqual({ effort: 'medium' });
    expect(body.max_tokens).toBe(12000);
    expect(body.system[0].text).toContain(`calling the tool "${TOOL}" exactly once`);
    expect(body).not.toHaveProperty('thinking');
  });

  it('keeps the request Sonnet 4.6 always had', () => {
    expect(claudeRequest(FALLBACK_MODEL, 'rules', TOOL)).toEqual({
      max_tokens: 3072,
      system: [{ type: 'text', text: 'rules', cache_control: { type: 'ephemeral' } }],
      tool_choice: { type: 'tool', name: TOOL },
    });
  });
});

describe('extractClaudeStructured', () => {
  const clean = { findings: [], summary: 'No actionable findings.' };
  const answer = (input: unknown, stop_reason = 'tool_use') => ({
    stop_reason,
    content: [{ type: 'thinking', thinking: '' }, { type: 'tool_use', name: TOOL, input }],
  });

  it('reads the tool call behind a thinking block', () => {
    expect(extractClaudeStructured(answer(clean), TOOL)).toEqual(clean);
  });

  it('never turns a missing, refused or cut-off answer into a clean radiograph', () => {
    for (const bad of [
      null,
      { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"summary":"prose"}' }] },
      { stop_reason: 'refusal', content: [] },
      answer(clean, 'max_tokens'),
      answer({ summary: 'no findings list' }),
    ]) {
      expect(extractClaudeStructured(bad, TOOL)).toBeNull();
    }
  });
});
