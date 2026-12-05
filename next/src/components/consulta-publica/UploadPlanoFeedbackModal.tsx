"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export interface UploadFeedback {
  type: "success" | "error";
  title: string;
  message: string;
}

interface Props {
  feedback: UploadFeedback | null;
  onClose: () => void;
}

export function UploadPlanoFeedbackModal({ feedback, onClose }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!feedback) return;
    buttonRef.current?.focus();

    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [feedback, onClose]);

  if (!feedback || typeof document === "undefined") return null;

  const isSuccess = feedback.type === "success";

  return createPortal(
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-feedback-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-foreground/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Card centralizado */}
      <div className="relative w-full max-w-md rounded-2xl bg-white border border-border shadow-2xl p-6 sm:p-7 text-center space-y-4">
        <div
          className={[
            "w-14 h-14 rounded-full flex items-center justify-center mx-auto",
            isSuccess ? "bg-emerald-100 text-emerald-700" : "bg-destructive/10 text-destructive",
          ].join(" ")}
        >
          {isSuccess ? (
            <svg
              className="w-7 h-7"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 12.75l6 6 9-13.5"
              />
            </svg>
          ) : (
            <svg
              className="w-7 h-7"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
              />
            </svg>
          )}
        </div>

        <div className="space-y-1.5">
          <h3
            id="upload-feedback-title"
            className="text-lg font-extrabold text-foreground"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            {feedback.title}
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {feedback.message}
          </p>
        </div>

        <button
          ref={buttonRef}
          type="button"
          onClick={onClose}
          className={[
            "w-full py-2.5 px-5 rounded-xl font-semibold text-sm transition-all cursor-pointer",
            "focus:outline-2 focus:outline-ring",
            isSuccess
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "bg-foreground text-white hover:opacity-90",
          ].join(" ")}
        >
          {isSuccess ? "Entendi" : "Fechar e tentar novamente"}
        </button>
      </div>
    </div>,
    document.body
  );
}
