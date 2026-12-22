// Only fixed, user-safe messages may cross the HTTP boundary.
export class GenerationError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

export function modelFailure(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  if (status === 429) {
    return new GenerationError("Groq reached its usage limit. Wait for your quota to reset, then retry. No page was created.", 429);
  }
  if (status === 401 || status === 403) {
    return new GenerationError("Groq denied access. Check GROQ_API_KEY and model permissions. No page was created.");
  }
  if (status === 413) {
    return new GenerationError("Groq rejected the request size. Reduce the input text or check your account limits. No page was created.", 413);
  }
  return new GenerationError("Groq could not generate the draft. Try again shortly. No page was created.");
}
