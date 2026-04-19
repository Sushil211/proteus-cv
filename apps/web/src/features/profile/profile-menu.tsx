"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useProtectedAssetUrl } from "@/hooks/use-protected-asset-url";
import { getProfileInitials, getProfilePhotoUrl } from "@/features/profile/profile-utils";
import type { ProfileDetailResponse, ProfileResponse } from "@/types/api";

type ProfileLike = ProfileResponse | ProfileDetailResponse | null;

const FALLBACK_AVATARS = [
  {
    background: "linear-gradient(135deg, #ffd79d 0%, #f29e4c 100%)",
    color: "#2c1805",
  },
  {
    background: "linear-gradient(135deg, #9ddfc2 0%, #34b3a0 100%)",
    color: "#07261f",
  },
  {
    background: "linear-gradient(135deg, #d3d8ff 0%, #6f86ff 100%)",
    color: "#111a46",
  },
  {
    background: "linear-gradient(135deg, #ffc8d6 0%, #ff8fa3 100%)",
    color: "#4a0e1b",
  },
  {
    background: "linear-gradient(135deg, #b6f0ff 0%, #6cb8ff 100%)",
    color: "#0b2340",
  },
];

function pickAvatarPalette(seed: string) {
  let hash = 0;
  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return FALLBACK_AVATARS[Math.abs(hash) % FALLBACK_AVATARS.length];
}

export function ProfileMenu({
  profile,
  className = "",
  compact = false,
}: {
  profile: ProfileLike;
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const profileHref = profile?.id ? `/profile?profileId=${profile.id}` : "/profile";
  const photoUrl = useProtectedAssetUrl(getProfilePhotoUrl(profile));
  const avatarPalette = pickAvatarPalette(profile?.id ?? profile?.title ?? "proteus-cv");
  const initials = getProfileInitials(profile);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, []);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`app-profile-trigger ${compact ? "app-profile-trigger-compact" : ""}`}
        aria-label="Open candidate profile menu"
        aria-expanded={open}
      >
        <div className="app-profile-avatar-shell" aria-hidden="true">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={profile?.title ?? "Candidate profile"}
              className="app-profile-avatar-image"
            />
          ) : (
            <span
              className="app-profile-avatar-fallback"
              style={{
                background: avatarPalette.background,
                color: avatarPalette.color,
              }}
            >
              {initials}
            </span>
          )}
        </div>
        <div className="app-profile-trigger-copy">
          <div className="app-profile-trigger-title text-sm font-medium">
            {profile?.title ?? "Candidate profile"}
          </div>
          <div className="app-topbar-meta">
            {profile?.headline ?? profile?.email ?? "Open profile settings"}
          </div>
        </div>
      </button>

      {open ? (
        <div className="app-menu-panel absolute right-0 top-[calc(100%+0.75rem)] z-40 w-64 rounded-[1.5rem] p-4 shadow-card">
          <div className="app-topbar-kicker">Candidate profile</div>
          <div className="mt-3 font-medium">
            {profile?.title ?? "No candidate selected yet"}
          </div>
          <div className="app-topbar-meta mt-1">
            {profile?.email ?? "Add contact details from the profile page"}
          </div>
          <Link
            href={profileHref}
            onClick={() => setOpen(false)}
            className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:bg-moss"
          >
            Edit profile
          </Link>
        </div>
      ) : null}
    </div>
  );
}
