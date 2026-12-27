const defaultMessages = {
  400: 'Dados incompletos.',
  401: 'Token não informado.',
  403: 'Você não tem autorização necessária para continuar.',
  404: 'Dados não encontrados.',
  406: 'Dados inválidos.',
  422: 'Informações já existem no banco de dados.',
  429: 'Muitas requisições. Tente novamente mais tarde.',
  500: 'Erro interno do servidor.',
  502: 'Erro ao salvar ou buscar dados.',
};

type StatusCode = keyof typeof defaultMessages;

const defaultCodes: Record<StatusCode, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  406: 'NOT_ACCEPTABLE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_SERVER_ERROR',
  502: 'BAD_GATEWAY',
};

export class AppError extends Error {
  readonly statusCode: StatusCode;
  readonly code: string;

  constructor(
    statusCode: StatusCode,
    message = defaultMessages[statusCode],
    code = defaultCodes[statusCode],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}
