/**
 * PublicFormPage — Phase 8 & 14 Frontend Component
 *
 * Public route for external email recipients to submit attached forms without a Tasksetu account.
 * URL: /public/forms/:token
 */

import React, { useState, useEffect } from "react";
import { useParams } from "wouter";
import { CheckCircle, AlertTriangle, Send, Loader2 } from "lucide-react";
import { apiClient } from "../utils/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  TaskSetuPublicShell,
  TaskSetuFormCard,
  TASKSETU_HEADER_GRADIENT,
} from "@/components/forms/TaskSetuFormCard";

export default function PublicFormPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState(null);
  const [error, setError] = useState(null);
  const [responses, setResponses] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [isAlreadySubmitted, setIsAlreadySubmitted] = useState(false);

  useEffect(() => {
    fetchPublicForm();
  }, [token]);

  const fetchPublicForm = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/api/workflow/public/forms/${token}`);
      if (res.data?.success) {
        setFormData(res.data.data);
      } else if (res.data?.message?.toLowerCase().includes("already")) {
        setIsAlreadySubmitted(true);
      } else {
        setError(res.data?.message || "Invalid or expired form link.");
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "";
      if (err.response?.status === 409 || msg.toLowerCase().includes("already")) {
        setIsAlreadySubmitted(true);
      } else {
        setError(msg || "This form link is invalid or expired.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (fieldId, value) => {
    setResponses((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formattedResponses = Object.entries(responses).map(([fieldId, value]) => ({
        fieldId,
        value,
      }));

      const res = await apiClient.post(`/api/workflow/public/forms/${token}/submit`, {
        responses: formattedResponses,
      });

      if (res.data?.success) {
        setSubmitted(true);
      } else if (res.data?.message?.toLowerCase().includes("already")) {
        setIsAlreadySubmitted(true);
      } else {
        setError(res.data?.message || "Failed to submit form.");
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "";
      if (err.response?.status === 409 || msg.toLowerCase().includes("already")) {
        setIsAlreadySubmitted(true);
      } else {
        setError(msg || "Form submission failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-xl">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 p-10 text-center">
          <div className="w-12 h-12 rounded-sm bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Loading Form
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Preparing your TaskSetu form...
          </p>
        </div>
      </TaskSetuPublicShell>
    );
  }

  if (submitted || isAlreadySubmitted) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-lg">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
          <div
            className="px-6 py-5 text-white text-center"
            style={{ background: TASKSETU_HEADER_GRADIENT }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              TaskSetu Public Form
            </p>
          </div>
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-sm flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              {submitted ? "Submission Received!" : "Form Already Submitted"}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {submitted
                ? `Thank you for completing the form${formData?.taskTitle ? ` for "${formData.taskTitle}"` : ""}. Your response has been recorded.`
                : "Thank you! Your response for this form has already been submitted and recorded."}
            </p>
          </div>
        </div>
      </TaskSetuPublicShell>
    );
  }

  if (error) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-lg">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
          <div
            className="px-6 py-5 text-white text-center"
            style={{ background: TASKSETU_HEADER_GRADIENT }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              TaskSetu Public Form
            </p>
          </div>
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 border border-rose-200 text-rose-600 rounded-sm flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Form Unavailable</h2>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
        </div>
      </TaskSetuPublicShell>
    );
  }

  const form = formData?.form;
  const fields = form?.fields || [];
  const requiredCount = fields.filter(
    (f) => f.isRequired || f.required,
  ).length;

  return (
    <TaskSetuPublicShell maxWidthClass="max-w-2xl">
      <form onSubmit={handleSubmit}>
        <TaskSetuFormCard
          title={form?.title || formData?.taskTitle || "Form Submission"}
          description={form?.description}
          badgeText="TaskSetu Public Form"
          fieldCount={fields.length}
          requiredCount={requiredCount}
          recipientInfo={
            formData?.recipientName
              ? {
                  name: formData.recipientName,
                  email: formData.recipientEmail,
                }
              : null
          }
          footer={
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-500">
                <span className="text-rose-500 font-semibold">*</span> Indicates
                required fields
              </p>
              <Button
                type="submit"
                disabled={submitting}
                className="px-7 h-10 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-sm transition-colors flex items-center gap-2 shadow-sm shadow-blue-600/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit Form
                  </>
                )}
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            {fields.length > 0 ? (
              fields.map((field, idx) => {
                const fieldKey =
                  field.field_id ||
                  field.field_code ||
                  field.id ||
                  field._id ||
                  `field_${idx}`;
                const isRequired = field.isRequired || field.required || false;
                const helpText = field.helpText || field.description;

                return (
                  <div key={fieldKey} className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-700">
                      {field.label || "Field"}{" "}
                      {isRequired && (
                        <span className="text-rose-500 font-semibold">*</span>
                      )}
                    </label>
                    {helpText && (
                      <p className="text-xs text-slate-500">{helpText}</p>
                    )}

                    {field.type === "textarea" ? (
                      <Textarea
                        rows={3}
                        required={isRequired}
                        value={
                          responses[fieldKey] !== undefined
                            ? responses[fieldKey]
                            : field.default_value || ""
                        }
                        onChange={(e) =>
                          handleInputChange(fieldKey, e.target.value)
                        }
                        placeholder={field.placeholder || ""}
                        className="min-h-[88px] resize-y border-slate-300 bg-white rounded-sm text-slate-800 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-500/20 focus-visible:ring-offset-0"
                      />
                    ) : field.type === "dropdown" || field.type === "select" ? (
                      <select
                        required={isRequired}
                        value={
                          responses[fieldKey] !== undefined
                            ? responses[fieldKey]
                            : field.default_value || ""
                        }
                        onChange={(e) =>
                          handleInputChange(fieldKey, e.target.value)
                        }
                        className="w-full h-9 px-3 border border-slate-300 rounded-sm text-sm text-slate-800 bg-white hover:border-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition-colors"
                      >
                        <option value="">— Select an option —</option>
                        {(field.options || []).map((opt, i) => {
                          const optVal =
                            typeof opt === "object"
                              ? opt.value || opt.label
                              : opt;
                          const optLabel =
                            typeof opt === "object"
                              ? opt.label || opt.value
                              : opt;
                          return (
                            <option key={i} value={optVal}>
                              {optLabel}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <Input
                        type={
                          field.type === "number"
                            ? "number"
                            : field.type === "date"
                              ? "date"
                              : "text"
                        }
                        required={isRequired}
                        value={
                          responses[fieldKey] !== undefined
                            ? responses[fieldKey]
                            : field.default_value || ""
                        }
                        onChange={(e) =>
                          handleInputChange(fieldKey, e.target.value)
                        }
                        placeholder={field.placeholder || ""}
                        className="border-slate-300 bg-white rounded-sm text-slate-800 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-500/20 focus-visible:ring-offset-0"
                      />
                    )}
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-sm bg-slate-50/70 text-slate-500 text-sm">
                No fields configured for this form.
              </div>
            )}
          </div>
        </TaskSetuFormCard>
      </form>
    </TaskSetuPublicShell>
  );
}
