"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Lightbulb,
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
  const [minimized, setMinimized] = useState(false);
  const [showMobileTip, setShowMobileTip] = useState(false);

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
      setMinimized(false);
      setShowMobileTip(false);
      return;
    }
    setShowMobileTip(false);
    if (currentStep) {
      onStepChange?.(currentStep.id);
    }
  }, [open, currentStep, onStepChange]);

  useEffect(() => {
    if (!open || !currentStep) return;

    measureTarget();

    let innerMeasureTimer: number | undefined;
    let settleMeasureTimer: number | undefined;
    let interactionTimer: number | undefined;

    const scrollTimer = window.setTimeout(() => {
      const el = findFirstVisibleTarget(currentStep.targetSelector);
      if (el) {
        const isSmallViewport = window.innerWidth < 640;
        if (isSmallViewport) {
          // On mobile, pin normal page targets cleanly below the sticky header
          // so the highlighted card sits in the upper viewport while the compact
          // guide docks neatly at the bottom with zero overlap.
          const insideHeader = Boolean(el.closest("header"));
          if (!insideHeader) {
            const headerEl = document.querySelector("header");
            const headerHeight = headerEl
              ? headerEl.getBoundingClientRect().height
              : 124;
            const targetDocTop = el.getBoundingClientRect().top + window.scrollY;
            window.scrollTo({
              top: Math.max(0, targetDocTop - headerHeight - 10),
              behavior: "smooth",
            });
          }
        } else {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      innerMeasureTimer = window.setTimeout(measureTarget, 220);
      settleMeasureTimer = window.setTimeout(measureTarget, 460);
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
      if (settleMeasureTimer !== undefined) {
        window.clearTimeout(settleMeasureTimer);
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
  const isMobile = viewport.width < 640;
  const pad = isMobile ? 4 : 8;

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

  // On mobile, dock compact bar at bottom (or top if target sits in the lower half)
  const dockMobileAtTop = Boolean(rect) && cutTop > viewport.height * 0.52;

  const cardWidth = isMobile
    ? Math.max(260, viewport.width - 16)
    : Math.min(396, viewport.width - 24);
  const estimatedCardHeight = 296;
  let cardTop = Math.max(72, (viewport.height - estimatedCardHeight) / 2);
  let cardLeft = Math.max(12, (viewport.width - cardWidth) / 2);
  let cardPlacement: "below" | "above" | "right" | "left" | "center" = "center";

  if (rect && !isMobile) {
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
    ? isMobile
      ? Math.min(
          viewport.width - 138,
          Math.max(12, cutLeft + Math.min(cutWidth - 20, Math.max(12, cutWidth * 0.65))),
        )
      : Math.min(viewport.width - 76, Math.max(24, cutRight - 14))
    : viewport.width / 2;
  const pointerTop = rect
    ? isMobile
      ? !dockMobileAtTop && cutBottom + 38 < viewport.height - 165
        ? Math.max(14, cutBottom + 2)
        : Math.min(
            dockMobileAtTop ? viewport.height - 44 : viewport.height - 178,
            Math.max(14, cutTop + 6),
          )
      : Math.min(viewport.height - 64, Math.max(24, cutBottom - 6))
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
    !isMobile &&
    !minimized &&
    Boolean(rect) &&
    (cardPlacement === "below" || cardPlacement === "above") &&
    Math.abs(arrowEndY - arrowStartY) >= 14 &&
    Math.abs(arrowEndY - arrowStartY) <= 180;

  const backdropTone = minimized ? "bg-black/30" : "bg-black/52";

  return (
    <div
      className="no-print pointer-events-none fixed inset-0 z-50"
      role="presentation"
    >
      {/* Non-dismissing 4-quadrant dimmed frame: leaves spotlight target 100% live & clickable! */}
      {!rect ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 backdrop-blur-[1px] ${minimized ? "bg-black/25" : "bg-black/50"}`}
        />
      ) : (
        <>
          {/* Top dim bar */}
          <div
            aria-hidden="true"
            style={{ top: 0, left: 0, right: 0, height: cutTop }}
            className={`pointer-events-auto fixed transition-all duration-300 ${backdropTone}`}
          />
          {/* Bottom dim bar */}
          <div
            aria-hidden="true"
            style={{ top: cutBottom, left: 0, right: 0, bottom: 0 }}
            className={`pointer-events-auto fixed transition-all duration-300 ${backdropTone}`}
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
            className={`pointer-events-auto fixed transition-all duration-300 ${backdropTone}`}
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
            className={`pointer-events-auto fixed transition-all duration-300 ${backdropTone}`}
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
            className={`pointer-events-none fixed ring-[3px] ring-[#0071E3] transition-all duration-300 ${
              isMobile ? "rounded-2xl" : "rounded-[28px]"
            }`}
          />

          {/* Dynamic Dashed Guide Arrow (Desktop) */}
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
          {!minimized && (
            <div
              aria-hidden="true"
              style={{
                top: pointerTop,
                left: pointerLeft,
              }}
              className="pointer-events-none fixed z-50 transition-all duration-300"
            >
              <span
                className={`absolute -left-2 -top-2 inline-flex animate-ping rounded-full bg-[#2997FF] opacity-80 ${
                  isMobile ? "h-4 w-4" : "h-6 w-6"
                }`}
              />
              <span
                className={`absolute -left-1 -top-1 inline-flex rounded-full bg-[#0071E3] ring-2 ring-white ${
                  isMobile ? "h-2.5 w-2.5" : "h-3 w-3"
                }`}
              />
              <div className="animate-pointer-nudge ml-1 mt-1 flex items-center gap-1">
                <svg
                  width={isMobile ? 22 : 34}
                  height={isMobile ? 22 : 34}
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
                <span
                  className={`rounded-full bg-[#0071E3] font-bold text-white shadow-lg whitespace-nowrap ${
                    isMobile
                      ? "px-2 py-0.5 text-[10px]"
                      : "px-3 py-0.5 text-[11px]"
                  }`}
                >
                  {currentStep.actionHint}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Minimized Dynamic-Island Floating Pill (Mobile & Desktop) */}
      {minimized ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="guided-tour-title"
          style={dockMobileAtTop ? { top: 10 } : { bottom: 12 }}
          className="pointer-events-auto fixed left-1/2 z-50 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-[#1D1D1F]/95 py-1.5 pl-2.5 pr-1.5 text-white shadow-[0_14px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300"
        >
          <span id="guided-tour-title" className="sr-only">
            {currentStep.title}
          </span>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            aria-label="Expand guided tour"
            className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[#0071E3]/20 px-2.5 py-1 text-[11px] font-bold text-[#64B5FF] transition hover:bg-[#0071E3]/30"
          >
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {stepIndex + 1}/{steps.length}
            </span>
            <span className="hidden max-w-[140px] truncate font-medium text-white/90 sm:inline">
              {currentStep.sectionLabel}
            </span>
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>

          {stepIndex > 0 && (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              aria-label="Previous step"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0071E3] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#0077ED]"
          >
            {isLast ? "Done" : "Next"}
            {!isLast && (
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#A1A1A6] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        /* Interactive Apple Space-Black Walkthrough Card (Compact Edge-Docked on Mobile, Full Card on Desktop) */
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="guided-tour-title"
          style={
            isMobile
              ? dockMobileAtTop
                ? { top: 10, left: 8, width: cardWidth }
                : { bottom: 10, left: 8, width: cardWidth }
              : { top: cardTop, left: cardLeft, width: cardWidth }
          }
          className={`pointer-events-auto fixed z-50 border border-white/15 bg-[#1D1D1F]/95 text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300 ${
            isMobile ? "rounded-2xl p-3" : "rounded-3xl p-5"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0071E3]/25 font-bold text-[#64B5FF] ${
                  isMobile
                    ? "px-2 py-0.5 text-[10px]"
                    : "px-2.5 py-1 text-[11px]"
                }`}
              >
                <Compass
                  className={isMobile ? "h-3 w-3" : "h-3.5 w-3.5"}
                  aria-hidden="true"
                />
                Step {stepIndex + 1} of {steps.length}
              </span>
              <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1A6] sm:text-[11px]">
                {currentStep.sectionLabel}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize guided tour"
                title="Minimize guide"
                className="inline-flex items-center gap-0.5 rounded-full bg-white/10 px-2 py-1 text-[10px] font-semibold text-[#D1D1D6] hover:bg-white/20 hover:text-white"
              >
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span className={isMobile ? "inline" : "sr-only"}>Mini</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close guided tour"
                className="rounded-full p-1 text-[#A1A1A6] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <h2
            id="guided-tour-title"
            className={`font-display font-bold leading-snug text-white ${
              isMobile ? "mt-1.5 text-[13px]" : "mt-3 text-base"
            }`}
          >
            {currentStep.title}
          </h2>

          <p
            className={`text-[#E5E5EA] ${
              isMobile
                ? "mt-1 text-[11px] leading-snug"
                : "mt-1.5 text-xs leading-relaxed"
            }`}
          >
            {currentStep.description}
          </p>

          {/* On desktop always show Try-it-live; on mobile keep collapsible to leave screen open */}
          {(!isMobile || showMobileTip) && (
            <div
              className={`flex items-start gap-2 rounded-xl bg-white/10 text-[#F5F5F7] ${
                isMobile
                  ? "mt-2 px-2.5 py-2 text-[11px]"
                  : "mt-3 rounded-2xl px-3 py-2.5 text-xs"
              }`}
            >
              <MousePointerClick
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2997FF] sm:h-4 sm:w-4"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-white">Try it live: </strong>
                {currentStep.tryHint}
              </span>
            </div>
          )}

          <div
            className={`border-t border-white/10 ${
              isMobile ? "mt-2.5 space-y-2 pt-2" : "mt-4 space-y-3 pt-3.5"
            }`}
          >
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
                  className={`${isMobile ? "h-1" : "h-1.5"} flex-1 rounded-full transition-all ${
                    idx === stepIndex
                      ? "bg-[#2997FF]"
                      : idx < stepIndex
                        ? "bg-[#0071E3]/70"
                        : "bg-white/20 hover:bg-white/35"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {stepIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                    aria-label="Back to previous step"
                    className={`inline-flex items-center gap-1 rounded-full bg-white/12 font-semibold text-white hover:bg-white/20 ${
                      isMobile
                        ? "px-2.5 py-1 text-[11px]"
                        : "px-3 py-1.5 text-xs"
                    }`}
                  >
                    <ArrowLeft className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                    {!isMobile && "Back"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className={`rounded-full font-medium text-[#A1A1A6] hover:bg-white/10 hover:text-white ${
                    isMobile
                      ? "px-2 py-1 text-[11px]"
                      : "px-3 py-1.5 text-xs"
                  }`}
                >
                  {isMobile ? "Skip" : "Skip Guide"}
                </button>
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setShowMobileTip((prev) => !prev)}
                    aria-expanded={showMobileTip}
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[11px] font-medium text-[#64B5FF] hover:bg-white/20"
                  >
                    <Lightbulb className="h-3 w-3" aria-hidden="true" />
                    {showMobileTip ? "Hide tip" : "Tip"}
                  </button>
                )}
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
                className={`inline-flex items-center gap-1 rounded-full bg-[#0071E3] font-bold text-white shadow-xs transition hover:bg-[#0077ED] ${
                  isMobile
                    ? "px-3 py-1 text-[11px]"
                    : "gap-1.5 px-4 py-1.5 text-xs"
                }`}
              >
                {isLast ? (isMobile ? "Finish" : "Finish Tour") : isMobile ? "Next" : "Next Step"}
                {!isLast && (
                  <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
