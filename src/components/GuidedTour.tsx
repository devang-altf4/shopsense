"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

export interface TourStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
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
    if (!open || !currentStep) return;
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

    const el = findFirstVisibleTarget(currentStep.targetSelector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const timer = window.setTimeout(measureTarget, 180);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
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

  const cardWidth = Math.min(348, viewport.width - 24);
  let cardTop = Math.max(80, viewport.height / 2 - 110);
  let cardLeft = Math.max(12, (viewport.width - cardWidth) / 2);

  if (rect) {
    const spaceBelow = viewport.height - (rect.top + rect.height);
    const placeBelow = spaceBelow >= 230 || rect.top < 225;
    cardTop = placeBelow
      ? Math.min(viewport.height - 225, rect.top + rect.height + 24)
      : Math.max(16, rect.top - 215);
    const idealLeft = rect.left + rect.width / 2 - cardWidth / 2;
    cardLeft = Math.min(
      Math.max(12, idealLeft),
      viewport.width - cardWidth - 12,
    );
  }

  const pointerLeft = rect
    ? Math.min(viewport.width - 54, rect.left + rect.width - 14)
    : viewport.width / 2;
  const pointerTop = rect
    ? Math.min(viewport.height - 54, rect.top + rect.height - 10)
    : viewport.height / 2;

  return (
    <div className="no-print fixed inset-0 z-50" role="presentation">
      {!rect && (
        <div
          className="fixed inset-0 bg-zinc-950/65 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}

      {rect && (
        <>
          <div
            aria-hidden="true"
            onClick={onClose}
            style={{
              top: Math.max(4, rect.top - pad),
              left: Math.max(4, rect.left - pad),
              width: rect.width + pad * 2,
              height: rect.height + pad * 2,
              boxShadow: "0 0 0 9999px rgba(9, 9, 11, 0.72)",
            }}
            className="fixed rounded-xl ring-2 ring-emerald-400 transition-all duration-300"
          />

          {/* Animated tutorial mouse pointer + glowing click ripple */}
          <div
            aria-hidden="true"
            style={{
              top: pointerTop,
              left: pointerLeft,
            }}
            className="pointer-events-none fixed z-50 transition-all duration-300"
          >
            <span className="absolute -left-2 -top-2 inline-flex h-5 w-5 animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="absolute -left-1 -top-1 inline-flex h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-white" />
            <div className="animate-pointer-nudge ml-1 mt-1 flex items-center gap-1.5">
              <svg
                width="32"
                height="32"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="drop-shadow-[0_4px_10px_rgba(16,185,129,0.7)]"
              >
                <path
                  d="M5 3L26 14.2L16.4 16.9L12.7 26.5L5 3Z"
                  fill="#10B981"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="rounded-md bg-emerald-400 px-2 py-0.5 font-mono text-[11px] font-bold text-zinc-950 shadow-lg whitespace-nowrap">
                {currentStep.actionHint}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Minimalist Obsidian Step Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tour-title"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
        className="fixed z-50 rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl transition-all duration-300"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Guided Tour &middot; {stepIndex + 1}/{steps.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <h2
          id="guided-tour-title"
          className="mt-2.5 text-sm font-semibold text-white"
        >
          {currentStep.title}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
          {currentStep.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800 pt-3.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? "w-5 bg-emerald-400"
                    : idx < stepIndex
                      ? "w-1.5 bg-emerald-700"
                      : "w-1.5 bg-zinc-700"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                Skip
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
            >
              {isLast ? "Done" : "Next"}
              {!isLast && (
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
