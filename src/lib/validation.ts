import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { SHOP_ID_REGEX } from "@/domain/schemas";

export const DEFAULT_SHOP_ID = "default-shop";

/**
 * Extracts and strictly validates the tenant/workspace shopId header.
 * Rejects malformed or injection-like values cleanly.
 */
export function resolveShopId(request: Request): { shopId: string } | { error: NextResponse } {
  const raw = request.headers.get("x-shop-id")?.trim();
  if (!raw) {
    return { shopId: DEFAULT_SHOP_ID };
  }
  if (!SHOP_ID_REGEX.test(raw)) {
    return {
      error: NextResponse.json(
        { error: "Invalid workspace identifier format." },
        { status: 400 },
      ),
    };
  }
  return { shopId: raw };
}

export function formatZodError(error: ZodError): string {
  return error.issues
    .slice(0, 4)
    .map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`)
    .join("; ");
}

export function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export async function safeReadJson(
  request: Request,
): Promise<{ data: unknown } | { error: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { data };
  } catch {
    return { error: jsonError("Request body must be valid JSON.", 400) };
  }
}
