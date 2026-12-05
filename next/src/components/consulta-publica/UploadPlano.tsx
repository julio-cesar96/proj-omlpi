"use client";

import { useCallback, useRef, useState } from "react";
import {
  submitPlanoEnvio,
  UploadPlanError,
  type UploadProgress,
} from "@/lib/upload-plan-client";
import {
  isPdfFileName,
  isValidEmail,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
} from "@/lib/upload-plan-rules";
import {
  UploadPlanoLocaleField,
  type SelectedUploadLocale,
} from "./UploadPlanoLocaleField";
import {
  UploadPlanoFeedbackModal,
  type UploadFeedback,
} from "./UploadPlanoFeedbackModal";

export { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB };

interface UploadPlanoProps {
  /** ID da localidade quando já vem selecionada (ex.: via PainelMunicipal) */
  localeId?: number;
  /** Nome da localidade para contexto */
  localeName?: string;
  /** Indica se a localidade já possui plano publicado */
  hasPlan?: boolean;
}

interface FormState {
  file: File | null;
  name: string;
  message: string;
  email: string;
  cienteSubstituicao: boolean;
  website: string; // honeypot anti-spam
}

interface FieldErrors {
  locale?: string;
  file?: string;
  name?: string;
  message?: string;
  email?: string;
  cienteSubstituicao?: string;
}

type SubmitStatus = "idle" | "loading" | "success" | "error";

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || isPdfFileName(file.name);
}

function validate(
  form: FormState,
  effectiveLocaleId: number | null,
  effectiveHasPlan: boolean
): FieldErrors {
  const errors: FieldErrors = {};

  if (!effectiveLocaleId) {
    errors.locale = "Selecione o município ou estado";
  }

  if (!form.file) {
    errors.file = "Selecione um arquivo PDF";
  } else if (!isPdfFile(form.file)) {
    errors.file = "O arquivo deve ser exclusivamente um PDF";
  } else if (form.file.size > MAX_UPLOAD_BYTES) {
    const sizeMB = (form.file.size / (1024 * 1024)).toFixed(2);
    errors.file = `O arquivo tem ${sizeMB} MB. O limite máximo permitido é ${MAX_UPLOAD_MB} MB.`;
  }

  if (!form.name.trim()) errors.name = "Informe seu nome";
  if (!form.email.trim()) errors.email = "Informe seu e-mail";
  else if (!isValidEmail(form.email.trim())) errors.email = "E-mail inválido";
  if (!form.message.trim()) errors.message = "Adicione uma mensagem";

  if (effectiveHasPlan && !form.cienteSubstituicao) {
    errors.cienteSubstituicao =
      "Confirme que está ciente de que este arquivo substituirá o plano atual.";
  }

  return errors;
}

export function UploadPlano({
  localeId,
  localeName,
  hasPlan = false,
}: UploadPlanoProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pickedLocale, setPickedLocale] = useState<SelectedUploadLocale | null>(
    null
  );
  const [form, setForm] = useState<FormState>({
    file: null,
    name: "",
    message: "",
    email: "",
    cienteSubstituicao: false,
    website: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [feedback, setFeedback] = useState<UploadFeedback | null>(null);

  const effectiveLocaleId = localeId ?? pickedLocale?.id ?? null;
  const effectiveLocaleName = localeName ?? pickedLocale?.name;
  const effectiveHasPlan = localeId ? hasPlan : Boolean(pickedLocale?.hasPlan);

  const handleSelectFile = (file: File | null) => {
    setForm((f) => ({ ...f, file }));
    if (!file) {
      setErrors((errs) => ({ ...errs, file: undefined }));
      return;
    }
    if (!isPdfFile(file)) {
      setErrors((errs) => ({
        ...errs,
        file: "O arquivo deve ser exclusivamente um PDF",
      }));
    } else if (file.size > MAX_UPLOAD_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
      setErrors((errs) => ({
        ...errs,
        file: `O arquivo tem ${sizeMB} MB. O limite máximo permitido é ${MAX_UPLOAD_MB} MB.`,
      }));
    } else {
      setErrors((errs) => ({ ...errs, file: undefined }));
    }
  };

  const handleField = (
    field: "name" | "email" | "message" | "website",
    value: string
  ) => {
    setForm((f) => ({ ...f, [field]: value }));
    if (field !== "website" && errors[field]) {
      setErrors((e) => ({ ...e, [field]: undefined }));
    }
  };

  const resetForm = useCallback(() => {
    setForm({
      file: null,
      name: "",
      message: "",
      email: "",
      cienteSubstituicao: false,
      website: "",
    });
    if (!localeId) setPickedLocale(null);
    setErrors({});
    setProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [localeId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fieldErrors = validate(form, effectiveLocaleId, effectiveHasPlan);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setStatus("loading");
    setFeedback(null);
    setProgress({ phase: "presigning", percent: 0 });

    try {
      await submitPlanoEnvio(
        {
          file: form.file!,
          localeId: effectiveLocaleId!,
          nome: form.name.trim(),
          email: form.email.trim(),
          mensagem: form.message.trim(),
          cienteSubstituicao: form.cienteSubstituicao,
          website: form.website,
        },
        setProgress
      );

      resetForm();
      setStatus("idle");
      setFeedback({
        type: "success",
        title: "Plano enviado com sucesso!",
        message:
          "Seu documento foi recebido e passará por avaliação da nossa equipe antes de ser publicado no mapa.",
      });
    } catch (err) {
      console.error("[UploadPlano] Erro ao enviar plano:", err);
      let errorMessage =
        "Não foi possível enviar o plano agora. Verifique sua conexão e tente novamente.";
      if (err instanceof UploadPlanError) {
        if (err.status === 413 || err.code === "FILE_TOO_LARGE") {
          errorMessage = `O arquivo enviado excede o limite máximo de ${MAX_UPLOAD_MB} MB. Por favor, comprima o PDF e tente novamente.`;
        } else {
          errorMessage = err.message;
        }
      }
      setStatus("idle");
      setProgress(null);
      setFeedback({
        type: "error",
        title: "Não foi possível enviar o plano",
        message: errorMessage,
      });
    }
  };

  const isLoading = status === "loading";
  const progressLabel =
    progress?.phase === "uploading"
      ? `Enviando arquivo... ${progress.percent}%`
      : progress?.phase === "confirming"
      ? "Registrando envio..."
      : "Preparando envio...";

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5"
      aria-label="Formulário de envio de plano municipal"
    >
      {/* Honeypot anti-spam */}
      <input
        type="text"
        name="website"
        value={form.website}
        onChange={(e) => handleField("website", e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {effectiveHasPlan
            ? `Envie uma versão atualizada do plano${effectiveLocaleName ? ` de ${effectiveLocaleName}` : ""}.`
            : "Contribua enviando o plano municipal ou estadual para nossa base de dados."}
        </p>
      </div>

      {/* Seletor de localidade (quando não veio pré-selecionada pelo PainelMunicipal) */}
      {!localeId && (
        <UploadPlanoLocaleField
          selected={pickedLocale}
          onSelect={(loc) => {
            setPickedLocale(loc);
            setForm((f) => ({ ...f, cienteSubstituicao: false }));
            setErrors((e) => ({
              ...e,
              locale: undefined,
              cienteSubstituicao: undefined,
            }));
          }}
          disabled={isLoading}
          error={errors.locale}
        />
      )}

      {/* Alerta + checkbox obrigatório quando a localidade já possui plano */}
      {effectiveHasPlan && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
          <p className="text-xs font-medium text-amber-950 leading-relaxed">
            <strong>Atenção:</strong>{" "}
            {effectiveLocaleName
              ? `${effectiveLocaleName} já possui um plano publicado`
              : "Esta localidade já possui um plano publicado"}{" "}
            em nossa base. O envio passará por revisão da equipe antes de
            substituir o documento atual.
          </p>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.cienteSubstituicao}
              disabled={isLoading}
              onChange={(e) => {
                setForm((f) => ({ ...f, cienteSubstituicao: e.target.checked }));
                if (errors.cienteSubstituicao) {
                  setErrors((errs) => ({
                    ...errs,
                    cienteSubstituicao: undefined,
                  }));
                }
              }}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-primary focus:ring-ring"
            />
            <span className="text-xs text-amber-950">
              Estou ciente de que, se aprovado pela equipe, meu arquivo
              substituirá o plano atual.{" "}
              <span className="text-destructive">*</span>
            </span>
          </label>
          {errors.cienteSubstituicao && (
            <p className="text-xs text-destructive">
              {errors.cienteSubstituicao}
            </p>
          )}
        </div>
      )}

      {/* Arquivo */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label
            htmlFor="upload-file"
            className="text-sm font-medium text-foreground"
          >
            Arquivo do plano (PDF) <span className="text-destructive">*</span>
          </label>
          <span className="text-xs text-muted-foreground">
            Limite: até {MAX_UPLOAD_MB} MB
          </span>
        </div>
        <div
          className={[
            "relative border-2 border-dashed rounded-lg p-6 text-center transition-colors",
            isLoading
              ? "opacity-60 cursor-not-allowed"
              : "cursor-pointer hover:border-primary/60",
            errors.file ? "border-destructive bg-destructive/5" : "border-border",
            form.file && !errors.file ? "border-secondary/60 bg-accent/30" : "",
          ].join(" ")}
          onClick={() => {
            if (!isLoading) fileInputRef.current?.click();
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (isLoading) return;
            const dropped = e.dataTransfer.files?.[0] ?? null;
            if (dropped) handleSelectFile(dropped);
          }}
        >
          <input
            ref={fileInputRef}
            id="upload-file"
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            disabled={isLoading}
            className="sr-only"
            aria-describedby={errors.file ? "upload-file-error" : undefined}
          />
          {form.file ? (
            <div className="space-y-1">
              <svg
                className="w-8 h-8 text-secondary mx-auto"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                />
              </svg>
              <p className="text-sm font-medium text-foreground break-all">
                {form.file.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {(form.file.size / 1024 / 1024).toFixed(2)} MB{" "}
                {isLoading ? "" : "— clique para trocar"}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <svg
                className="w-8 h-8 text-muted-foreground mx-auto"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                />
              </svg>
              <p className="text-sm text-muted-foreground">
                Clique para selecionar ou arraste o PDF aqui
              </p>
              <p className="text-xs text-muted-foreground">
                Formato PDF (máximo {MAX_UPLOAD_MB} MB)
              </p>
            </div>
          )}
        </div>
        {errors.file && (
          <p id="upload-file-error" className="text-xs text-destructive">
            {errors.file}
          </p>
        )}
      </div>

      {/* Nome */}
      <div className="space-y-1.5">
        <label
          htmlFor="upload-name"
          className="text-sm font-medium text-foreground"
        >
          Seu nome <span className="text-destructive">*</span>
        </label>
        <input
          id="upload-name"
          type="text"
          value={form.name}
          onChange={(e) => handleField("name", e.target.value)}
          disabled={isLoading}
          aria-describedby={errors.name ? "upload-name-error" : undefined}
          className={[
            "w-full px-4 py-2.5 rounded-lg border text-sm bg-input-background",
            "focus:outline-2 focus:outline-ring transition-colors",
            errors.name ? "border-destructive" : "border-border",
          ].join(" ")}
          placeholder="Nome completo"
        />
        {errors.name && (
          <p id="upload-name-error" className="text-xs text-destructive">
            {errors.name}
          </p>
        )}
      </div>

      {/* E-mail */}
      <div className="space-y-1.5">
        <label
          htmlFor="upload-email"
          className="text-sm font-medium text-foreground"
        >
          E-mail <span className="text-destructive">*</span>
        </label>
        <input
          id="upload-email"
          type="email"
          value={form.email}
          onChange={(e) => handleField("email", e.target.value)}
          disabled={isLoading}
          aria-describedby={errors.email ? "upload-email-error" : undefined}
          className={[
            "w-full px-4 py-2.5 rounded-lg border text-sm bg-input-background",
            "focus:outline-2 focus:outline-ring transition-colors",
            errors.email ? "border-destructive" : "border-border",
          ].join(" ")}
          placeholder="seu@email.com"
        />
        {errors.email && (
          <p id="upload-email-error" className="text-xs text-destructive">
            {errors.email}
          </p>
        )}
      </div>

      {/* Mensagem */}
      <div className="space-y-1.5">
        <label
          htmlFor="upload-message"
          className="text-sm font-medium text-foreground"
        >
          Mensagem <span className="text-destructive">*</span>
        </label>
        <textarea
          id="upload-message"
          value={form.message}
          onChange={(e) => handleField("message", e.target.value)}
          disabled={isLoading}
          rows={4}
          aria-describedby={errors.message ? "upload-message-error" : undefined}
          className={[
            "w-full px-4 py-2.5 rounded-lg border text-sm bg-input-background resize-none",
            "focus:outline-2 focus:outline-ring transition-colors",
            errors.message ? "border-destructive" : "border-border",
          ].join(" ")}
          placeholder="Sobre o plano, o município, ou qualquer informação relevante..."
        />
        {errors.message && (
          <p id="upload-message-error" className="text-xs text-destructive">
            {errors.message}
          </p>
        )}
      </div>

      {/* Barra de progresso do upload */}
      {isLoading && progress && (
        <div className="space-y-1.5" aria-live="polite">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{progressLabel}</span>
            {progress.phase === "uploading" && (
              <span className="font-semibold text-foreground">
                {progress.percent}%
              </span>
            )}
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{
                width:
                  progress.phase === "presigning"
                    ? "10%"
                    : `${Math.max(5, progress.percent)}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={isLoading}
        className={[
          "w-full py-3 px-6 rounded-lg font-semibold text-sm transition-all cursor-pointer",
          "focus:outline-2 focus:outline-ring",
          isLoading
            ? "bg-muted text-muted-foreground cursor-not-allowed"
            : "bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98]",
        ].join(" ")}
      >
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            {progressLabel}
          </span>
        ) : effectiveHasPlan ? (
          "Enviar versão atualizada"
        ) : (
          "Enviar plano"
        )}
      </button>

      <UploadPlanoFeedbackModal
        feedback={feedback}
        onClose={() => setFeedback(null)}
      />
    </form>
  );
}
