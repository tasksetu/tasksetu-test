import { useState, useEffect } from "react";
import { X, Eye, RotateCcw, Send, Info, Columns } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldRenderer } from "@/components/forms/FieldRenderer";
import {
  TaskSetuFormCard,
  TASKSETU_HEADER_GRADIENT,
  getResponsiveGridClass,
  normalizeGridColumns,
} from "@/components/forms/TaskSetuFormCard";

export function FormPreview({ form, onClose, layout }) {
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});

  const initialColumns = normalizeGridColumns(form?.settings?.layout || layout);
  const [previewColumns, setPreviewColumns] = useState(initialColumns);

  useEffect(() => {
    setPreviewColumns(normalizeGridColumns(form?.settings?.layout || layout));
  }, [form?.settings?.layout, layout]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleFieldChange = (fieldCode, value) => {
    setFormData((prev) => ({ ...prev, [fieldCode]: value }));
    if (errors[fieldCode]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[fieldCode];
        return newErrors;
      });
    }
  };

  const handleReset = () => {
    setFormData({});
    setErrors({});
  };

  const fields = form?.fields || [];
  const inputFieldCount = fields.filter(
    (f) => !["title", "label", "qr_code"].includes(f.type),
  ).length;
  const requiredFieldCount = fields.filter(
    (f) =>
      !["title", "label", "qr_code"].includes(f.type) &&
      (f.isRequired === true || f.required === true),
  ).length;

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-sm shadow-2xl border border-slate-200/80 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Preview Modal Top Chrome */}
        <div
          className="px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-white shrink-0 border-b border-white/10"
          style={{ background: TASKSETU_HEADER_GRADIENT }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-sm bg-white/15 border border-white/15 flex items-center justify-center">
              <Eye className="h-4 w-4 text-blue-100" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                  Form Preview
                </h2>
                <span className="px-2 py-0.5 rounded-sm text-[10px] font-semibold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-300/30">
                  Preview Mode
                </span>
              </div>
              <p className="text-[11px] text-blue-100/80 hidden sm:block">
                Live appearance matching your published & shared TaskSetu form
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Layout column preview switcher */}
            <div className="hidden sm:flex items-center gap-1 bg-white/10 border border-white/15 rounded-sm p-0.5">
              <Columns className="h-3.5 w-3.5 text-blue-200 mx-1.5" />
              {[1, 2, 3].map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => setPreviewColumns(cols)}
                  className={`px-2 py-1 rounded-sm text-xs font-medium transition-colors ${
                    previewColumns === cols
                      ? "bg-white text-[#1c3f90] shadow-xs"
                      : "text-blue-100 hover:bg-white/10"
                  }`}
                >
                  {cols} Col
                </button>
              ))}
            </div>

            {Object.keys(formData).length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={handleReset}
                className="h-8 px-2.5 text-xs text-blue-100 hover:text-white hover:bg-white/15 rounded-sm"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon-sm"
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="h-8 w-8 rounded-sm bg-white/10 hover:bg-white/20 text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Scrollable TaskSetu Form Canvas */}
        <div className="flex-1 overflow-y-auto bg-[#edf2f8] p-4 sm:p-8">
          <div className="max-w-3xl mx-auto space-y-4">
            <TaskSetuFormCard
              title={form?.title || "Untitled Form"}
              description={form?.description}
              badgeText="TaskSetu Form"
              fieldCount={inputFieldCount}
              requiredCount={requiredFieldCount}
              footer={
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      <span className="text-rose-500 font-semibold">*</span>{" "}
                      Indicates required fields
                    </p>
                    <Button
                      className="bg-blue-600 hover:bg-blue-700 text-white rounded-sm px-6 h-9 shadow-sm shadow-blue-600/20"
                      type="button"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Submit Form (Preview Mode)
                    </Button>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 bg-blue-50/70 border border-blue-100 rounded-sm px-3 py-2">
                    <Info className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span>
                      This is an interactive preview. Test filling out fields,
                      though responses will not be submitted.
                    </span>
                  </div>
                </div>
              }
            >
              {fields.length > 0 ? (
                <div className={getResponsiveGridClass(previewColumns)}>
                  {fields.map((field, index) => (
                    <FieldRenderer
                      key={field.id || field.field_code || index}
                      field={field}
                      value={formData[field.field_code || field.id]}
                      onChange={handleFieldChange}
                      formData={formData}
                      errors={errors[field.field_code || field.id] || []}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center border border-dashed border-slate-200 rounded-sm bg-slate-50/70">
                  <p className="text-sm font-medium text-slate-600">
                    No fields added yet
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Add fields in the Form Builder to preview them here.
                  </p>
                </div>
              )}
            </TaskSetuFormCard>

            <div className="text-center text-xs text-slate-500 pt-1">
              Powered by{" "}
              <strong className="font-semibold text-slate-700">TaskSetu</strong>
            </div>
          </div>
        </div>

        {/* Bottom subtle TaskSetu brand accent strip */}
        <div
          className="h-1.5 w-full shrink-0"
          style={{ background: TASKSETU_HEADER_GRADIENT }}
        />
      </div>
    </div>
  );
}
