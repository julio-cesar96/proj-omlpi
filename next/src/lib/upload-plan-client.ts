import { PDF_CONTENT_TYPE } from "./upload-plan-rules";

export interface SubmitEnvioInput {
  file: File;
  localeId: number;
  nome: string;
  email: string;
  mensagem: string;
  cienteSubstituicao: boolean;
  website: string;
}

export type UploadPhase = "presigning" | "uploading" | "confirming";

export interface UploadProgress {
  phase: UploadPhase;
  percent: number;
}

export class UploadPlanError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "UploadPlanError";
    this.status = status;
    this.code = code;
  }
}

function putFileWithProgress(
  uploadUrl: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", PDF_CONTENT_TYPE);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(
          new UploadPlanError(
            "Falha ao transferir o arquivo PDF. Tente novamente.",
            xhr.status,
            "R2_UPLOAD_FAILED"
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new UploadPlanError(
          "Erro de rede ao enviar o arquivo. Verifique sua conexão e tente novamente.",
          0,
          "NETWORK_ERROR"
        )
      );
    };

    xhr.send(file);
  });
}

async function parseError(res: Response, fallback: string): Promise<UploadPlanError> {
  const json = (await res.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
  };
  return new UploadPlanError(json.message || fallback, res.status, json.code);
}

/**
 * Executa o fluxo completo de envio em 3 etapas:
 *   1. POST /api/upload-plan/presign → obtém { uploadUrl, key }
 *   2. PUT uploadUrl (direto no R2 com progresso)
 *   3. POST /api/upload-plan → confirma e cria o registro `pendente` no Strapi
 */
export async function submitPlanoEnvio(
  input: SubmitEnvioInput,
  onProgress: (progress: UploadProgress) => void
): Promise<{ id: number }> {
  onProgress({ phase: "presigning", percent: 0 });

  const presignRes = await fetch("/api/upload-plan/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      localeId: input.localeId,
      fileName: input.file.name,
      fileType: input.file.type || PDF_CONTENT_TYPE,
      fileSize: input.file.size,
      website: input.website,
    }),
  });

  if (!presignRes.ok) {
    throw await parseError(
      presignRes,
      "Não foi possível iniciar o envio do arquivo."
    );
  }

  const { uploadUrl, key } = (await presignRes.json()) as {
    uploadUrl: string;
    key: string;
  };

  onProgress({ phase: "uploading", percent: 0 });
  await putFileWithProgress(uploadUrl, input.file, (percent) => {
    onProgress({ phase: "uploading", percent });
  });

  onProgress({ phase: "confirming", percent: 100 });
  const confirmRes = await fetch("/api/upload-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key,
      localeId: input.localeId,
      arquivoNome: input.file.name,
      nome: input.nome,
      email: input.email,
      mensagem: input.mensagem,
      cienteSubstituicao: input.cienteSubstituicao,
      website: input.website,
    }),
  });

  if (!confirmRes.ok) {
    throw await parseError(
      confirmRes,
      "Não foi possível registrar o envio do plano."
    );
  }

  return confirmRes.json();
}
