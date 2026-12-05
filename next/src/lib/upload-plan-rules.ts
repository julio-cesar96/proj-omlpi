/**
 * Regras do envio de planos — compartilhadas entre client (UploadPlano) e
 * rotas server-side (/api/upload-plan/*). Não importar nada server-only aqui.
 */

export const MAX_UPLOAD_MB = 50;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export const PDF_CONTENT_TYPE = "application/pdf";

/** Prefixo de todos os objetos de envio no bucket R2. */
export const ENVIO_KEY_PREFIX = "envios/";

/** Limites de texto dos campos do formulário (anti-abuso). */
export const MAX_NOME_CHARS = 200;
export const MAX_EMAIL_CHARS = 200;
export const MAX_MENSAGEM_CHARS = 5000;

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isPdfFileName(name: string): boolean {
  return name.toLowerCase().endsWith(".pdf");
}
