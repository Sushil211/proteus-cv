"use client";

import { useEffect, useState } from "react";

import { API_BASE_URL } from "@/lib/constants";
import { getAccessToken } from "@/lib/supabase";

export function useProtectedAssetUrl(path: string | null) {
  const [assetUrl, setAssetUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setAssetUrl(null);
      return;
    }
    const assetPath = path;

    let active = true;
    let objectUrl: string | null = null;

    async function loadAsset() {
      try {
        const headers = new Headers();
        const accessToken = await getAccessToken();
        if (accessToken) {
          headers.set("Authorization", `Bearer ${accessToken}`);
        }

        const response = await fetch(
          assetPath.startsWith("http") ? assetPath : `${API_BASE_URL}${assetPath}`,
          {
            headers,
            cache: "no-store",
          },
        );
        if (!response.ok) {
          throw new Error(`Failed to fetch asset: ${response.status}`);
        }

        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (active) {
          setAssetUrl(objectUrl);
        }
      } catch {
        if (active) {
          setAssetUrl(null);
        }
      }
    }

    void loadAsset();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [path]);

  return assetUrl;
}
