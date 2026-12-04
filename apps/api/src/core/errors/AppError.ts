import { ERROR_CODES, type ApiErrorDetail, type ErrorCode } from '@alumninet/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly isOperational: boolean;
  public readonly details?: ApiErrorDetail[];

  constructor(params: {
    message: string;
    statusCode: number;
    code: ErrorCode;
    isOperational?: boolean;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'AppError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.isOperational = params.isOperational ?? true;
    this.details = params.details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message: string, details?: ApiErrorDetail[]): AppError {
    return new AppError({
      message,
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      details,
    });
  }

  static unauthorized(message = 'Authentication required', code: ErrorCode = ERROR_CODES.UNAUTHORIZED): AppError {
    return new AppError({ message, statusCode: 401, code });
  }

  static forbidden(message = 'Insufficient permissions', code: ErrorCode = ERROR_CODES.FORBIDDEN): AppError {
    return new AppError({ message, statusCode: 403, code });
  }

  static notFound(message = 'Resource not found'): AppError {
    return new AppError({ message, statusCode: 404, code: ERROR_CODES.NOT_FOUND });
  }

  static conflict(message: string): AppError {
    return new AppError({ message, statusCode: 409, code: ERROR_CODES.CONFLICT });
  }

  static tooManyRequests(message = 'Too many requests, please try again later'): AppError {
    return new AppError({ message, statusCode: 429, code: ERROR_CODES.RATE_LIMITED });
  }
}
