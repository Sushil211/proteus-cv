"use client";

import { useEffect, useMemo, useState } from "react";

function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function LiveTypeText({
  phrases,
  className = "",
  typingSpeed = 48,
  deletingSpeed = 28,
  pauseMs = 3200,
  loop = true,
}: {
  phrases: string[];
  className?: string;
  typingSpeed?: number;
  deletingSpeed?: number;
  pauseMs?: number;
  loop?: boolean;
}) {
  const safePhrases = useMemo(
    () => phrases.map((phrase) => phrase.trim()).filter(Boolean),
    [phrases],
  );
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!safePhrases.length) {
      return;
    }

    const activePhrase = safePhrases[phraseIndex] ?? "";
    if (!activePhrase) {
      return;
    }

    let timeout = 0;

    if (!isDeleting && charCount < activePhrase.length) {
      timeout = window.setTimeout(() => {
        setCharCount((current) => current + 1);
      }, typingSpeed);
    } else if (!isDeleting && charCount === activePhrase.length) {
      if (!loop && phraseIndex === safePhrases.length - 1) {
        return;
      }
      timeout = window.setTimeout(() => {
        setIsDeleting(true);
      }, pauseMs);
    } else if (isDeleting && charCount > 0) {
      timeout = window.setTimeout(() => {
        setCharCount((current) => current - 1);
      }, deletingSpeed);
    } else if (isDeleting && charCount === 0) {
      setIsDeleting(false);
      setPhraseIndex((current) => (current + 1) % safePhrases.length);
    }

    return () => window.clearTimeout(timeout);
  }, [charCount, deletingSpeed, isDeleting, loop, pauseMs, phraseIndex, safePhrases, typingSpeed]);

  if (!safePhrases.length) {
    return null;
  }

  const activePhrase = safePhrases[phraseIndex] ?? "";
  const rendered = activePhrase.slice(0, charCount);

  return (
    <span className={cn("app-live-type", className)}>
      {rendered}
      <span className="app-type-caret" aria-hidden="true" />
    </span>
  );
}
