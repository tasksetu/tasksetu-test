import React from "react";
import { Link, useLocation } from "wouter";
import {
  HardDrive,
  Sliders,
  ShieldAlert,
  History,
  RefreshCw,
  Cloud,
} from "lucide-react";

export function SuperAdminStorageNav() {
  const [location] = useLocation();

  const items = [
    { href: "/super-admin/storage", label: "Overview & Users", icon: HardDrive },
    { href: "/super-admin/storage/plans", label: "Plans & Limits", icon: Sliders },
    { href: "/super-admin/storage/security", label: "Security Events", icon: ShieldAlert },
    { href: "/super-admin/storage/transactions", label: "Transactions", icon: History },
    { href: "/super-admin/storage/reconciliation", label: "Reconciliation", icon: RefreshCw },
    { href: "/super-admin/storage/consumption", label: "R2 Consumption", icon: Cloud },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 bg-white border border-gray-200 rounded-sm p-1 shadow-xs">
      {items.map((item) => {
        const Icon = item.icon;
        const active = location === item.href;
        return (
          <Link key={item.href} href={item.href}>
            <div
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-sm text-xs font-medium cursor-pointer transition-colors ${
                active
                  ? "bg-[#253140] text-white shadow-xs"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
