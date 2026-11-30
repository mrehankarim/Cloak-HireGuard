"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Shield } from "lucide-react";

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F7F5] p-6">
      <div className="w-full max-w-md rounded-lg border border-[#E4E4DF] bg-white p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-md bg-[#1E3A8A] flex items-center justify-center text-white">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#111113] leading-none">
              HireGuard AI
            </div>
            <div className="text-[11px] font-mono-tabular text-[#71717A] mt-0.5">
              Account Provisioning Policy
            </div>
          </div>
        </div>

        <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-4 mb-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1E3A8A]">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Admin-Provisioned Access Only</span>
          </div>
          <p className="mt-2 text-sm text-[#1E3A8A] leading-relaxed">
            Public self-registration is disabled. The System Administrator
            provisions Employee and HR accounts from the Administration console.
          </p>
        </div>

        <p className="text-sm text-[#52525B] leading-relaxed mb-6">
          If you are an HR manager or Employee whose account has been added by the
          System Administrator, sign in with your corporate email and password.
        </p>

        <Link
          href="/login"
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-md bg-[#1E3A8A] px-4 text-sm font-semibold text-white hover:bg-[#172554] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Go to Sign In</span>
        </Link>
      </div>
    </div>
  );
}
