/** The problem code an `ApiError` carries, read structurally since this package cannot import it. */
export function problemCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}

/** Whether the API refused the call because there is no Cuewise session to make it with. */
export function isNoSessionProblem(error: unknown): boolean {
  const code = problemCode(error);
  return code === 'invalid_token' || code === 'unauthorized';
}
