import { STRAPI_URL } from './api';
import { MENSAGEM_SEM_CONEXAO, mensagemDeErro } from './erros';

export interface AuthPayload {
  identifier: string;
  password: string;
}

export interface StrapiRole {
  id: number;
  name: string;
  description?: string;
  type?: string;
}

export interface StrapiUser {
  id: number;
  username: string;
  email: string;
  provider?: string;
  confirmed?: boolean;
  blocked?: boolean;
  role?: StrapiRole;
}

export interface AuthResponse {
  jwt: string;
  user: StrapiUser;
}

export async function loginUser(payload: AuthPayload): Promise<AuthResponse> {
  let res: Response;
  try {
    res = await fetch(`${STRAPI_URL}/auth/local`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(MENSAGEM_SEM_CONEXAO);
  }

  if (!res.ok) {
    // Sem contexto: no login o motivo já basta ("E-mail ou senha incorretos.").
    throw new Error(await mensagemDeErro(res, ''));
  }

  return res.json();
}
