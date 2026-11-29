# ShopSense — AI-Powered Inventory & Hyperlocal Promo Assistant

**Live App:** https://shopsense-dusky.vercel.app

https://github.com/user-attachments/assets/aa7f3cd9-0c19-465e-ae97-0df06cd983d3

**ShopSense** helps independent local businesses—neighborhood grocery stores, bakeries, pharmacies, and boutiques—turn messy daily stock records (paper registers, WhatsApp notes, or basic CSV spreadsheets) into **automated stock triage** and **ready-to-share hyperlocal promotions** (WhatsApp broadcasts, WhatsApp status captions, and printable A4/countertop in-store display posters).

## Problem Statement Alignment

Independent local merchants face two linked daily challenges:
1. **Manual stock tracking** leads to avoidable **dead stock**, **missed expiry dates**, and **unexpected stockouts of fast-moving items**.
2. **Limited time & marketing tools** make it hard to convert excess or near-expiry inventory into immediate neighborhood footfall via **WhatsApp** and **in-store displays**.

ShopSense addresses both end-to-end:
- **Zero-Friction Stock Ingestion:** Upload exported spreadsheets (CSV with row-level Zod validation & CSV formula-injection neutralization), paste rough notebook entries or snap a photo of a paper register (**Google Gemini multimodal/structured extraction** with review-before-commit), or log items manually.
- **Deterministic Stock Triage Engine (`src/domain/triage.ts`):** Single-pass `O(n)` classification across merchant-configurable thresholds per shop category:
  - **Expiring Soon:** Computes days to expiry, projected excess unsold units, and working capital at risk.
  - **Stockout Risk (Fast-Movers):** Computes days of supply vs. supplier lead time, exact recommended reorder quantities, and 1-click **Supplier Reorder CSV / WhatsApp checklist** export.
  - **Dead / Excess Stock:** Surfaces slow-moving or stagnant SKUs tying up working capital.
  - **Healthy Stock:** Confirms balanced turnover.
- **AI Hyperlocal Promo & Bundle Studio (`src/lib/gemini.ts`):** Pairs single near-expiry/excess items or multi-item **Smart Combo Bundles** with a live **Margin Guardrail** (unit profit, effective margin %, zero-loss ceiling) and calls **Google Gemini (`@google/genai`)** server-side to generate:
  - **WhatsApp Broadcast & Status Copy** (English, Hinglish, or Hindi) with 1-click Copy and direct `wa.me` share link.
  - **Printable & Downloadable In-Store Display Poster** (`@media print` A4/countertop shelf-talker + high-res PNG/SVG export).
- **Cloud Persistence Without Login Friction:** Persists shop profiles, inventory, and campaign history in **MongoDB Atlas** using isolated per-browser workspaces, with 1-click **Demo Shop** presets (Grocery, Bakery, Pharmacy) so evaluators can test every workflow immediately.

## Architecture

```text
src/
├── domain/          # Pure TypeScript types, Zod schemas, O(n) stock triage engine, RFC-4180 CSV parser/sanitizer
├── lib/             # Server-only MongoDB Atlas singleton, Google Gemini SDK client, sliding-window rate limiter, formatters
├── app/api/         # Strictly validated Next.js App Router API endpoints (health, shop, inventory CRUD/import/seed/parse, promos)
└── components/      # WCAG 2.1 AA accessible React UI, ARIA tablist, printable poster studio, modal dialog
```

## Security & Accessibility Highlights

- **Server-only secrets:** `GEMINI_API_KEY`, `MONGODB_URI`, and optional backup `GROQ_API_KEY` are read exclusively on the server (`.env.local` gitignored; `.env.example` documents required variables).
- **Resilient AI Failover:** Uses **Google Gemini** (`@google/genai`) as the primary multimodal & structured promo engine with automatic failover to **Groq** (`GROQ_API_KEY` + `GROQ_MODEL`) on transient upstream errors.
- **Strict input validation & NoSQL safety:** Every request body and `x-shop-id` workspace header is validated via Zod / strict regex allowlists.
- **CSV Formula Injection Protection:** Leading `=`, `+`, `-`, `@`, tab, and carriage-return characters are neutralized on both import and export.
- **HTTP Security Headers:** `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` configured in `next.config.ts`.
- **Rate Limiting:** Per-IP sliding-window rate limits guard Gemini endpoints (`/api/promos/generate`, `/api/inventory/parse`).
- **Accessibility (WCAG 2.1 AA):** Semantic landmarks, skip-to-content link, keyboard-navigable ARIA tablist & Escape-closable dialog, explicit form labels, `aria-live` status updates, icon + text status badges (never color alone), high-contrast palette, and `prefers-reduced-motion` support.

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill GEMINI_API_KEY, GEMINI_MODEL, MONGODB_URI, MONGODB_DB_NAME in .env.local
npm run dev
```

## Verification Commands

```bash
npm run typecheck      # Strict TypeScript verification
npm run lint           # ESLint + Next.js core-web-vitals & a11y rules
npm test               # Vitest unit, security, API integration, and axe-core a11y tests
npm run test:coverage  # Code coverage report
npm run build          # Production Next.js build
```
