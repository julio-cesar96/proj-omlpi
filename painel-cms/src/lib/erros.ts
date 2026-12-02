/**
 * Tradução das respostas de erro do Strapi v3 em mensagens úteis para o usuário.
 *
 * O Strapi devolve erros em inglês e em formatos diferentes:
 *  - Boom simples:        { statusCode, error, message: "Forbidden" }
 *  - users-permissions:   { message: [{ messages: [{ id: "Auth.form.error.invalid", message }] }] }
 *  - Validação de modelo: { message: "ValidationError", data: { errors: { campo: ["..."] } } }
 *  - Controllers nossos:  { message: "Senha atual incorreta." } (já em português, status 400)
 *  - Nginx (413/502/504): HTML, sem JSON
 *
 * Regra: a mensagem final é "<contexto> <motivo>", ex.:
 *   "Erro ao criar usuário. Este e-mail já está em uso por outro usuário."
 */

/** Ids de erro do plugin users-permissions (Strapi v3) → português. */
const MENSAGENS_POR_ID: Record<string, string> = {
  'Auth.form.error.invalid': 'E-mail ou senha incorretos.',
  'Auth.form.error.blocked': 'Esta conta está bloqueada. Fale com um administrador.',
  'Auth.form.error.confirmed': 'Esta conta ainda não foi confirmada. Fale com um administrador.',
  'Auth.form.error.email.provide': 'Informe o e-mail.',
  'Auth.form.error.password.provide': 'Informe a senha.',
  'Auth.form.error.email.format': 'O e-mail informado não é válido.',
  'Auth.form.error.email.taken': 'Este e-mail já está em uso por outro usuário.',
  'Auth.form.error.username.taken': 'Este nome de usuário já está em uso.',
  'Auth.form.error.role.notFound': 'Perfil de acesso não encontrado.',
  'Auth.form.error.ratelimit': 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.',
  'Auth.form.error.password.local':
    'Esta conta não usa senha local. Fale com um administrador.',
};

/** Mensagens em inglês do próprio Strapi/Koa que não devem chegar ao usuário. */
const MENSAGENS_EM_INGLES = new Set([
  'An internal server error occurred',
  'Internal Server Error',
  'Bad Request',
  'Forbidden',
  'Unauthorized',
  'Invalid token.',
  'Not Found',
  'Too Many Requests',
  'Too many attempts, please try again in a minute.',
  'ValidationError',
  'Payload Too Large',
]);

export const MENSAGEM_SEM_CONEXAO =
  'Não foi possível falar com o servidor. Verifique sua conexão com a internet e tente de novo.';

function mensagemPorStatus(status: number): string {
  if (status === 400) return 'O servidor recusou os dados enviados. Revise os campos e tente de novo.';
  if (status === 401) return 'Sua sessão expirou. Faça login novamente.';
  if (status === 403)
    return 'Seu perfil não tem permissão para esta ação. Se precisar dela, fale com um administrador.';
  if (status === 404) return 'O item não foi encontrado. Ele pode ter sido excluído — atualize a página.';
  if (status === 409) return 'Já existe um registro com esses dados.';
  if (status === 413) return 'O arquivo é grande demais para ser enviado.';
  if (status === 429) return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.';
  if (status === 502 || status === 503 || status === 504)
    return 'O servidor está fora do ar ou demorou demais para responder. Tente de novo em alguns minutos.';
  if (status >= 500)
    return 'O servidor teve um problema e não concluiu a operação. Tente de novo; se continuar, avise o suporte.';
  return 'Não foi possível concluir a operação.';
}

interface CorpoErroStrapi {
  message?: unknown;
  data?: unknown;
}

/** Extrai o primeiro { id, message } do formato aninhado do users-permissions. */
function extrairIdAninhado(valor: unknown): { id?: string; message?: string } | null {
  if (!Array.isArray(valor)) return null;
  const primeiro = valor[0] as { messages?: Array<{ id?: string; message?: string }> } | undefined;
  return primeiro?.messages?.[0] ?? null;
}

/** Lista os campos de um erro de validação de modelo do Strapi v3. */
function extrairCamposInvalidos(data: unknown): string[] {
  const errors = (data as { errors?: Record<string, unknown> } | undefined)?.errors;
  return errors && typeof errors === 'object' ? Object.keys(errors) : [];
}

/** Determina o motivo do erro a partir do status e do corpo (já parseado ou null). */
export function motivoDoErro(status: number, corpo: unknown): string {
  const { message, data } = (corpo ?? {}) as CorpoErroStrapi;

  const aninhado = extrairIdAninhado(message) ?? extrairIdAninhado(data);
  if (aninhado?.id && MENSAGENS_POR_ID[aninhado.id]) return MENSAGENS_POR_ID[aninhado.id];

  if (message === 'ValidationError') {
    const campos = extrairCamposInvalidos(data);
    if (campos.length > 0) return `Verifique os campos: ${campos.join(', ')}.`;
  }

  // Mensagem própria (controllers customizados respondem 400 em português).
  if (
    typeof message === 'string' &&
    message.trim() !== '' &&
    status < 500 &&
    !MENSAGENS_EM_INGLES.has(message)
  ) {
    return message;
  }

  return mensagemPorStatus(status);
}

/** Junta o contexto da ação com o motivo: "Erro ao salvar. <motivo>". */
export function comporMensagem(contexto: string, motivo: string): string {
  const base = contexto.trim();
  if (!base) return motivo;
  return `${/[.!?]$/.test(base) ? base : `${base}.`} ${motivo}`;
}

/**
 * Lê o corpo de uma resposta de erro e devolve a mensagem para o usuário.
 * Uso: `if (!res.ok) throw new Error(await mensagemDeErro(res, 'Erro ao salvar FAQ.'));`
 */
export async function mensagemDeErro(res: Response, contexto: string): Promise<string> {
  let corpo: unknown = null;
  try {
    corpo = await res.json();
  } catch {
    // corpo vazio ou HTML (ex.: 413/502 do Nginx) — decide só pelo status
  }
  return comporMensagem(contexto, motivoDoErro(res.status, corpo));
}

/** Texto de um erro capturado em `catch`, para exibir em toast/alerta. */
export function textoDoErro(err: unknown, padrao = 'Não foi possível concluir a operação.'): string {
  return err instanceof Error && err.message ? err.message : padrao;
}
