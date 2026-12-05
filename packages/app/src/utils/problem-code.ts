/** The problem code an `ApiError` carries, read structurally since this package cannot import it. */
export function problemCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}
