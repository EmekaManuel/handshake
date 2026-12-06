export class HttpError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 429 | 502 | 503 | 504,
    public readonly code: string,
    message: string,
  ) {
    super(message)
  }
}
