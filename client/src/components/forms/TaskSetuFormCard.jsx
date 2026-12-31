import React from "react";
import { ShieldCheck, FileText } from "lucide-react";

/**
 * Shared TaskSetu form styling tokens and layout components used across
 * FormPreview, PublicForm (/forms/public/:token), and PublicFormPage (/public/forms/:token)
 * so previewed and published/shared forms stay 100% visually consistent with the TaskSetu theme.
 */

export const TASKSETU_HEADER_GRADIENT =
  "linear-gradient(135deg, #20439a 0%, #1c3f90 48%, #143474 100%)";

export function TaskSetuPublicShell({
  children,
  maxWidthClass = "max-w-3xl",
  showFooter = true,
}) {
  return (
    <div className="min-h-screen bg-[#edf2f8] flex flex-col">
      {/* Top subtle TaskSetu brand accent strip */}
      <div
        className="h-1.5 w-full shrink-0"
        style={{ background: TASKSETU_HEADER_GRADIENT }}
      />

      <main className="flex-1 w-full py-6 sm:py-10 px-4">
        <div className={`w-full ${maxWidthClass} mx-auto`}>{children}</div>
      </main>

      {showFooter && (
        <footer className="py-5 px-4 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-sm bg-white/80 border border-slate-200/80 shadow-xs text-xs text-slate-500">
            <span
              className="w-2 h-2 rounded-sm"
              style={{ background: "#20439a" }}
            />
            <span>
              Powered by{" "}
              <strong className="font-semibold text-slate-700">TaskSetu</strong>
            </span>
          </div>
        </footer>
      )}

      {/* Bottom subtle TaskSetu brand accent strip */}
      <div
        className="h-1.5 w-full shrink-0"
        style={{ background: TASKSETU_HEADER_GRADIENT }}
      />
    </div>
  );
}

export function TaskSetuFormCard({
  title,
  description,
  badgeText = "TaskSetu Form",
  recipientInfo = null,
  fieldCount = null,
  requiredCount = null,
  headerExtra = null,
  children,
  footer = null,
  className = "",
}) {
  return (
    <div
      className={`bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden ${className}`}
    >
      {/* Branded Navy-to-Royal-Blue Header matching TaskSetu Sidebar */}
      <div
        className="relative px-6 py-6 sm:px-8 sm:py-7 text-white overflow-hidden"
        style={{ background: TASKSETU_HEADER_GRADIENT }}
      >
        {/* Subtle decorative ambient highlight */}
        <div
          className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-15"
          style={{
            background:
              "radial-gradient(circle, rgba(147,197,253,0.9) 0%, transparent 70%)",
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-20 -left-12 w-48 h-48 rounded-full opacity-10"
          style={{
            background:
              "radial-gradient(circle, rgba(255,255,255,0.9) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm bg-white/15 backdrop-blur-xs border border-white/15 text-[11px] font-semibold uppercase tracking-wider text-blue-50">
              <FileText className="w-3.5 h-3.5 text-blue-200" />
              <span>{badgeText}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {typeof fieldCount === "number" && fieldCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-white/10 text-[11px] font-medium text-blue-100 border border-white/10">
                  {fieldCount} {fieldCount === 1 ? "Field" : "Fields"}
                  {typeof requiredCount === "number" && requiredCount > 0 && (
                    <span className="text-blue-200">
                      · {requiredCount} Required
                    </span>
                  )}
                </span>
              )}
              {headerExtra}
            </div>
          </div>

          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-snug">
              {title || "Untitled Form"}
            </h1>
            {description && (
              <p className="text-sm text-blue-100/90 mt-1.5 leading-relaxed max-w-2xl whitespace-pre-line">
                {description}
              </p>
            )}
          </div>

          {recipientInfo && (
            <div className="mt-1 inline-flex items-center gap-2 self-start text-xs text-blue-50 bg-white/12 border border-white/15 rounded-sm px-3 py-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-200 shrink-0" />
              <span>
                Recipient: <strong>{recipientInfo.name}</strong>
                {recipientInfo.email ? ` (${recipientInfo.email})` : ""}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Form Body */}
      <div className="p-6 sm:p-8">{children}</div>

      {/* Optional Card Footer */}
      {footer && (
        <div className="px-6 py-4 sm:px-8 sm:py-5 bg-slate-50/80 border-t border-slate-200/80">
          {footer}
        </div>
      )}
    </div>
  );
}

export function getResponsiveGridClass(columns = 1) {
  if (columns === 3) {
    return "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-5";
  }
  if (columns === 2) {
    return "grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-5";
  }
  return "grid grid-cols-1 gap-y-5";
}

export function normalizeGridColumns(layoutValue) {
  if (layoutValue === "2-columns" || layoutValue === "2-column") return 2;
  if (layoutValue === "3-columns" || layoutValue === "3-column") return 3;
  return 1;
}
