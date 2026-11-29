"use client";

import { useEffect, useState } from "react";
import NumberFlow, { type Format } from "@number-flow/react";

interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: Format;
  className?: string;
}

/**
 * Progressive-enhancement numeric counter powered by @number-flow/react.
 * Renders plain formatted text during SSR/test environments and smoothly rolls
 * digits on client updates in real browsers.
 */
export function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  format,
  className,
}: AnimatedNumberProps) {
  const [canAnimate, setCanAnimate] = useState(false);

  useEffect(() => {
    const isJsdom =
      typeof navigator !== "undefined" &&
      /jsdom/i.test(navigator.userAgent ?? "");
    if (!isJsdom && typeof customElements !== "undefined") {
      setCanAnimate(true);
    }
  }, []);

  if (!canAnimate) {
    const formatted = Number.isFinite(value)
      ? value.toLocaleString("en-IN", {
          maximumFractionDigits: format?.maximumFractionDigits ?? 2,
          minimumFractionDigits: format?.minimumFractionDigits ?? 0,
        })
      : "0";
    return (
      <span className={className}>
        {prefix}
        {formatted}
        {suffix}
      </span>
    );
  }

  return (
    <NumberFlow
      value={value}
      prefix={prefix}
      suffix={suffix}
      locales="en-IN"
      format={format}
      className={className}
    />
  );
}
