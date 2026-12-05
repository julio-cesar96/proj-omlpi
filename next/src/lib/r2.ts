import "server-only";

import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PDF_CONTENT_TYPE } from "./upload-plan-rules";

/**
 * lib/r2.ts — Cliente do Cloudflare R2 (API compatível com S3). Server-only.
 *
 * Bucket de quarentena dos planos enviados pelo site (`observa-planos-pendentes`).
 * Credenciais nunca vão para o client: o navegador só recebe URLs pré-assinadas
 * de curta duração.
 */

let client: S3Client | null = null;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[r2] Variável de ambiente ${name} não configurada.`);
  }
  return value;
}

function getClient(): S3Client {
  if (client) return client;
  const accountId = requireEnv("R2_ACCOUNT_ID");
  client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
    },
  });
  return client;
}

function getBucket(): string {
  return requireEnv("R2_BUCKET_NAME");
}

/**
 * URL pré-assinada de PUT. Content-Type e Content-Length entram na assinatura:
 * o navegador não consegue enviar um arquivo de outro tipo ou tamanho.
 */
export async function presignPdfUpload(
  key: string,
  sizeBytes: number,
  expiresInSeconds = 600
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: getBucket(),
    Key: key,
    ContentType: PDF_CONTENT_TYPE,
    ContentLength: sizeBytes,
  });
  return getSignedUrl(getClient(), command, {
    expiresIn: expiresInSeconds,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
}

/** URL pré-assinada de GET para visualizar o PDF no navegador (inline). */
export async function presignPdfDownload(
  key: string,
  expiresInSeconds = 300
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: getBucket(),
    Key: key,
    ResponseContentType: PDF_CONTENT_TYPE,
    ResponseContentDisposition: "inline",
  });
  return getSignedUrl(getClient(), command, { expiresIn: expiresInSeconds });
}

export interface R2ObjectInfo {
  sizeBytes: number;
  contentType: string | undefined;
}

/** Metadados do objeto, ou null se ele não existir. */
export async function headObject(key: string): Promise<R2ObjectInfo | null> {
  try {
    const res = await getClient().send(
      new HeadObjectCommand({ Bucket: getBucket(), Key: key })
    );
    return { sizeBytes: res.ContentLength ?? 0, contentType: res.ContentType };
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata
      ?.httpStatusCode;
    if (status === 404) return null;
    throw err;
  }
}

/** Lê o objeto inteiro (ou um intervalo de bytes) como Uint8Array. */
export async function getObjectBytes(
  key: string,
  range?: string
): Promise<Uint8Array> {
  const res = await getClient().send(
    new GetObjectCommand({ Bucket: getBucket(), Key: key, Range: range })
  );
  if (!res.Body) throw new Error(`[r2] Objeto sem conteúdo: ${key}`);
  return res.Body.transformToByteArray();
}

/** Confere a assinatura "%PDF-" nos primeiros bytes do arquivo. */
export async function hasPdfSignature(key: string): Promise<boolean> {
  const head = await getObjectBytes(key, "bytes=0-4");
  return new TextDecoder().decode(head) === "%PDF-";
}
