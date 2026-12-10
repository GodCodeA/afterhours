export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function getHttpStatus(error: unknown): number {
  if (typeof error !== "object" || error === null) {
    return 500;
  }

  if (
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    return error.statusCode;
  }

  if ("code" in error) {
    if (error.code === "P2002") {
      return 409;
    }

    if (error.code === "P2003" || error.code === "P2025") {
      return 404;
    }
  }

  if (
    "status" in error &&
    typeof error.status === "number" &&
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status <= 599
  ) {
    return error.status;
  }

  return 500;
}
