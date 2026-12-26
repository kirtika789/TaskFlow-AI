import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const API_REVISION = '2026-05-20';
const ATTEMPT_TIMEOUT_MS = 45_000;

const FAILURES = {
  AI_NOT_CONFIGURED: [
    503,
    'The AI assistant is not set up yet. Add GEMINI_API_KEY to server/.env.',
  ],
  AI_KEY_REJECTED: [503, 'Google rejected the AI key. Check GEMINI_API_KEY in server/.env.'],
  AI_RATE_LIMITED: [
    429,
    'The free AI limit has been reached. Wait a few minutes, or try tomorrow.',
  ],
  AI_UNAVAILABLE: [503, 'The AI service is busy right now. Please try again in a minute.'],
  AI_TIMEOUT: [504, 'The AI service took too long to answer. Please try again.'],
  AI_BLOCKED: [
    422,
    'The AI service declined this request. Try describing the project differently.',
  ],
  AI_INVALID_RESPONSE: [
    502,
    'The AI answer was incomplete or unreadable. Nothing was saved to your board. Please try again.',
  ],
  AI_FAILED: [502, 'The AI service could not handle this request. Please try again later.'],
};
/** Problems with one model that another model may not have. */
const TRY_FALLBACK = new Set(['AI_RATE_LIMITED', 'AI_UNAVAILABLE', 'AI_TIMEOUT']);
const BLOCK_CODES = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'content_blocked',
]);

export const aiError = (code) => new AppError(FAILURES[code][0], code, FAILURES[code][1]);
export const isAIConfigured = () => Boolean(env.GEMINI_API_KEY);

/** Google returns `{ error }` from the model service and `[{ error }]` from its gateway. */
function classifyFailure(status, body) {
  const error = (Array.isArray(body) ? body[0] : body)?.error ?? {};
  const code = String(error.code ?? '').toLowerCase();
  const keyInvalid = error.details?.some((detail) => detail.reason === 'API_KEY_INVALID');
  if (keyInvalid || status === 401 || status === 403) return 'AI_KEY_REJECTED';
  if (BLOCK_CODES.has(code)) return 'AI_BLOCKED';
  if (status === 429) return 'AI_RATE_LIMITED';
  if (status === 408 || status === 504) return 'AI_TIMEOUT';
  if (status >= 500) return 'AI_UNAVAILABLE';
  return 'AI_FAILED';
}

function readOutput(body) {
  if (BLOCK_CODES.has(String(body?.error?.code ?? '').toLowerCase())) throw aiError('AI_BLOCKED');
  // "incomplete" means the output limit was reached, so the JSON is cut off.
  if (body?.status !== 'completed') throw aiError('AI_INVALID_RESPONSE');
  const text = (body.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('');
  try {
    return JSON.parse(text);
  } catch {
    throw aiError('AI_INVALID_RESPONSE');
  }
}

async function requestModel(model, { instructions, input, schema }) {
  let response;
  let body;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
        'Api-Revision': API_REVISION,
      },
      body: JSON.stringify({
        model,
        store: false,
        system_instruction: instructions,
        input,
        response_format: { type: 'text', mime_type: 'application/json', schema },
        generation_config: { thinking_level: 'low', max_output_tokens: 12_000 },
      }),
      signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
    });
    body = await response.json().catch((error) => {
      if (error.name === 'TimeoutError') throw error;
      return null;
    });
  } catch (error) {
    throw aiError(error.name === 'TimeoutError' ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE');
  }
  if (!response.ok) {
    const failure = classifyFailure(response.status, body);
    // The status and category are enough to diagnose; prompts and keys stay out of the log.
    logger.warn(`Gemini ${model} answered ${response.status} (${failure})`);
    throw aiError(failure);
  }
  return readOutput(body);
}

/** Returns unvalidated JSON and the model that wrote it. Failures always throw. */
export async function generateJson(request) {
  if (!isAIConfigured()) throw aiError('AI_NOT_CONFIGURED');
  const { GEMINI_MODEL: primary, GEMINI_FALLBACK_MODEL: fallback } = env;
  try {
    return { model: primary, output: await requestModel(primary, request) };
  } catch (error) {
    if (!TRY_FALLBACK.has(error.code) || fallback === primary) throw error;
    return { model: fallback, output: await requestModel(fallback, request) };
  }
}
