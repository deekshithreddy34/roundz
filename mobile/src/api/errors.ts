/** An API error carrying the server's message (e.g. "That username is taken") and status. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
