import React, { useEffect, useRef } from "react";
import FramerLoader from "./FramerLoader";
import { BRAND_SPLASH_MAX_MS } from "../ui/loaderContract";

const SEEN_LOADER_KEY = "noska_seen_loader";

export default function LoadingScreen({ onComplete }: { onComplete?: () => void }) {
  const completedRef = useRef(false);
  const isRepeatVisit =
    typeof window !== "undefined" &&
    (() => {
      try {
        return window.localStorage.getItem(SEEN_LOADER_KEY) === "1";
      } catch {
        return false;
      }
    })();

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      window.localStorage.setItem(SEEN_LOADER_KEY, "1");
    } catch {}
    onComplete?.();
  };

  useEffect(() => {
    if (isRepeatVisit) {
      finish();
      return;
    }
    const maxTimer = window.setTimeout(finish, BRAND_SPLASH_MAX_MS);
    return () => window.clearTimeout(maxTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRepeatVisit]);

  if (isRepeatVisit) return null;

  return (
    <FramerLoader
      brandName="Noska®"
      textColor="#0f172a"
      background="#f8fafc"
      onComplete={finish}
    />
  );
}
