/**
 * Create Stripe checkout sessions for module and bundle purchases.
 *
 * Goals:
 * - Be explicit and deterministic about what the user is buying
 * - Stamp metadata on both the Checkout Session and resulting Subscription
 * - Support single-module and bundle purchases
 * - Support monthly and annual billing
 * - Support upgrade flows with safe metadata markers
 *
 * Expected input:
 * {
 *   type: 'single' | 'bundle_2' | 'bundle_3' | 'bundle_4',
 *   modules: string[],
 *   billingPeriod: 'monthly' | 'annual' | 'yearly',
 *   successUrl: string,
 *   cancelUrl: string
 * }
 */

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import Stripe from 'npm:stripe@13.11.0';
import { shouldBlockNewSubscription } from '../../shared/duplicateSubscriptionGuard.ts';
import { areAllowedRedirectUrls } from '../../shared/safeRedirectOrigins.ts';
import { VERIFIED_LIVE_CATALOG, isValidLiveSalePrice } from '../../shared/verifiedCheckoutCatalog.ts';

const APP_URL = Deno.env.get('APP_URL') || 'https://pipekeeper.app';
const APP_ALLOWED_ORIGINS = Deno.env.get('APP_ALLOWED_ORIGINS') || '';

function getStripeClient() {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('STRIPE_SECRET_KEY not set');
  return new Stripe(key);
}

function safeStripeError(e: any): string {
  if (!e) return 'Unknown Stripe error';
  if (typeof e === 'string') return e;
  if (e.message) return e.message;
  try { return JSON.stringify(e); } catch { return String(e); }
}

type CheckoutType = 'single' | 'bundle_2' | 'bundle_3' | 'bundle_4';
type BillingPeriod = 'monthly' | 'annual';

// Accept both short ('whiskey') and full ('whiskeykeeper') module keys
const ALLOWED_MODULES = [
  'pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper',
  'pipe', 'whiskey', 'cigar', 'wine',
] as const;

// Normalize module key to canonical keeper form
function canonicalModule(m: string): string {
  const map: Record<string, string> = {
    pipe: 'pipekeeper',
    whiskey: 'whiskeykeeper',
    cigar: 'cigarkeeper',
    wine: 'winekeeper',
    coffee: 'pipekeeper', // fallback
  };
  return map[m] || m;
}

// Per-module single price IDs
const SINGLE_MODULE_PRICES: Record<string, Record<BillingPeriod, string | undefined>> = {
  pipekeeper: {
    monthly: Deno.env.get('VITE_STRIPE_PIPEKEEPER_MONTHLY'),
    annual: Deno.env.get('******'),
  },
  whiskeykeeper: {
    monthly: Deno.env.get('VITE_STRIPE_WHISKEYKEEPER_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_WHISKEYKEEPER_ANNUAL'),
  },
  cigarkeeper: {
    monthly: Deno.env.get('VITE_STRIPE_CIGARKEEPER_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_CIGARKEEPER_ANNUAL'),
  },
  winekeeper: {
    monthly: Deno.env.get('VITE_STRIPE_WINEKEEPER_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_WINEKEEPER_ANNUAL'),
  },
};

// Bundle price IDs
const BUNDLE_PRICES: Partial<Record<CheckoutType, Record<BillingPeriod, string | undefined>>> = {
  bundle_2: {
    monthly: Deno.env.get('VITE_STRIPE_FOUNDERS_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_FOUNDERS_ANNUAL'),
  },
  bundle_3: {
    monthly: Deno.env.get('VITE_STRIPE_THREE_BUNDLE_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_THREE_BUNDLE_ANNUAL'),
  },
  bundle_4: {
    monthly: Deno.env.get('VITE_STRIPE_FOUR_BUNDLE_MONTHLY'),
    annual: Deno.env.get('VITE_STRIPE_FOUR_BUNDLE_ANNUAL'),
  },
};

function resolvePriceId(type: CheckoutType, billingPeriod: BillingPeriod, modules: string[]): string | undefined {
  if (type === 'single') {
    const moduleKey = canonicalModule(modules[0] || '');
    return SINGLE_MODULE_PRICES[moduleKey]?.[billingPeriod];
  }
  return BUNDLE_PRICES[type]?.[billingPeriod];
}

function normEmail(email: unknown): string {
  return String(email || '').trim().toLowerCase();
}

function normalizeBillingPeriod(value: unknown): BillingPeriod | null {
  const raw = String(value || '').trim().toLowerCase();
  if (raw === 'monthly') return 'monthly';
  if (raw === 'annual' || raw === 'yearly') return 'annual';
  return null;
}

function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function normalizeModules(modules: unknown): string[] {
  if (!Array.isArray(modules)) return [];
  return unique(
    modules
      .map((m) => canonicalModule(String(m || '').trim().toLowerCase()))
      .filter(Boolean)
      .filter((m) => Object.keys(SINGLE_MODULE_PRICES).includes(m))
  );
}

function inferTypeFromModules(modules: string[]): CheckoutType | null {
  if (modules.length === 1) return 'single';
  if (modules.length === 2) return 'bundle_2';
  if (modules.length === 3) return 'bundle_3';
  if (modules.length === 4) return 'bundle_4';
  return null;
}

function normalizeType(inputType: unknown, modules: string[]): CheckoutType | null {
  const raw = String(inputType || '').trim().toLowerCase();

  if (raw === 'single') return modules.length === 1 ? 'single' : null;
  if (raw === 'bundle_2') return modules.length === 2 ? 'bundle_2' : null;
  if (raw === 'bundle_3') return modules.length === 3 ? 'bundle_3' : null;
  if (raw === 'bundle_4') return modules.length === 4 ? 'bundle_4' : null;

  return inferTypeFromModules(modules);
}

// Bundle prices grant a fixed product scope; reject requests that claim a
// different set of modules for the same Stripe price.
const CANONICAL_BUNDLE_MODULES: Record<string, string[]> = {
  bundle_2: ['pipekeeper', 'whiskeykeeper'],
  bundle_3: ['pipekeeper', 'whiskeykeeper', 'cigarkeeper'],
  bundle_4: ['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper'],
};

function isValidBundleScope(type: CheckoutType, modules: string[]): boolean {
  if (type === 'single') return modules.length === 1;
  const expected = CANONICAL_BUNDLE_MODULES[type];
  return Boolean(expected && expected.length === modules.length &&
    expected.every((module) => modules.includes(module)));
}

function getModuleDescriptor(type: CheckoutType, modules: string[]) {
  if (type === 'single') {
    return {
      productKind: 'single_module',
      primaryModule: modules[0] || '',
      moduleCount: '1',
      bundleName: '',
    };
  }

  return {
    productKind: 'bundle',
    primaryModule: '',
    moduleCount: String(modules.length),
    bundleName: type,
  };
}

function resolveCheckoutAppSlug(type: CheckoutType, modules: string[]): string {
  const allowedAppSlugs = new Set(['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper']);
  const candidate = String(modules[0] || '').trim().toLowerCase();
  if (type === 'single' && allowedAppSlugs.has(candidate)) {
    return candidate;
  }
  return 'pipekeeper';
}

async function findOrCreateStripeCustomer(base44: any, stripe: any, user: any, appSlug: string, appEnvironment: string) {
  const email = normEmail(user?.email);
  if (!email) {
    throw new Error('User email is required.');
  }

  if (user?.stripe_customer_id) {
    return {
      stripeCustomerId: String(user.stripe_customer_id),
      source: 'user_record',
    };
  }

  const candidates: any[] = [];

  try {
    const subsByUserId = user?.id
      ? await base44.asServiceRole.entities.Subscription.filter({ user_id: user.id })
      : [];
    if (Array.isArray(subsByUserId)) candidates.push(...subsByUserId);
  } catch (err) {
    console.error('[createModuleCheckoutSession] Subscription lookup by user_id failed; refusing checkout:', err);
    throw new Error('Unable to verify existing subscriptions. Please try again later.');
  }

  try {
    const subsByEmail = await base44.asServiceRole.entities.Subscription.filter({ user_email: email });
    if (Array.isArray(subsByEmail)) candidates.push(...subsByEmail);
  } catch (err) {
    console.error('[createModuleCheckoutSession] Subscription lookup by email failed; refusing checkout:', err);
    throw new Error('Unable to verify existing subscriptions. Please try again later.');
  }

  const customerIdFromSub =
    candidates.find((s) => s?.stripe_customer_id)?.stripe_customer_id ||
    candidates.find((s) => s?.customer_id)?.customer_id ||
    null;

  if (customerIdFromSub) {
    return {
      stripeCustomerId: String(customerIdFromSub),
      source: 'subscription_row',
    };
  }

  const existing = await stripe.customers.list({
    email,
    limit: 10,
  });

  const matchedCustomer = existing?.data?.find((c: any) => normEmail(c.email) === email) || null;

  if (matchedCustomer?.id) {
    return {
      stripeCustomerId: String(matchedCustomer.id),
      source: 'stripe_lookup',
    };
  }

  const created = await stripe.customers.create({
    email,
    metadata: {
      user_id: String(user?.id || ''),
      auth_user_id: String(user?.auth_user_id || ''),
      email,
      app: appSlug,
      app_slug: appSlug,
      app_environment: appEnvironment,
      legacy_app_slug: 'collectionkeeper',
      app_aliases: 'pipekeeper,collectionkeeper',
    },
  });

  return {
    stripeCustomerId: String(created.id),
    source: 'stripe_created',
  };
}

async function logCheckoutEvent(base44: any, payload: Record<string, unknown>) {
  try {
    await base44.asServiceRole.entities.SubscriptionIntegrationEvent.create({
      success: true,
      event_source: 'createModuleCheckoutSession',
      ...payload,
    });
  } catch (err) {
    console.warn('[createModuleCheckoutSession] Failed to log event:', err);
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const stripe = getStripeClient();
    const user = await base44.auth.me();

    if (!user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));

    const modules = normalizeModules(body?.modules);
    const billingPeriod = normalizeBillingPeriod(body?.billingPeriod);
    const type = normalizeType(body?.type, modules);
    const successUrl = String(body?.successUrl || '').trim();
    const cancelUrl = String(body?.cancelUrl || '').trim();

    if (!modules.length) {
      return Response.json({ error: 'At least one valid module is required.' }, { status: 400 });
    }

    if (!billingPeriod) {
      return Response.json({ error: 'Invalid billing period.' }, { status: 400 });
    }

    if (!type) {
      return Response.json({ error: 'Invalid checkout type for selected modules.' }, { status: 400 });
    }

    if (!isValidBundleScope(type, modules)) {
      return Response.json({
        error: 'Selected modules do not match the requested bundle product.',
        code: 'INVALID_BUNDLE_SCOPE',
      }, { status: 400 });
    }

    if (!successUrl || !cancelUrl) {
      return Response.json({ error: 'Missing redirect URLs.' }, { status: 400 });
    }

    if (!areAllowedRedirectUrls(successUrl, cancelUrl, APP_URL, APP_ALLOWED_ORIGINS)) {
      return Response.json({ error: 'Checkout redirect URLs are not allowed.' }, { status: 400 });
    }

    const moduleDescriptor = getModuleDescriptor(type, modules);
    const appSlug = resolveCheckoutAppSlug(type, modules);
    const appEnvironment =
      String(Deno.env.get('APP_ENV') || Deno.env.get('ENVIRONMENT') || 'production').trim().toLowerCase();
    const planKey = type === 'single'
      ? \`\${modules[0]}_pro_\${billingPeriod}\`
      : \`\${({ bundle_2: 'founders_bundle', bundle_3: 'three_module_bundle', bundle_4: 'four_module_bundle' })[type]}_\${billingPeriod}\`;
    const verifiedPlan = VERIFIED_LIVE_CATALOG[planKey];
    const priceId = resolvePriceId(type, billingPeriod, modules) || verifiedPlan?.price;
    if (!priceId || !verifiedPlan) {
      return Response.json({ error: 'Missing subscription price configuration.' }, { status: 500 });
    }
    let verifiedPriceId = priceId;
    let verifiedPrice;
    try {
      verifiedPrice = await stripe.prices.retrieve(priceId);
    } catch {
      console.warn('[createModuleCheckoutSession] Configured price lookup failed', planKey);
    }
    if (!isValidLiveSalePrice(planKey, verifiedPrice) && priceId !== verifiedPlan.price) {
      verifiedPriceId = verifiedPlan.price;
      try {
        verifiedPrice = await stripe.prices.retrieve(verifiedPriceId);
      } catch {
        verifiedPrice = null;
      }
    }
    if (!verifiedPrice) {
      return Response.json({ error: 'Subscription price is temporarily unavailable.', code: 'PRICE_UNAVAILABLE' }, { status: 503 });
    }
    const expectedInterval = billingPeriod === 'annual' ? 'year' : 'month';
    if (!verifiedPrice.active || verifiedPrice.type !== 'recurring' ||
        verifiedPrice.recurring?.interval !== expectedInterval || !isValidLiveSalePrice(planKey, verifiedPrice)) {
      return Response.json({ error: 'Subscription price is not available.', code: 'INVALID_PRICE' }, { status: 503 });
    }

    const { stripeCustomerId, source: customerSource } = await findOrCreateStripeCustomer(
      base44,
      stripe,
      user,
      appSlug,
      appEnvironment
    );

    const userId = String(user?.id || '');
    const authUserId = String(user?.auth_user_id || '');
    const email = normEmail(user.email);
    const modulesCsv = modules.join(',');
    const appAliases = Array.from(
      new Set(['collectionkeeper', 'pipekeeper', ...modules])
    ).join(',');
    const requestId = crypto.randomUUID();
    const isUpgradeIntent = type.startsWith('bundle') ? 'true' : 'false';

    const metadata: Record<string, string> = {
      app: appSlug,
      app_slug: appSlug,
      app_environment: appEnvironment,
      legacy_app_slug: 'collectionkeeper',
      app_aliases: appAliases,
      request_id: requestId,
      user_id: userId,
      auth_user_id: authUserId,
      user_email: email,
      checkout_type: type,
      billing_period: billingPeriod,
      modules_csv: modulesCsv,
      product_kind: moduleDescriptor.productKind,
      primary_module: moduleDescriptor.primaryModule,
      module_count: moduleDescriptor.moduleCount,
      bundle_name: moduleDescriptor.bundleName,
      upgrade_intent: isUpgradeIntent,
      initiated_from: 'module_upgrade_flow',
    };

    // ── Duplicate Subscription Guard (scope-aware) ──
    // Pass the FULL module array so the guard can identify bundle upgrades
    // (e.g., PipeKeeper single → 3-module bundle is an upgrade, not a duplicate)
    try {
      const byEmail = await base44.asServiceRole.entities.Subscription.filter({ user_email: email }, '-created_date', 50);
      const byUserId = userId ? await base44.asServiceRole.entities.Subscription.filter({ user_id: userId }, '-created_date', 50) : [];
      const existingSubs = [...new Map([...byEmail, ...byUserId].map((s: any) => [s.id, s])).values()];

      const guardResult = shouldBlockNewSubscription(existingSubs, billingPeriod, modules);
      if (guardResult.block) {
        console.warn(`[createModuleCheckoutSession] Blocked duplicate checkout for ${email} modules=[${modules.join(',')}]: ${guardResult.reason}`);
        return Response.json({
          success: false,
          error: `You already have an active subscription covering one or more of these modules (${modules.join(', ')}). Please manage your existing plan in subscription settings, or contact support if you believe this is an error.`,
          duplicate_block: true,
          existing_subscription_id: guardResult.existingSubscriptionId,
        }, { status: 409 });
      }
    } catch (e: any) {
      console.error('[createModuleCheckoutSession] Duplicate guard check failed; refusing checkout:', e?.message);
      return Response.json({
        success: false,
        code: 'SUBSCRIPTION_VERIFICATION_UNAVAILABLE',
        error: 'Unable to verify existing subscriptions. No payment was initiated. Please try again later.',
      }, { status: 503 });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: stripeCustomerId,
      success_url: successUrl.includes('?')
        ? `${successUrl}&session_id={CHECKOUT_SESSION_ID}`
        : `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
      allow_promotion_codes: true,
      line_items: [
        {
          price: verifiedPriceId,
          quantity: 1,
        },
      ],
      metadata,
      subscription_data: {
        metadata: {
          ...metadata,
          source: 'createModuleCheckoutSession',
        },
      },
      customer_update: {
        address: 'auto',
        name: 'auto',
      },
    });

    await logCheckoutEvent(base44, {
      user_email: email,
      event_type: 'checkout_session_created',
      details: {
        requestId,
        stripeCustomerId,
        customerSource,
        checkoutSessionId: session.id,
        checkoutType: type,
        billingPeriod,
        modules,
        priceId: verifiedPriceId,
        successUrl,
        cancelUrl,
        createdAt: new Date().toISOString(),
      },
    });

    return Response.json({
      success: true,
      url: session.url,
      sessionId: session.id,
      stripeCustomerId,
      checkoutType: type,
      billingPeriod,
      modules,
    });
  } catch (error) {
    console.error('[createModuleCheckoutSession] fatal error:', error);

    const message =
      error instanceof Error ? error.message : safeStripeError(error);

    return Response.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
});