import React, { memo, useEffect, useRef, useState } from "react";

export const SIA_LOGO_URL = "/assets/aistudio/Astrowaves_514aa897.jpg";
export const SIA_MOTION_VIDEO_URL =
  "/assets/aistudio/88476fd44a47341a7c3bdf0da16b50f6_720w_9703ef77.mp4";

interface SiaMotionOrbProps {
  size?: "sm" | "md" | "lg" | "xl" | "hero";
  active?: boolean;
  paused?: boolean;
  playbackRate?: number;
  className?: string;
}

const ORB_SIZES: Record<NonNullable<SiaMotionOrbProps["size"]>, string> = {
  sm: "h-8 w-8",
  md: "h-11 w-11",
  lg: "h-16 w-16",
  xl: "h-28 w-28",
  hero: "h-60 w-60 sm:h-72 sm:w-72",
};

/**
 * Circular animated SIA orb backed by the official motion video.
 * Blends seamlessly on both light and dark surfaces and falls back cleanly
 * to the official Astrowaves logo if video playback is unavailable.
 */
export const SiaMotionOrb = memo(function SiaMotionOrb({
  size = "md",
  active = true,
  paused = false,
  playbackRate = 1,
  className = "",
}: SiaMotionOrbProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || videoFailed) return;
    vid.playbackRate = playbackRate;
    if (paused || !active) {
      vid.pause();
    } else {
      const p = vid.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    }
  }, [active, paused, playbackRate, videoFailed]);

  const showGlow = active && !paused;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-black ring-1 transition-all duration-300 ${
        showGlow
          ? "ring-indigo-400/55 shadow-[0_0_24px_rgba(67,97,238,0.42)]"
          : "ring-slate-300/60 dark:ring-white/15 shadow-sm"
      } ${ORB_SIZES[size]} ${className}`}
      aria-hidden="true"
    >
      {!videoFailed ? (
        <video
          ref={videoRef}
          src={SIA_MOTION_VIDEO_URL}
          autoPlay={!paused && active}
          loop
          muted
          playsInline
          preload="auto"
          poster={SIA_LOGO_URL}
          onError={() => setVideoFailed(true)}
          className={`pointer-events-none h-full w-full select-none object-cover transition-opacity duration-300 ${
            size === "hero" ? "scale-[1.22]" : "scale-[1.42]"
          } ${paused ? "opacity-55 grayscale" : "opacity-100"}`}
        />
      ) : (
        <img
          src={SIA_LOGO_URL}
          alt="SIA"
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-full w-full scale-[1.26] select-none object-cover"
        />
      )}
    </span>
  );
});
