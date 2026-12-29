import React, { useEffect, useRef } from "react";

export type VoiceOrbState =
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "muted";

interface VoiceOrbCanvasProps {
  state: VoiceOrbState;
  audioEnergyRef: React.MutableRefObject<number>;
  frequencyBinsRef?: React.MutableRefObject<Uint8Array | null>;
  size?: number;
}

interface Palette {
  coreInner: string;
  coreMid: string;
  coreOuter: string;
  glow: string;
  ringA: string;
  ringB: string;
  ringC: string;
  arc: string;
}

const PALETTES: Record<VoiceOrbState, Palette> = {
  speaking: {
    coreInner: "#ffffff",
    coreMid: "#f5b8da",
    coreOuter: "#7c3aed",
    glow: "rgba(192, 132, 252, 0.36)",
    ringA: "rgba(249, 168, 212, 0.56)",
    ringB: "rgba(167, 139, 250, 0.42)",
    ringC: "rgba(124, 58, 237, 0.32)",
    arc: "rgba(253, 242, 248, 0.45)",
  },
  listening: {
    coreInner: "#fdf4ff",
    coreMid: "#c4b5fd",
    coreOuter: "#6d28d9",
    glow: "rgba(139, 92, 246, 0.25)",
    ringA: "rgba(233, 213, 255, 0.44)",
    ringB: "rgba(244, 114, 182, 0.28)",
    ringC: "rgba(124, 58, 237, 0.22)",
    arc: "rgba(245, 243, 255, 0.30)",
  },
  thinking: {
    coreInner: "#fce7f3",
    coreMid: "#d8b4fe",
    coreOuter: "#5b21b6",
    glow: "rgba(217, 70, 239, 0.28)",
    ringA: "rgba(245, 208, 254, 0.50)",
    ringB: "rgba(167, 139, 250, 0.36)",
    ringC: "rgba(236, 72, 153, 0.26)",
    arc: "rgba(250, 232, 255, 0.46)",
  },
  connecting: {
    coreInner: "#f1f5f9",
    coreMid: "#94a3b8",
    coreOuter: "#334155",
    glow: "rgba(148, 163, 184, 0.18)",
    ringA: "rgba(203, 213, 225, 0.28)",
    ringB: "rgba(148, 163, 184, 0.20)",
    ringC: "rgba(100, 116, 139, 0.14)",
    arc: "rgba(203, 213, 225, 0.25)",
  },
  muted: {
    coreInner: "#cbd5e1",
    coreMid: "#475569",
    coreOuter: "#1e293b",
    glow: "rgba(100, 116, 139, 0.12)",
    ringA: "rgba(148, 163, 184, 0.18)",
    ringB: "rgba(71, 85, 105, 0.18)",
    ringC: "rgba(51, 65, 85, 0.14)",
    arc: "rgba(148, 163, 184, 0.15)",
  },
};

interface Ripple {
  progress: number;
  strength: number;
}

export function VoiceOrbCanvas({
  state,
  audioEnergyRef,
  frequencyBinsRef,
  size = 340,
}: VoiceOrbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<VoiceOrbState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let t = 0;
    let smoothEnergy = 0;
    let lastRippleAt = 0;
    const ripples: Ripple[] = [];

    const setupSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    setupSize();

    const drawFluidRing = (
      cx: number,
      cy: number,
      baseR: number,
      phase: number,
      amp: number,
      lobesA: number,
      lobesB: number,
      strokeColor: string,
      lineWidth: number,
      bins: Uint8Array | null,
    ) => {
      const segments = 96;
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        const binAmp =
          bins && bins.length > 0
            ? (bins[Math.floor(((i % segments) / segments) * (bins.length * 0.65))] / 255) * 14
            : 0;
        const wave =
          Math.sin(theta * lobesA + phase) * amp +
          Math.cos(theta * lobesB - phase * 1.35) * (amp * 0.55) +
          binAmp;
        const r = baseR + wave;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const drawFilledBlob = (
      cx: number,
      cy: number,
      baseR: number,
      phase: number,
      amp: number,
      palette: Palette,
      energy: number,
    ) => {
      const segments = 88;
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        const wave =
          Math.sin(theta * 3 + phase * 1.2) * amp +
          Math.cos(theta * 5 - phase * 0.85) * (amp * 0.42);
        const r = baseR + wave;
        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const offsetX = Math.cos(phase * 0.7) * (12 + energy * 10);
      const offsetY = Math.sin(phase * 0.55) * (10 + energy * 8);
      const grad = ctx.createRadialGradient(
        cx - baseR * 0.28 + offsetX * 0.45,
        cy - baseR * 0.28 + offsetY * 0.45,
        baseR * 0.08,
        cx,
        cy,
        baseR * 1.15,
      );
      grad.addColorStop(0, palette.coreInner);
      grad.addColorStop(0.45, palette.coreMid);
      grad.addColorStop(1, palette.coreOuter);

      ctx.fillStyle = grad;
      ctx.fill();

      // Delicate inner specular crescent
      ctx.save();
      ctx.clip();
      const spec = ctx.createRadialGradient(
        cx - baseR * 0.34,
        cy - baseR * 0.36,
        2,
        cx - baseR * 0.25,
        cy - baseR * 0.25,
        baseR * 0.75,
      );
      spec.addColorStop(0, "rgba(255, 255, 255, 0.58)");
      spec.addColorStop(0.4, "rgba(255, 255, 255, 0.14)");
      spec.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = spec;
      ctx.fillRect(cx - baseR - 30, cy - baseR - 30, baseR * 2 + 60, baseR * 2 + 60);
      ctx.restore();
    };

    const render = (now: number) => {
      const currentState = stateRef.current;
      const palette = PALETTES[currentState];
      const rawEnergy = Math.max(0, Math.min(1, audioEnergyRef.current || 0));

      // Smooth damped attack/release
      const lerpRate = rawEnergy > smoothEnergy ? 0.24 : 0.09;
      smoothEnergy += (rawEnergy - smoothEnergy) * lerpRate;

      const cx = size / 2;
      const cy = size / 2;
      const baseCoreR = size * 0.22;

      const speed =
        currentState === "speaking"
          ? 0.042
          : currentState === "thinking"
            ? 0.036
            : currentState === "connecting"
              ? 0.018
              : 0.022;

      t += prefersReduced ? 0 : speed;
      const breath = prefersReduced ? 0 : Math.sin(t * 1.1) * 3.5;
      const energyBoost = smoothEnergy * (size * 0.068);
      const coreR = baseCoreR + breath + energyBoost;

      ctx.clearRect(0, 0, size, size);

      // Ambient halo
      const halo = ctx.createRadialGradient(cx, cy, coreR * 0.35, cx, cy, size * 0.49);
      halo.addColorStop(0, palette.glow);
      halo.addColorStop(0.55, palette.glow.replace(/[\d.]+\)$/, "0.09)"));
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
      ctx.fill();

      // Trigger subtle expanding acoustic ripples on real voice energy peaks
      if (
        !prefersReduced &&
        (currentState === "speaking" || currentState === "listening") &&
        smoothEnergy > 0.22 &&
        now - lastRippleAt > (currentState === "speaking" ? 420 : 650)
      ) {
        lastRippleAt = now;
        ripples.push({ progress: 0, strength: Math.min(1, smoothEnergy * 1.2) });
        if (ripples.length > 4) ripples.shift();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.progress += 0.016;
        if (rp.progress >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const rr = coreR + rp.progress * (size * 0.24);
        const alpha = (1 - rp.progress) * 0.32 * rp.strength;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = palette.arc.replace(/[\d.]+\)$/, `${alpha.toFixed(3)})`);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      const bins = frequencyBinsRef?.current ?? null;
      const ringAmp =
        currentState === "muted"
          ? 1.5
          : currentState === "thinking"
            ? 5.5
            : 3.2 + smoothEnergy * 14;

      // Outer three silky harmonic fluid rings
      drawFluidRing(cx, cy, coreR + 26 + smoothEnergy * 16, t * 0.9, ringAmp * 1.15, 3, 5, palette.ringC, 1.3, bins);
      drawFluidRing(cx, cy, coreR + 15 + smoothEnergy * 10, -t * 1.15, ringAmp * 0.95, 4, 2, palette.ringB, 1.6, bins);
      drawFluidRing(cx, cy, coreR + 6 + smoothEnergy * 5, t * 1.45, ringAmp * 0.72, 3, 6, palette.ringA, 2.0, null);

      // Precision rotating orbital arc (optical instrument feel)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (currentState === "thinking" ? 1.8 : 0.45));
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 38 + smoothEnergy * 8, 0.2, Math.PI * 0.62);
      ctx.strokeStyle = palette.arc;
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 38 + smoothEnergy * 8, Math.PI * 1.18, Math.PI * 1.56);
      ctx.stroke();
      ctx.restore();

      // Main fluid pearlescent core orb
      const blobAmp =
        currentState === "muted" ? 1.0 : 2.8 + smoothEnergy * (currentState === "speaking" ? 10 : 6.5);
      drawFilledBlob(cx, cy, coreR, t, blobAmp, palette, smoothEnergy);

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [audioEnergyRef, frequencyBinsRef, size]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="select-none"
      style={{ maxWidth: "82vw", maxHeight: "82vw" }}
    />
  );
}
