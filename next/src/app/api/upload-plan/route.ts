import { NextRequest, NextResponse } from "next/server";

export const MAX_UPLOAD_MB = 4;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/**
 * POST /api/upload-plan
 *
 * Proxy multipart para OMLPI_API_URL/upload_plan.
 * Necessário porque OMLPI_API_URL é server-only e não pode ser exposta no client.
 *
 * Campos obrigatórios (multipart/form-data): file (PDF), name, message, email.
 * Confirmado em omlpi-api/public/openapi.yaml §/upload_plan.
 */
export async function POST(request: NextRequest) {
  const omlpiUrl = process.env.OMLPI_API_URL;
  if (!omlpiUrl) {
    console.error("[api/upload-plan] OMLPI_API_URL não configurada no ambiente.");
    return NextResponse.json(
      { code: "SERVER_CONFIG_ERROR", message: "Configuração de servidor incompleta" },
      { status: 500 }
    );
  }

  // Verificação inicial rápida por Content-Length se o header estiver disponível
  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > MAX_UPLOAD_BYTES + 1024 * 512) {
    return NextResponse.json(
      {
        code: "FILE_TOO_LARGE",
        message: `O arquivo excede o limite máximo permitido de ${MAX_UPLOAD_MB} MB.`,
        maxSizeMB: MAX_UPLOAD_MB,
      },
      { status: 413 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (err) {
    console.error("[api/upload-plan] Erro ao ler multipart/form-data:", err);
    return NextResponse.json(
      { code: "INVALID_PAYLOAD", message: "Payload inválido — esperado multipart/form-data" },
      { status: 400 }
    );
  }

  // Valida campos obrigatórios antes de encaminhar
  const file = formData.get("file");
  const name = formData.get("name");
  const message = formData.get("message");
  const email = formData.get("email");

  if (!file || !name || !message || !email) {
    return NextResponse.json(
      {
        code: "MISSING_REQUIRED_FIELDS",
        message: "Campos obrigatórios ausentes: file, name, message, email",
      },
      { status: 400 }
    );
  }

  if (file instanceof File) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          code: "FILE_TOO_LARGE",
          message: `O arquivo enviado (${(file.size / (1024 * 1024)).toFixed(2)} MB) excede o limite máximo de ${MAX_UPLOAD_MB} MB.`,
          maxSizeMB: MAX_UPLOAD_MB,
        },
        { status: 413 }
      );
    }

    if (file.type && !file.type.includes("pdf")) {
      return NextResponse.json(
        { code: "INVALID_FILE_TYPE", message: "O arquivo deve ser exclusivamente do tipo PDF." },
        { status: 415 }
      );
    }
  }

  try {
    const upstream = await fetch(
      `${omlpiUrl.replace(/\/$/, "")}/upload_plan`,
      {
        method: "POST",
        body: formData,
        // Não definir Content-Type — o fetch monta o boundary corretamente
      }
    );

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      console.error(
        `[api/upload-plan] Erro no upstream (${upstream.status}):`,
        text.slice(0, 1000)
      );

      if (upstream.status === 413) {
        return NextResponse.json(
          {
            code: "FILE_TOO_LARGE",
            message: `O arquivo excede o limite aceito pelo servidor externo (${MAX_UPLOAD_MB} MB).`,
            maxSizeMB: MAX_UPLOAD_MB,
          },
          { status: 413 }
        );
      }

      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          message: "Não foi possível processar o envio do plano no momento. Tente novamente mais tarde.",
        },
        { status: upstream.status }
      );
    }

    const data = await upstream.json();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("[api/upload-plan] Falha ao conectar ao servidor upstream:", err);
    return NextResponse.json(
      {
        code: "GATEWAY_ERROR",
        message: "Não foi possível conectar ao servidor de processamento. Tente novamente mais tarde.",
      },
      { status: 502 }
    );
  }
}
