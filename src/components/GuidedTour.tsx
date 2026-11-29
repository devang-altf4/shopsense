"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  MousePointerClick,
  X,
} from "lucide-react";

export interface TourStep {
  id: string;
  sectionLabel: string;
  targetSelector: string;
  title: string;
  description: string;
  tryHint: string;
  actionHint: string;
}

interface GuidedTourProps {
  steps: TourStep[];
  open: boolean;
  onClose: () => void;
  onStepChange?: (stepId: string) => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findFirstVisibleTarget(selector: string): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(selector);
  for (const el of candidates) {
    const b = el.getBoundingClientRect();
    if (b.width > 0 && b.height > 0) {
      return el;
    }
  }
  return null;
}

export function GuidedTour({
  steps,
  open,
  onClose,
  onStepChange,
}: GuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const currentStep = steps[stepIndex];

  const measureTarget = useCallback(() => {
    if (!open || !currentStep || typeof window === "undefined") return;
    setViewport({
      width: window.innerWidth,
      height: window.innerHeight,
    });

    const el = findFirstVisibleTarget(currentStep.targetSelector);
    if (!el) {
      setRect(null);
      return;
    }

    const bounds = el.getBoundingClientRect();
    setRect({
      top: bounds.top,
      left: bounds.left,
      width: bounds.width,
      height: bounds.height,
    });
  }, [open, currentStep]);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      return;
    }
    if (currentStep) {
      onStepChange?.(currentStep.id);
    }
  }, [open, currentStep, onStepChange]);

  useEffect(() => {
    if (!open || !currentStep) return;

    let innerMeasureTimer: number | undefined;
    let interactionTimer: number | undefined;

    const scrollTimer = window.setTimeout(() => {
      const el = findFirstVisibleTarget(currentStep.targetSelector);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      innerMeasureTimer = window.setTimeout(measureTarget, 220);
    }, 120);

    // Re-measure smoothly when user clicks/interacts with the highlighted UI element
    const handleDomInteraction = () => {
      if (interactionTimer !== undefined) {
        window.clearTimeout(interactionTimer);
      }
      interactionTimer = window.setTimeout(measureTarget, 150);
    };

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    window.addEventListener("click", handleDomInteraction, true);

    return () => {
      window.clearTimeout(scrollTimer);
      if (innerMeasureTimer !== undefined) {
        window.clearTimeout(innerMeasureTimer);
      }
      if (interactionTimer !== undefined) {
        window.clearTimeout(interactionTimer);
      }
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
      window.removeEventListener("click", handleDomInteraction, true);
    };
  }, [open, currentStep, measureTarget]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        setStepIndex((idx) => (idx < steps.length - 1 ? idx + 1 : idx));
      } else if (e.key === "ArrowLeft") {
        setStepIndex((idx) => (idx > 0 ? idx - 1 : idx));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, steps.length]);

  if (!open || !currentStep) return null;

  const isLast = stepIndex === steps.length - 1;
  const pad = 8;

  // Spotlight cutout bounds clamped cleanly inside viewport
  const cutTop = rect ? Math.max(0, rect.top - pad) : 0;
  const cutLeft = rect ? Math.max(0, rect.left - pad) : 0;
  const cutWidth = rect
    ? Math.min(viewport.width - cutLeft, rect.width + pad * 2)
    : 0;
  const cutHeight = rect
    ? Math.min(viewport.height - cutTop, rect.height + pad * 2)
    : 0;
  const cutBottom = cutTop + cutHeight;
  const cutRight = cutLeft + cutWidth;

  const cardWidth = Math.min(396, viewport.width - 24);
  const estimatedCardHeight = 296;
  let cardTop = Math.max(72, (viewport.height - estimatedCardHeight) / 2);
  let cardLeft = Math.max(12, (viewport.width - cardWidth) / 2);
  let cardPlacement: "below" | "above" | "right" | "left" | "center" = "center";

  if (rect) {
    const spaceBelow = viewport.height - cutBottom;
    const spaceAbove = cutTop;
    const spaceRight = viewport.width - cutRight;
    const spaceLeft = cutLeft;

    if (spaceBelow >= estimatedCardHeight + 24) {
      cardPlacement = "below";
      cardTop = cutBottom + 20;
      const idealLeft = cutLeft + cutWidth / 2 - cardWidth / 2;
      cardLeft = Math.min(Math.max(12, idealLeft), viewport.width - cardWidth - 12);
    } else if (spaceAbove >= estimatedCardHeight + 24) {
      cardPlacement = "above";
      cardTop = Math.max(14, cutTop - estimatedCardHeight - 20);
      const idealLeft = cutLeft + cutWidth / 2 - cardWidth / 2;
      cardLeft = Math.min(Math.max(12, idealLeft), viewport.width - cardWidth - 12);
    } else if (spaceRight >= cardWidth + 28) {
      cardPlacement = "right";
      cardLeft = cutRight + 20;
      cardTop = Math.min(
        Math.max(16, cutTop + cutHeight / 2 - estimatedCardHeight / 2),
        viewport.height - estimatedCardHeight - 16,
      );
    } else if (spaceLeft >= cardWidth + 28) {
      cardPlacement = "left";
      cardLeft = Math.max(12, cutLeft - cardWidth - 20);
      cardTop = Math.min(
        Math.max(16, cutTop + cutHeight / 2 - estimatedCardHeight / 2),
        viewport.height - estimatedCardHeight - 16,
      );
    } else {
      cardPlacement = "below";
      cardTop = Math.max(14, viewport.height - estimatedCardHeight - 16);
      const idealLeft = cutLeft + cutWidth / 2 - cardWidth / 2;
      cardLeft = Math.min(Math.max(12, idealLeft), viewport.width - cardWidth - 12);
    }
  }

  const pointerLeft = rect
    ? Math.min(viewport.width - 76, Math.max(24, cutRight - 14))
    : viewport.width / 2;
  const pointerTop = rect
    ? Math.min(viewport.height - 64, Math.max(24, cutBottom - 6))
    : viewport.height / 2;

  const targetCenterX = rect
    ? cutLeft + cutWidth / 2
    : cardLeft + cardWidth / 2;
  const arrowStartX = Math.min(
    cardLeft + cardWidth - 28,
    Math.max(cardLeft + 28, targetCenterX),
  );
  const arrowStartY =
    cardPlacement === "below" ? cardTop : cardTop + estimatedCardHeight;
  const arrowEndX = Math.min(viewport.width - 20, Math.max(20, targetCenterX));
  const arrowEndY = rect
    ? cardPlacement === "below"
      ? Math.min(cardTop - 6, cutBottom + 4)
      : Math.max(cardTop + estimatedCardHeight + 6, cutTop - 4)
    : arrowStartY;

  const showConnectorArrow =
    Boolean(rect) &&
    (cardPlacement === "below" || cardPlacement === "above") &&
    Math.abs(arrowEndY - arrowStartY) >= 14 &&
    Math.abs(arrowEndY - arrowStartY) <= 180;

  return (
    <div
      className="no-print pointer-events-none fixed inset-0 z-50"
      role="presentation"
    >
      {/* Non-dismissing 4-quadrant dimmed frame: leaves spotlight target 100% live & clickable! */}
      {!rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        />
      ) : (
        <>
          {/* Top dim bar */}
          <div
            aria-hidden="true"
            style={{ top: 0, left: 0, right: 0, height: cutTop }}
            className="pointer-events-auto fixed bg-black/52 transition-all duration-300"
          />
          {/* Bottom dim bar */}
          <div
            aria-hidden="true"
            style={{ top: cutBottom, left: 0, right: 0, bottom: 0 }}
            className="pointer-events-auto fixed bg-black/52 transition-all duration-300"
          />
          {/* Left dim bar */}
          <div
            aria-hidden="true"
            style={{
              top: cutTop,
              left: 0,
              width: cutLeft,
              height: cutHeight,
            }}
            className="pointer-events-auto fixed bg-black/52 transition-all duration-300"
          />
          {/* Right dim bar */}
          <div
            aria-hidden="true"
            style={{
              top: cutTop,
              left: cutRight,
              right: 0,
              height: cutHeight,
            }}
            className="pointer-events-auto fixed bg-black/52 transition-all duration-300"
          />

          {/* Spotlight Highlight Ring (pointer-events-none so clicks go straight through!) */}
          <div
            aria-hidden="true"
            style={{
              top: cutTop,
              left: cutLeft,
              width: cutWidth,
              height: cutHeight,
            }}
            className="pointer-events-none fixed rounded-[28px] ring-[3px] ring-[#0071E3] transition-all duration-300"
          />

          {/* Dynamic Dashed Guide Arrow */}
          {showConnectorArrow && (
            <svg
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-50 h-full w-full"
            >
              <defs>
                <marker
                  id="apple-tour-arrowhead"
                  markerWidth="10"
                  markerHeight="10"
                  refX="6"
                  refY="5"
                  orient="auto"
                >
                  <path d="M0,1 L8,5 L0,9 Z" fill="#2997FF" />
                </marker>
              </defs>
              <line
                x1={arrowStartX}
                y1={arrowStartY}
                x2={arrowEndX}
                y2={arrowEndY}
                stroke="#2997FF"
                strokeWidth="3"
                strokeDasharray="6 4"
                strokeLinecap="round"
                markerEnd="url(#apple-tour-arrowhead)"
              />
            </svg>
          )}

          {/* Animated Apple Blue Cursor Arrow + Click Ripple */}
          <div
            aria-hidden="true"
            style={{
              top: pointerTop,
              left: pointerLeft,
            }}
            className="pointer-events-none fixed z-50 transition-all duration-300"
          >
            <span className="absolute -left-2.5 -top-2.5 inline-flex h-6 w-6 animate-ping rounded-full bg-[#2997FF] opacity-80" />
            <span className="absolute -left-1 -top-1 inline-flex h-3 w-3 rounded-full bg-[#0071E3] ring-2 ring-white" />
            <div className="animate-pointer-nudge ml-1 mt-1 flex items-center gap-1.5">
              <svg
                width="34"
                height="34"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="drop-shadow-[0_4px_14px_rgba(0,113,227,0.65)]"
              >
                <path
                  d="M5 3L26 14.2L16.4 16.9L12.7 26.5L5 3Z"
                  fill="#0071E3"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="rounded-full bg-[#0071E3] px-3 py-0.5 text-[11px] font-bold text-white shadow-lg whitespace-nowrap">
                {currentStep.actionHint}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Interactive Apple Space-Black Walkthrough Card (pointer-events-auto) */}
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="guided-tour-title"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
        className="pointer-events-auto fixed z-50 rounded-3xl border border-white/15 bg-[#1D1D1F]/95 p-5 text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0071E3]/25 px-2.5 py-1 text-[11px] font-bold text-[#64B5FF]">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Step {stepIndex + 1} of {steps.length}
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1A6]">
              {currentStep.sectionLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="rounded-full p-1 text-[#A1A1A6] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <h2
          id="guided-tour-title"
          className="mt-3 font-display text-base font-bold leading-snug text-white"
        >
          {currentStep.title}
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-[#E5E5EA]">
          {currentStep.description}
        </p>

        <div className="mt-3 flex items-start gap-2 rounded-2xl bg-white/10 px-3 py-2.5 text-xs text-[#F5F5F7]">
          <MousePointerClick
            className="mt-0.5 h-4 w-4 shrink-0 text-[#2997FF]"
            aria-hidden="true"
          />
          <span>
            <strong className="font-semibold text-white">Try it live: </strong>
            {currentStep.tryHint}
          </span>
        </div>

        <div className="mt-4 space-y-3 border-t border-white/10 pt-3.5">
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Jump to walkthrough step"
          >
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                className={`h-1.5 flex-1 rounded-full transition-all ${
                  idx === stepIndex
                    ? "bg-[#2997FF]"
                    : idx < stepIndex
                      ? "bg-[#0071E3]/70"
                      : "bg-white/20 hover:bg-white/35"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-[#A1A1A6] hover:bg-white/10 hover:text-white"
              >
                Skip Guide
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0077ED]"
            >
              {isLast ? "Finish Tour" : "Next Step"}
              {!isLast && (
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
