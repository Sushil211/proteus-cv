"use client";

import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileMenu } from "@/features/profile/profile-menu";
import type { ProfileDetailResponse, ProfileResponse } from "@/types/api";

type ProfileLike = ProfileResponse | ProfileDetailResponse | null;

export function AppTopBar({
  pageLabel,
  pageTitle,
  profile,
  secondaryHref,
  secondaryLabel,
}: {
  pageLabel: string;
  pageTitle: string;
  profile: ProfileLike;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <div className="app-topbar sticky top-4 z-30">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link href="/" className="app-brand-pill">
            Proteus CV
          </Link>
          <div>
            <div className="app-topbar-kicker">{pageLabel}</div>
            <div className="mt-1 text-sm font-medium sm:text-base">{pageTitle}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {secondaryHref && secondaryLabel ? (
            <Link href={secondaryHref} className="app-topbar-link">
              {secondaryLabel}
            </Link>
          ) : null}

          <ThemeToggle />
          <ProfileMenu profile={profile} />
        </div>
      </div>
    </div>
  );
}
