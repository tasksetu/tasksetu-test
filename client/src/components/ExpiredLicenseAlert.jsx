import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, Users, X } from "lucide-react";

export const STORAGE_KEY = "expiredLicenseWarning";
export const SHOWN_KEY = "expiredLicenseWarningShown";

/**
 * Helper to store or clear expired license warning on login/logout
 * and notify ExpiredLicenseAlert via CustomEvent.
 */
export function triggerExpiredLicenseWarning(warningData) {
  if (!warningData) {
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(SHOWN_KEY);
    return;
  }
  const payload = {
    ...warningData,
    loginAt: Date.now(),
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  sessionStorage.removeItem(SHOWN_KEY);
  window.dispatchEvent(
    new CustomEvent("expiredLicenseWarning", {
      detail: payload,
    })
  );
}

/**
 * Reads the warning triggered after a successful org-admin login.
 * Shows a popup 5 seconds after login, and only one time.
 * Actions:
 *   • OK           → dismiss (clears warning and records shown)
 *   • Manage Users → navigate to /admin/users + dismiss
 */
export default function ExpiredLicenseAlert() {
  const [warning, setWarning] = useState(null);
  const [location, navigate] = useLocation();
  const timerRef = useRef(null);

  const scheduleWarning = (warningData, delayMs = 5000) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      // Check that it hasn't already been shown or dismissed
      const alreadyShown = sessionStorage.getItem(SHOWN_KEY) === "true";
      if (!alreadyShown) {
        setWarning(warningData);
        sessionStorage.setItem(SHOWN_KEY, "true");
      }
    }, delayMs);
  };

  useEffect(() => {
    // 1. Listen for login event from Login.jsx
    const handleLoginWarning = (e) => {
      const data = e.detail;
      if (!data) return;

      const alreadyShown = sessionStorage.getItem(SHOWN_KEY) === "true";
      if (!alreadyShown) {
        scheduleWarning(data, 5000);
      }
    };

    window.addEventListener("expiredLicenseWarning", handleLoginWarning);

    // 2. Check sessionStorage on mount (only for recent login within 30s that was interrupted/reloaded before 5s)
    const alreadyShown = sessionStorage.getItem(SHOWN_KEY) === "true";
    if (!alreadyShown) {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        try {
          const data = JSON.parse(raw);
          const loginAt = data.loginAt;
          if (loginAt && typeof loginAt === "number") {
            const elapsed = Date.now() - loginAt;
            if (elapsed < 30000) {
              const remaining = Math.max(0, 5000 - elapsed);
              scheduleWarning(data, remaining);
            } else {
              // Stale login warning, do not show on late page reloads
              sessionStorage.removeItem(STORAGE_KEY);
            }
          }
        } catch (_) {
          sessionStorage.removeItem(STORAGE_KEY);
        }
      }
    }

    return () => {
      window.removeEventListener("expiredLicenseWarning", handleLoginWarning);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const dismiss = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.setItem(SHOWN_KEY, "true");
    setWarning(null);
  };

  const handleManageUsers = () => {
    dismiss();
    navigate("/admin/users");
  };

  // Do not show modal on public auth routes
  const isAuthRoute =
    location === "/login" ||
    location === "/register" ||
    location === "/super-admin/login";

  if (!warning || isAuthRoute) return null;

  const hasExpiredLicenses =
    Array.isArray(warning.expiredLicenses) &&
    warning.expiredLicenses.length > 0;
  const licenseNames = hasExpiredLicenses
    ? warning.expiredLicenses.map((l) => l.name).join(", ")
    : null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={dismiss}
      />

      {/* Dialog */}
      <div className="relative z-10 w-full max-w-md bg-white rounded-sm shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header strip */}
        <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 flex items-start gap-3">
          <div className="flex-shrink-0 mt-0.5 bg-white/20 rounded-sm p-2">
            <AlertTriangle className="h-5 w-5 text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-white font-semibold text-base leading-tight">
              Licence Expired
            </h2>
            <p className="text-amber-100 text-sm mt-0.5">
              Action required — free users are blocked
            </p>
          </div>
          <button
            onClick={dismiss}
            className="flex-shrink-0 text-white/70 hover:text-white transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {hasExpiredLicenses ? (
            <p className="text-gray-700 text-sm leading-relaxed">
              Your organisation&apos;s{" "}
              <span className="font-semibold text-gray-900">
                &ldquo;{licenseNames}&rdquo;
              </span>{" "}
              licence has expired and the grace period has ended.
            </p>
          ) : (
            <p className="text-gray-700 text-sm leading-relaxed font-medium">
              {warning.message ||
                "Your organisation's licence has expired and the grace period has ended."}
            </p>
          )}

          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-sm px-4 py-3 text-sm text-red-800">
            <Users className="h-4 w-4 mt-0.5 shrink-0 text-red-500" />
            <span>
              All free (Explore) users in your organisation have been{" "}
              <strong>blocked from logging in</strong>. Renew your subscription
              or reassign paid licences to restore their access.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 pb-5 flex gap-3 justify-end">
          <button
            onClick={dismiss}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-sm transition-colors"
          >
            OK
          </button>
          <button
            onClick={handleManageUsers}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-sm transition-colors flex items-center gap-2"
          >
            <Users className="h-4 w-4" />
            Manage Users
          </button>
        </div>
      </div>
    </div>
  );
}
