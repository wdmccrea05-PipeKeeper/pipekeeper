/**
 * Stripe Diagnostics - Validate configuration
 * Returns deployment health status for UI
 */

import { createClientFromRequest } from "npm:@base44/sdk@0.8.6";
import Stripe from "npm:stripe@17.6.0";
import { VERIFIED_LIVE_CATALOG, isValidLiveSalePrice } from "../../shared/verifiedCheckoutCatalog.ts";

function getRuntimeEnv(req: Request): "live" | "preview" {
  try {
    const host = new URL(req.url).host.toLowerCase();
    if (host.includes("app.base44.com") || host.includes("preview") || host.includes("sandbox")) return "preview";
    if (host.includes("pipekeeper.app")) return "live";
    return "live"; // Default to live
  } catch {
    return "live";
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
    if (user.role !== "admin") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const environment = getRuntimeEnv(req);
    const results = {
      timestamp: new Date().toISOString(),
      environment,
      health: "HEALTHY" as "HEALTHY" | "UNHEALTHY",
      checks: {
        secret_present: false,
        stripe_init: false,
        api_connect: false,
        catalog_verified: false,
      },
      details: {} as any,
    };

    // Check 1: Secret present
    const secretKey = Deno.env.get("STRIPE_SECRET_KEY");
    results.checks.secret_present = !!secretKey && secretKey.startsWith("sk_");
    results.details.secret_key = secretKey ? "CONFIGURED" : "MISSING";

    if (!results.checks.secret_present) {
      results.health = "UNHEALTHY";
      results.details.error = "STRIPE_SECRET_KEY not found or invalid";
      return Response.json(results);
    }

    // Check 2: Stripe initialization
    try {
      const stripe = new Stripe(secretKey, {
        apiVersion: "2024-12-18.acacia",
      });
      results.checks.stripe_init = true;

      // Check 3: API connectivity
      try {
        const prices = await stripe.prices.list({ limit: 1 });
        results.checks.api_connect = true;
        results.details.stripe_mode = secretKey.startsWith("sk_live_") ? "live" : "test";
        results.details.price_count = prices.data.length;
        // Verify every advertised plan with the same credentials and predicate as checkout.
        const catalog = await Promise.all(Object.entries(VERIFIED_LIVE_CATALOG).map(async ([planKey, expected]) => {
          try {
            const price = await stripe.prices.retrieve(expected.price);
            return { plan: planKey, valid: isValidLiveSalePrice(planKey, price) };
          } catch {
            return { plan: planKey, valid: false };
          }
        }));
        results.details.catalog = catalog;
        results.checks.catalog_verified = catalog.every(plan => plan.valid);
        if (!results.checks.catalog_verified) results.health = "UNHEALTHY";
      } catch (apiErr: any) {
        results.checks.api_connect = false;
        results.details.api_error = apiErr.message;
        results.health = "UNHEALTHY";
      }
    } catch (initErr: any) {
      results.checks.stripe_init = false;
      results.details.init_error = initErr.message;
      results.health = "UNHEALTHY";
    }

    // Additional config checks – module-specific price IDs (no global Pro tier)
    results.details.price_ids = {
      pipekeeper_monthly:       Deno.env.get("VITE_STRIPE_PIPEKEEPER_MONTHLY")    || "MISSING",
      pipekeeper_annual:        Deno.env.get("VITE_STRIPE_PIPEKEEPER_ANNUAL")     || "MISSING",
      whiskeykeeper_monthly:    Deno.env.get("VITE_STRIPE_WHISKEYKEEPER_MONTHLY") || "MISSING",
      whiskeykeeper_annual:     Deno.env.get("VITE_STRIPE_WHISKEYKEEPER_ANNUAL")  || "MISSING",
      cigarkeeper_monthly:      Deno.env.get("VITE_STRIPE_CIGARKEEPER_MONTHLY")   || "MISSING",
      cigarkeeper_annual:       Deno.env.get("VITE_STRIPE_CIGARKEEPER_ANNUAL")    || "MISSING",
      winekeeper_monthly:       Deno.env.get("VITE_STRIPE_WINEKEEPER_MONTHLY")    || "MISSING",
      winekeeper_annual:        Deno.env.get("VITE_STRIPE_WINEKEEPER_ANNUAL")     || "MISSING",
      founders_bundle_monthly:  Deno.env.get("VITE_STRIPE_FOUNDERS_MONTHLY")      || "MISSING",
      founders_bundle_annual:   Deno.env.get("VITE_STRIPE_FOUNDERS_ANNUAL")       || "MISSING",
      three_module_monthly:     Deno.env.get("VITE_STRIPE_THREE_BUNDLE_MONTHLY")  || "MISSING",
      three_module_annual:      Deno.env.get("VITE_STRIPE_THREE_BUNDLE_ANNUAL")   || "MISSING",
      four_module_monthly:      Deno.env.get("VITE_STRIPE_FOUR_BUNDLE_MONTHLY")   || "MISSING",
      four_module_annual:       Deno.env.get("VITE_STRIPE_FOUR_BUNDLE_ANNUAL")    || "MISSING",
    };

    results.details.webhook_secret = Deno.env.get("STRIPE_WEBHOOK_SECRET")
      ? "CONFIGURED"
      : "MISSING";

    return Response.json(results);
  } catch (err: any) {
    console.error("[stripeDiagnostics]", err);
    return Response.json({
      timestamp: new Date().toISOString(),
      environment: "unknown",
      health: "UNHEALTHY",
      checks: {
        secret_present: false,
        stripe_init: false,
        api_connect: false,
      },
      details: {
        error: err.message || "Unknown error",
      },
    }, { status: 500 });
  }
});