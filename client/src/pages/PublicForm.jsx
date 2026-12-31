import { useState, useEffect, useCallback } from "react";
import { useRoute, useLocation } from "wouter";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Send,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { FieldRenderer } from "@/components/forms/FieldRenderer";
import {
  TaskSetuPublicShell,
  TaskSetuFormCard,
  TASKSETU_HEADER_GRADIENT,
  getResponsiveGridClass,
  normalizeGridColumns,
} from "@/components/forms/TaskSetuFormCard";

export default function PublicForm() {
  const [match, params] = useRoute("/forms/public/:token");
  const [, navigate] = useLocation();
  const token = params?.token;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState(null);
  const [formData, setFormData] = useState({});
  const [errors, setErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState("");

  // CAPTCHA state
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaSvg, setCaptchaSvg] = useState("");
  const [captchaChallengeId, setCaptchaChallengeId] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaError, setCaptchaError] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [captchaVerifying, setCaptchaVerifying] = useState(false);

  // Evaluate conditional logic - Define BEFORE validateField uses it
  const evaluateConditions = useCallback((conditions, currentFormData) => {
    if (!conditions || conditions.length === 0) return true;

    const results = conditions.map((condition) => {
      const fieldValue = currentFormData[condition.field_code];

      switch (condition.operator) {
        case "==":
          return fieldValue == condition.value;
        case "!=":
          return fieldValue != condition.value;
        case ">":
          return parseFloat(fieldValue) > parseFloat(condition.value);
        case "<":
          return parseFloat(fieldValue) < parseFloat(condition.value);
        case ">=":
          return parseFloat(fieldValue) >= parseFloat(condition.value);
        case "<=":
          return parseFloat(fieldValue) <= parseFloat(condition.value);
        case "contains":
          return String(fieldValue).includes(condition.value);
        case "not_contains":
          return !String(fieldValue).includes(condition.value);
        case "is_empty":
          return !fieldValue || fieldValue === "";
        case "is_not_empty":
          return fieldValue && fieldValue !== "";
        case "in":
          return (
            Array.isArray(condition.value) &&
            condition.value.includes(fieldValue)
          );
        case "not_in":
          return (
            Array.isArray(condition.value) &&
            !condition.value.includes(fieldValue)
          );
        default:
          return true;
      }
    });

    const logicType = conditions[0]?.logic || "AND";
    return logicType === "OR"
      ? results.some((r) => r)
      : results.every((r) => r);
  }, []);

  // Load CAPTCHA challenge
  const loadCaptcha = useCallback(async () => {
    if (!token) return;
    try {
      setCaptchaLoading(true);
      setCaptchaError("");
      setCaptchaAnswer("");
      const res = await fetch(`/api/public/forms/${token}/captcha`);
      const data = await res.json();
      if (res.ok && data.success) {
        setCaptchaSvg(data.data.svgImage);
        setCaptchaChallengeId(data.data.challengeId);
      } else {
        setCaptchaError(data.message || "Failed to load CAPTCHA");
      }
    } catch (err) {
      setCaptchaError("Failed to load CAPTCHA. Please refresh.");
    } finally {
      setCaptchaLoading(false);
    }
  }, [token]);

  // Verify CAPTCHA answer
  const handleCaptchaVerify = async () => {
    if (!captchaAnswer.trim()) {
      setCaptchaError("Please enter the answer");
      return;
    }
    try {
      setCaptchaVerifying(true);
      setCaptchaError("");
      const res = await fetch(`/api/public/forms/${token}/verify-captcha`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: captchaChallengeId,
          answer: captchaAnswer.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCaptchaVerified(true);
        setCaptchaToken(data.data.captchaToken);
      } else {
        setCaptchaError(data.message || "Incorrect answer. Try again.");
        // Reload a new CAPTCHA on failure
        loadCaptcha();
      }
    } catch (err) {
      setCaptchaError("Verification failed. Please try again.");
    } finally {
      setCaptchaVerifying(false);
    }
  };

  // Fetch form by external token
  useEffect(() => {
    if (!token) {
      setErrorMessage("Invalid form link");
      setLoading(false);
      return;
    }

    const fetchForm = async () => {
      try {
        setLoading(true);
        const response = await fetch(`/api/public/forms/${token}`);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.message || "Form not found or expired");
        }

        const data = await response.json();

        if (!data.success || !data.data) {
          throw new Error("Invalid form data");
        }

        const formSchema = data.data;

        // Check if form is still active (timezone-aware using publisher's timezone)
        // Server already does the primary check; this is a client-side safeguard
        const now = new Date();
        const tz =
          formSchema.timezone ||
          Intl.DateTimeFormat().resolvedOptions().timeZone;
        const todayStr = now.toLocaleDateString("en-CA", { timeZone: tz }); // YYYY-MM-DD

        if (formSchema.start_at) {
          const startStr = new Date(formSchema.start_at).toLocaleDateString(
            "en-CA",
            { timeZone: tz },
          );
          if (todayStr < startStr) {
            throw new Error("This form is not yet available");
          }
        }

        if (formSchema.end_at) {
          const endStr = new Date(formSchema.end_at).toLocaleDateString(
            "en-CA",
            { timeZone: tz },
          );
          if (todayStr > endStr) {
            throw new Error("This form has expired");
          }
        }

        setForm(formSchema);

        // Check if CAPTCHA is required
        if (formSchema.require_captcha) {
          setCaptchaRequired(true);
        }

        // Initialize form data with default values
        const initialData = {};
        formSchema.fields?.forEach((field) => {
          if (field.default_value) {
            initialData[field.field_code || field.id] = field.default_value;
          }
        });
        setFormData(initialData);
      } catch (error) {
        console.error("Error fetching form:", error);
        setErrorMessage(error.message || "Failed to load form");
      } finally {
        setLoading(false);
      }
    };

    fetchForm();
  }, [token]);

  // Load CAPTCHA when required
  useEffect(() => {
    if (captchaRequired && !captchaVerified) {
      loadCaptcha();
    }
  }, [captchaRequired, captchaVerified, loadCaptcha]);

  // Validate a single field and return errors array
  const validateField = useCallback(
    (field, value, currentFormData) => {
      const fieldErrors = [];

      // Skip validation for display-only fields
      if (["title", "label", "qr_code"].includes(field.type)) {
        return fieldErrors;
      }

      // Check visibility condition
      const isVisible = evaluateConditions(
        field.visibility_condition,
        currentFormData,
      );
      if (!isVisible) return fieldErrors;

      // Check if enabled
      const isEnabled = evaluateConditions(
        field.enable_condition,
        currentFormData,
      );
      if (!isEnabled) return fieldErrors;

      // Required validation
      if (field.isRequired || field.required) {
        if (value === undefined || value === null || value === "") {
          fieldErrors.push(`${field.label} is required`);
        }
      }

      // Type-specific validation
      if (value !== undefined && value !== null && value !== "") {
        switch (field.type) {
          case "email":
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
              fieldErrors.push("Invalid email address");
            }
            break;

          case "phone":
            const phoneDigits = String(value).replace(/\D/g, "");
            if (phoneDigits.length < 10 || phoneDigits.length > 15) {
              fieldErrors.push("Invalid phone number");
            }
            break;

          case "url":
            try {
              new URL(value);
            } catch {
              fieldErrors.push("Invalid URL");
            }
            break;

          case "number":
          case "decimal":
            const numValue = parseFloat(value);
            // Check min - only if min is a valid number (not null, not undefined)
            if (
              field.validation?.min != null &&
              !isNaN(field.validation.min) &&
              numValue < field.validation.min
            ) {
              fieldErrors.push(`Minimum value is ${field.validation.min}`);
            }
            // Check max - only if max is a valid number (not null, not undefined)
            if (
              field.validation?.max != null &&
              !isNaN(field.validation.max) &&
              numValue > field.validation.max
            ) {
              fieldErrors.push(`Maximum value is ${field.validation.max}`);
            }
            break;
        }

        // Length validation - only if minLength/maxLength is a valid number
        if (
          field.validation?.minLength != null &&
          !isNaN(field.validation.minLength) &&
          String(value).length < field.validation.minLength
        ) {
          fieldErrors.push(
            `Minimum length is ${field.validation.minLength} characters`,
          );
        }
        if (
          field.validation?.maxLength != null &&
          !isNaN(field.validation.maxLength) &&
          String(value).length > field.validation.maxLength
        ) {
          fieldErrors.push(
            `Maximum length is ${field.validation.maxLength} characters`,
          );
        }
      }

      return fieldErrors;
    },
    [evaluateConditions],
  );

  const handleFieldChange = useCallback(
    (fieldCode, value) => {
      const newFormData = { ...formData, [fieldCode]: value };
      setFormData(newFormData);

      // Find the field being changed
      const field = form?.fields?.find(
        (f) => (f.field_code || f.id) === fieldCode,
      );

      if (field) {
        // Validate this field immediately
        const fieldErrors = validateField(field, value, newFormData);

        setErrors((prev) => {
          const newErrors = { ...prev };
          if (fieldErrors.length > 0) {
            newErrors[fieldCode] = fieldErrors;
          } else {
            delete newErrors[fieldCode];
          }
          return newErrors;
        });
      }
    },
    [formData, form, validateField],
  );

  const validateFormData = () => {
    const newErrors = {};
    let isValid = true;

    form.fields?.forEach((field) => {
      const fieldCode = field.field_code || field.id;
      const value = formData[fieldCode];

      const fieldErrors = validateField(field, value, formData);

      if (fieldErrors.length > 0) {
        newErrors[fieldCode] = fieldErrors;
        isValid = false;
      }
    });

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate form
    if (!validateFormData()) {
      setErrorMessage("Please fix the errors below");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage("");

      const response = await fetch(`/api/public/forms/${token}/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          responses: formData,
          submitted_by: null, // Anonymous submission
          captchaToken: captchaToken || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle validation errors from backend
        if (response.status === 422 && data.errors) {
          const newErrors = {};
          data.errors.forEach((err) => {
            newErrors[err.field_code] = err.message;
          });
          setErrors(newErrors);
          setErrorMessage(data.message || "Please fix the validation errors");
        } else if (response.status === 410) {
          setErrorMessage(
            "This form has expired and is no longer accepting submissions",
          );
        } else {
          setErrorMessage(data.message || "Failed to submit form");
        }
        return;
      }

      setSubmitted(true);

      // Redirect after success if configured
      if (form.settings?.redirectUrl) {
        setTimeout(() => {
          window.location.href = form.settings.redirectUrl;
        }, 2000);
      }
    } catch (error) {
      console.error("Error submitting form:", error);
      setErrorMessage(
        error.message || "Failed to submit form. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Determine grid layout
  const gridColumns = normalizeGridColumns(form?.settings?.layout);
  const fields = form?.fields || [];
  const inputFieldCount = fields.filter(
    (f) => !["title", "label", "qr_code"].includes(f.type),
  ).length;
  const requiredFieldCount = fields.filter(
    (f) =>
      !["title", "label", "qr_code"].includes(f.type) &&
      (f.isRequired === true || f.required === true),
  ).length;

  // Loading state
  if (loading) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-xl">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 p-10 text-center">
          <div className="w-12 h-12 rounded-sm bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-4">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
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

  // Error state
  if (errorMessage && !form) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-lg">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
          <div
            className="px-6 py-5 text-white text-center"
            style={{ background: TASKSETU_HEADER_GRADIENT }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              TaskSetu Form
            </p>
            <h2 className="text-xl font-bold mt-1">Form Unavailable</h2>
          </div>
          <div className="p-6 sm:p-8 space-y-5">
            <Alert variant="destructive" className="rounded-sm">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Unable to Open Form</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
            <div className="text-center">
              <Button
                variant="outline"
                onClick={() => navigate("/")}
                className="rounded-sm border-slate-300"
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Go to Home
              </Button>
            </div>
          </div>
        </div>
      </TaskSetuPublicShell>
    );
  }

  // CAPTCHA gate - show before the form if captcha is required and not yet verified
  if (captchaRequired && !captchaVerified) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-md">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
          <div
            className="px-6 py-6 text-white text-center"
            style={{ background: TASKSETU_HEADER_GRADIENT }}
          >
            <div className="w-12 h-12 rounded-sm bg-white/15 border border-white/20 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="h-6 w-6 text-blue-100" />
            </div>
            <h2 className="text-xl font-bold">Security Verification</h2>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-1">
              Please solve the challenge below to access the form
            </p>
          </div>

          <div className="p-6">
            {captchaLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <span className="ml-2 text-sm text-slate-600">
                  Loading CAPTCHA...
                </span>
              </div>
            ) : (
              <div className="space-y-4">
                {/* CAPTCHA Image */}
                <div className="flex items-center justify-center gap-3">
                  <div
                    className="border border-slate-200 rounded-sm p-2.5 bg-slate-50"
                    dangerouslySetInnerHTML={{ __html: captchaSvg }}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={loadCaptcha}
                    title="Load new CAPTCHA"
                    className="shrink-0 border-slate-300 rounded-sm"
                  >
                    <RefreshCw className="h-4 w-4 text-slate-600" />
                  </Button>
                </div>

                {/* Answer Input */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Enter the answer
                  </label>
                  <Input
                    type="text"
                    value={captchaAnswer}
                    onChange={(e) => {
                      setCaptchaAnswer(e.target.value);
                      setCaptchaError("");
                    }}
                    placeholder="Type your answer here"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCaptchaVerify();
                      }
                    }}
                    className="text-center text-base font-mono rounded-sm border-slate-300 focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-500/20"
                    autoFocus
                  />
                </div>

                {/* Error Message */}
                {captchaError && (
                  <Alert variant="destructive" className="rounded-sm">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{captchaError}</AlertDescription>
                  </Alert>
                )}

                {/* Verify Button */}
                <Button
                  onClick={handleCaptchaVerify}
                  disabled={captchaVerifying || !captchaAnswer.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-sm h-10 shadow-sm shadow-blue-600/20"
                >
                  {captchaVerifying ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    "Verify & Continue"
                  )}
                </Button>

                <p className="text-xs text-slate-400 text-center">
                  This verification helps prevent automated submissions
                </p>
              </div>
            )}
          </div>
        </div>
      </TaskSetuPublicShell>
    );
  }

  // Success state
  if (submitted) {
    return (
      <TaskSetuPublicShell maxWidthClass="max-w-xl">
        <div className="bg-white rounded-sm border border-slate-200/90 shadow-lg shadow-slate-900/5 overflow-hidden">
          <div
            className="px-6 py-5 text-white text-center"
            style={{ background: TASKSETU_HEADER_GRADIENT }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              {form?.title || "TaskSetu Form"}
            </p>
          </div>
          <div className="p-8 sm:p-10 text-center">
            <div className="w-16 h-16 bg-emerald-50 border border-emerald-200 text-emerald-600 rounded-sm flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">
              {form?.settings?.submitMessage ||
                "Thank you for your submission!"}
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              Your response has been recorded successfully.
            </p>

            {form?.settings?.showResponseSummary && (
              <div className="bg-slate-50 border border-slate-200 rounded-sm p-4 mb-6 text-left">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Your Responses
                </h3>
                <div className="space-y-2.5 text-sm">
                  {form.fields
                    ?.filter((f) => !["title", "label"].includes(f.type))
                    .map((field) => {
                      const value = formData[field.field_code || field.id];
                      if (!value) return null;
                      return (
                        <div
                          key={field.field_code || field.id}
                          className="pb-2 border-b border-slate-200/70 last:border-0 last:pb-0"
                        >
                          <span className="font-medium text-slate-700">
                            {field.label}:
                          </span>{" "}
                          <span className="text-slate-600">
                            {Array.isArray(value)
                              ? value.join(", ")
                              : String(value)}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {form?.settings?.redirectUrl ? (
              <p className="text-sm text-slate-500">Redirecting...</p>
            ) : (
              <Button
                onClick={() => window.location.reload()}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-sm px-6 shadow-sm shadow-blue-600/20"
              >
                Submit Another Response
              </Button>
            )}
          </div>
        </div>
      </TaskSetuPublicShell>
    );
  }

  // Form render
  return (
    <TaskSetuPublicShell maxWidthClass="max-w-3xl">
      <form onSubmit={handleSubmit}>
        <TaskSetuFormCard
          title={form?.title || "Untitled Form"}
          description={form?.description}
          badgeText="TaskSetu Form"
          fieldCount={inputFieldCount}
          requiredCount={requiredFieldCount}
          footer={
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-500">
                <span className="text-rose-500 font-semibold">*</span> Indicates
                required fields
              </p>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-sm px-7 h-10 shadow-sm shadow-blue-600/20"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-1.5" />
                    Submit
                  </>
                )}
              </Button>
            </div>
          }
        >
          {/* Error Alert */}
          {errorMessage && (
            <Alert variant="destructive" className="mb-5 rounded-sm">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          {/* Form Fields */}
          {fields.length > 0 ? (
            <div className={getResponsiveGridClass(gridColumns)}>
              {fields.map((field, index) => (
                <FieldRenderer
                  key={field.field_id || field.field_code || field.id || index}
                  field={field}
                  value={formData[field.field_code || field.id]}
                  onChange={handleFieldChange}
                  formData={formData}
                  errors={errors[field.field_code || field.id] || []}
                />
              ))}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-sm bg-slate-50/70">
              <p className="text-sm text-slate-500">
                No fields configured for this form.
              </p>
            </div>
          )}
        </TaskSetuFormCard>
      </form>
    </TaskSetuPublicShell>
  );
}
