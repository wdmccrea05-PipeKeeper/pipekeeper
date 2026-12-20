/**
 * Create Stripe checkout session for module-based subscription
 * 
 * HOTFIX: Canonical metadata is now written onto BOTH the checkout session
 * AND the Stripe Subscription object (via subscription_data.metadata) so
 * that the webhook can reliably sync the user on every subscription event,
 * even before a checkout.session.completed fires.
 */

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.21';
import Stripe from 'npm:stripe@13.11.0';
import { areAllowedRedirectUrls } from '../../shared/safeRedirectOrigins.ts';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));
const APP_URL = Deno.env.get('APP_URL') || 'https://pipekeeper.app';
const APP_ALLOWED_ORIGINS = Deno.env.get('APP_ALLOWED_ORIGINS') || '';

// Price IDs are public identifiers. Environment values win when present, but
// production checkout must not fail merely because VITE_* variables were not
// propagated into a Base44 function deployment. These fallbacks were verified
// against StripeProductRegistry on 2026-10-01.
const PLAN_TO_STRIPE_PRICE = {
  'pipekeeper_pro_monthly': Deno.env.get('VITE_STRIPE_PIPEKEEPER_MONTHLY') || 'price_1SsDgEDycvQWC88PmdvlxFDa',
  'pipekeeper_pro_annual': Deno.env.get('VITE_STRIPE_PIPEKEEPER_ANNUAL') || 'price_1SsDU6DycvQWC88PIwpmt7Oc', // Verified active annual Stripe price; runtime validation still required
  'whiskeykeeper_pro_monthly': Deno.env.get('VITE_STRIPE_WHISKEYKEEPER_MONTHLY') || 'price_1TBfYEDycvQWC88P5mfqoWzF',
  'whiskeykeeper_pro_annual': Deno.env.get('VITE_STRIPE_WHISKEYKEEPER_ANNUAL') || 'price_1TBfZPDycvQWC88Pk0T31lxi',
  'cigarkeeper_pro_monthly': Deno.env.get('VITE_STRIPE_CIGARKEEPER_MONTHLY') || 'price_1TBfbJDycvQWC88PIjsHAufT',
  'cigarkeeper_pro_annual': Deno.env.get('VITE_STRIPE_CIGARKEEPER_ANNUAL') || 'price_1TBfaeDycvQWC88PkAHy3qIC',
  'winekeeper_pro_monthly': Deno.env.get('VITE_STRIPE_WINEKEEPER_MONTHLY') || 'price_1TBfcdDycvQWC88PV0OV4t9B',
  'winekeeper_pro_annual': Deno.env.get('VITE_STRIPE_WINEKEEPER_ANNUAL') || 'price_1TBfd7DycvQWC88PHrCnHl1X',
  'three_module_bundle_monthly': Deno.env.get('VITE_STRIPE_THREE_BUNDLE_MONTHLY') || 'price_1TBfdyDycvQWC88PPKSN5uVJ',
  'three_module_bundle_annual': Deno.env.get('VITE_STRIPE_THREE_BUNDLE_ANNUAL') || 'price_1TBfekDycvQWC88P5nZsEr7j',
  'four_module_bundle_monthly': Deno.env.get('VITE_STRIPE_FOUR_BUNDLE_MONTHLY') || 'price_1TBffYDycvQWC88PA6qrWSRB',
  'four_module_bundle_annual': Deno.env.get('VITE_STRIPE_FOUR_BUNDLE_ANNUAL') || 'price_1TBfgDDycvQWC88P0Y3VwJa6',
  'founders_bundle_annual': Deno.env.get('VITE_STRIPE_FOUNDERS_ANNUAL') || 'price_1TBfhVDycvQWC88PdZ1jQNwX',
  'founders_bundle_monthly': Deno.env.get('VITE_STRIPE_FOUNDERS_MONTHLY') || 'price_1TKgGnDycvQWC88PwdJo75R5',
};

const VERIFIED_LIVE_CATALOG = {
  "founders_bundle_monthly": {
    "price": "price_1TKgGnDycvQWC88PwdJo75R5",
    "product": "prod_UJIsN3ZIYM39l1",
    "amount": 499
  },
  "founders_bundle_annual": {
    "price": "price_1TBfhVDycvQWC88PdZ1jQNwX",
    "product": "prod_U9zgWCcVSy6SLf",
    "amount": 4999
  },
  "four_module_bundle_annual": {
    "price": "price_1TBfgDDycvQWC88P0Y3VwJa6",
    "product": "prod_U9zfmFPmKTSkGU",
    "amount": 8999
  },
  "four_module_bundle_monthly": {
    "price": "price_1TBffYDycvQWC88PA6qrWSRB",
    "product": "prod_U9zeOPYwHXhX1r",
    "amount": 899
  },
  "three_module_bundle_annual": {
    "price": "price_1TBfekDycvQWC88P5nZsEr7j",
    "product": "prod_U9zegTGWcFAW3C",
    "amount": 7999
  },
  "three_module_bundle_monthly": {
    "price": "price_1TBfdyDycvQWC88PPKSN5uVJ",
    "product": "prod_U9zdDqSzgjXrv8",
    "amount": 799
  },
  "winekeeper_pro_annual": {
    "price": "price_1TBfd7DycvQWC88PHrCnHl1X",
    "product": "prod_U9zcwrzmvyJucY",
    "amount": 2999
  },
  "winekeeper_pro_monthly": {
    "price": "price_1TBfcdDycvQWC88PV0OV4t9B",
    "product": "prod_U9zbo4VNoNBZJB",
    "amount": 299
  },
  "cigarkeeper_pro_monthly": {
    "price": "price_1TBfbJDycvQWC88PIjsHAufT",
    "product": "prod_U9zaKstmbZsnCj",
    "amount": 299
  },
  "cigarkeeper_pro_annual": {
    "price": "price_1TBfaeDycvQWC88PkAHy3qIC",
    "product": "prod_U9zZuUutoBCcuL",
    "amount": 2999
  },
  "whiskeykeeper_pro_annual": {
    "price": "price_1TBfZPDycvQWC88Pk0T31lxi",
    "product": "prod_U9zYZVVxpdup5q",
    "amount": 2999
  },
  "whiskeykeeper_pro_monthly": {
    "price": "price_1TBfYEDycvQWC88P5mfqoWzF",
    "product": "prod_U9zXe8evWtSRyO",
    "amount": 299
  },
  "pipekeeper_pro_monthly": {
    "price": "price_1SsDgEDycvQWC88PmdvlxFDa",
    "product": "prod_TptTlzuNtRgHP4",
    "amount": 299
  },
  "pipekeeper_pro_annual": {
    "price": "price_1SsDU6DycvQWC88PIwpmt7Oc",
    "product": "prod_TptGxE1Op3ptVC",
    "amount": 2999
  }
};

/**
 * Build canonical metadata that is written to BOTH the checkout session
 * and the Stripe Subscription via subscription_data.metadata.
 * This ensures the webhook always has email + user_id regardless of
 * which event fires first.
 */
function buildCheckoutMetadata(planKey, selectedModules = [], user) {
  const allowedAppSlugs = new Set(['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper']);
  const toValidAppSlug = (value) => {
    const normalized = String(value || '').trim().toLowerCase();
    return allowedAppSlugs.has(normalized) ? normalized : 'pipekeeper';
  };

  const normalizedModules = Array.isArray(selectedModules)
    ? selectedModules.map((m) => String(m || '').trim().toLowerCase()).filter(Boolean)
    : [];
  const appAliases = Array.from(
    new Set(['collectionkeeper', 'pipekeeper', ...normalizedModules])
  ).join(',');

  const billingPeriod = planKey.includes('annual') ? 'annual' : 'monthly';

  let checkoutType = 'single_module';
  let productKind = 'module';
  let primaryModule = normalizedModules[0] || 'pipekeeper';
  let bundleName = '';
  let moduleCount = 1;
  let modulesCsv = primaryModule;
  let appSlug = toValidAppSlug(primaryModule || 'pipekeeper');

  if (planKey.includes('three_module')) {
    checkoutType = 'bundle_3';
    productKind = 'bundle';
    bundleName = 'three_module_bundle';
    moduleCount = 3;
    modulesCsv = 'pipekeeper,whiskeykeeper,cigarkeeper';
    primaryModule = 'pipekeeper';
    appSlug = 'pipekeeper';
  } else if (planKey.includes('four_module')) {
    checkoutType = 'bundle_4';
    productKind = 'bundle';
    bundleName = 'four_module_bundle';
    moduleCount = 4;
    modulesCsv = 'pipekeeper,whiskeykeeper,cigarkeeper,winekeeper';
    primaryModule = 'pipekeeper';
    appSlug = 'pipekeeper';
  } else if (planKey.includes('founders')) {
    checkoutType = 'bundle_2';
    productKind = 'founders';
    bundleName = 'founders_bundle';
    moduleCount = 2;
    modulesCsv = 'pipekeeper,whiskeykeeper';
    primaryModule = 'pipekeeper';
    appSlug = 'pipekeeper';
  } else {
    primaryModule = String(planKey).split('_pro_')[0];
    checkoutType = 'single_module';
    productKind = 'module';
    moduleCount = 1;
    modulesCsv = primaryModule;
    appSlug = toValidAppSlug(primaryModule || 'pipekeeper');
  }

  const appEnvironment =
    String(Deno.env.get('APP_ENV') || Deno.env.get('ENVIRONMENT') || 'production').trim().toLowerCase();

  return {
    app: appSlug,
    app_slug: appSlug,
    app_environment: appEnvironment,
    legacy_app_slug: 'collectionkeeper',
    app_aliases: appAliases,
    user_email: String(user?.email || '').trim().toLowerCase(),
    user_id: String(user?.id || user?.auth_user_id || '').trim(),
    plan_key: planKey,
    billing_period: billingPeriod,
    checkout_type: checkoutType,
    product_kind: productKind,
    primary_module: primaryModule,
    bundle_name: bundleName,
    module_count: String(moduleCount),
    modules_csv: modulesCsv,
  };
}

Deno.serve(async (req) => {
  // Validate env vars up-front and log exact missing items
  if (!Deno.env.get('STRIPE_SECRET_KEY')) {
    console.error('[createCheckoutSession] FATAL: STRIPE_SECRET_KEY is missing');
    return Response.json({ error: 'Stripe configuration error. Please contact support.' }, { status: 500 });
  }

  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const {
      planKey,
      selectedModules,
      successUrl,
      cancelUrl,
      // Billing intent fields — explicit action context from the UI
      actionType = 'new_purchase',
      currentPlanKey = null,
    } = await req.json();

    if (!planKey) {
      return Response.json({ error: 'Plan key is required' }, { status: 400 });
    }

    if (!areAllowedRedirectUrls(successUrl, cancelUrl, APP_URL, APP_ALLOWED_ORIGINS)) {
      return Response.json({ error: 'Checkout redirect URLs are not allowed.' }, { status: 400 });
    }

    // Validate actionType — no silent fallback to a wrong checkout type
    const validActionTypes = ['new_purchase', 'upgrade_existing', 'add_complementary_module'];
    if (!validActionTypes.includes(actionType)) {
      console.error(`[createCheckoutSession] Invalid actionType="${actionType}" for planKey="${planKey}"`);
      return Response.json(
        { error: `Invalid action type: ${actionType}. Cannot start checkout.` },
        { status: 400 }
      );
    }

    // Server-side hard stop: never open a second checkout for an existing
    // subscription upgrade, even if a client bypasses the UI.
    if (actionType === 'upgrade_existing') {
      return Response.json({
        error: 'Automatic subscription migration is not yet available. Your current plan remains active. Contact support for assistance.',
        code: 'SAFE_UPGRADE_REQUIRED',
      }, { status: 409 });
    }

    let priceId = PLAN_TO_STRIPE_PRICE[planKey];
    if (!priceId) {
      console.error(`[createCheckoutSession] Missing price ID for planKey="${planKey}". Check VITE_STRIPE_* env vars.`);
      return Response.json(
        {
          error: 'Checkout not available for this plan. Please select a different option.',
          code: 'MISSING_PRICE_ID',
          details: { planKey },
        },
        { status: 400 }
      );
    }

    // For upgrade_existing: validate that currentPlanKey is provided and makes sense.
    // The actual subscription cancellation is handled by the client via handleBundleUpgrade
    // before calling this endpoint. We just log the intent here for audit purposes.
    if (actionType === 'upgrade_existing' && !currentPlanKey) {
      console.warn(`[createCheckoutSession] upgrade_existing called without currentPlanKey for planKey="${planKey}"`);
    }

    // For add_complementary_module: we create a new subscription checkout without
    // canceling the user's existing subscription. This is intentional — the user
    // keeps their current plan and adds a second one.
    if (actionType === 'add_complementary_module') {
      console.log(`[createCheckoutSession] add_complementary_module: adding "${planKey}" alongside "${currentPlanKey}"`);
    }

    // Get or create Stripe customer
    let customerId;
    const existingCustomers = await stripe.customers.list({ email: user.email, limit: 1 });

    if (existingCustomers.data.length > 0) {
      customerId = existingCustomers.data[0].id;
    } else {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          user_id: String(user?.id || user?.auth_user_id || ''),
          user_email: String(user?.email || '').trim().toLowerCase(),
        },
      });
      customerId = customer.id;
    }

    // Check all active provider subscriptions, including historical Stripe prices.
    // Never treat a new price ID as proof of a new entitlement.
    const planModules: Record<string, string[]> = {
      pipekeeper: ['pipekeeper'], whiskeykeeper: ['whiskeykeeper'],
      cigarkeeper: ['cigarkeeper'], winekeeper: ['winekeeper'],
      founders: ['pipekeeper', 'whiskeykeeper'],
      three: ['pipekeeper', 'whiskeykeeper', 'cigarkeeper'],
      four: ['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper'],
    };
    const modulesForPlan = (key: string): string[] => {
      if (key.startsWith('founders_bundle_')) return planModules.founders;
      if (key.startsWith('three_module_bundle_')) return planModules.three;
      if (key.startsWith('four_module_bundle_')) return planModules.four;
      const module = key.split('_pro_')[0];
      return planModules[module] || [];
    };
    const requestedModules = modulesForPlan(planKey);
    if (!requestedModules.length) {
      return Response.json({ error: 'Unrecognized subscription plan.', code: 'UNKNOWN_PLAN' }, { status: 400 });
    }
    const currentSubscriptions = [];
    let cursor: string | undefined;
    do {
      const page = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100, ...(cursor ? { starting_after: cursor } : {}) });
      currentSubscriptions.push(...page.data);
      cursor = page.has_more ? page.data[page.data.length - 1]?.id : undefined;
    } while (cursor);
    const activeSubscriptions = currentSubscriptions.filter((sub) =>
      ['active', 'trialing', 'past_due'].includes(sub.status)
    );
    const recognizedPriceToPlan = new Map([
      ...Object.entries(PLAN_TO_STRIPE_PRICE).map(([key, value]) => [value, key]),
      ...Object.entries(VERIFIED_LIVE_CATALOG).map(([key, value]) => [value.price, key]),
    ]);
    const knownModules = new Set(['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper']);
    const overlaps = (a: string[], b: string[]) => a.some((module) => b.includes(module));
    const collisions = [];
    for (const sub of activeSubscriptions) {
      const owned = new Set<string>();
      let unresolved = false;
      for (const item of sub.items.data) {
        const itemPriceId = item.price?.id;
        const fromPrice = modulesForPlan(recognizedPriceToPlan.get(itemPriceId) || '');
        const metadata = sub.metadata || {};
        const fromPlan = modulesForPlan(metadata.plan_key || '');
        const fromCsv = String(metadata.modules_csv || '').split(',').map((v) => v.trim().toLowerCase()).filter((v) => knownModules.has(v));
        // Historical prices: Stripe product metadata/name is authoritative when available.
        let fromProduct: string[] = [];
        if (!fromPrice.length && !fromPlan.length && !fromCsv.length) {
          const productId = typeof item.price?.product === 'string' ? item.price.product : item.price?.product?.id;
          if (productId) {
            const product = await stripe.products.retrieve(productId);
            const productModules = String(product.metadata?.modules_csv || product.metadata?.modules || '').split(',').map((v) => v.trim().toLowerCase()).filter((v) => knownModules.has(v));
            fromProduct = productModules;
            if (!fromProduct.length) {
              const name = String(product.name || '').toLowerCase();
              if (name.includes('founders') || name.includes('2-module')) fromProduct = planModules.founders;
              else if (name.includes('3-module') || name.includes('three-module')) fromProduct = planModules.three;
              else if (name.includes('4-module') || name.includes('four-module')) fromProduct = planModules.four;
              else fromProduct = [...knownModules].filter((module) => name.includes(module));
            }
          }
        }
        const resolved = fromPrice.length ? fromPrice : fromPlan.length ? fromPlan : fromCsv.length ? fromCsv : fromProduct;
        if (!resolved.length) unresolved = true;
        resolved.forEach((module) => owned.add(module));
      }
      if (overlaps(requestedModules, [...owned])) collisions.push(sub.id);
      // For a new purchase, ambiguous legacy subscriptions require review, not another charge.
      if (unresolved && actionType === 'new_purchase') {
        return Response.json({
          error: 'An existing subscription needs billing review before another purchase can be started.',
          code: 'EXISTING_SUBSCRIPTION_REVIEW_REQUIRED',
        }, { status: 409 });
      }
    }
    if (collisions.length && actionType !== 'upgrade_existing') {
      return Response.json({
        error: 'You already have a subscription covering one or more selected modules. Please manage or upgrade your existing subscription.',
        code: 'OVERLAPPING_SUBSCRIPTION',
      }, { status: 409 });
    }
    if (actionType === 'upgrade_existing' && collisions.length) {
      // The old subscription must be migrated/canceled by a verified upgrade workflow first.
      // Merely passing an actionType must not bypass duplicate-billing protection.
      return Response.json({ error: 'Existing overlapping subscription must be reconciled before starting a replacement checkout.', code: 'UPGRADE_REVIEW_REQUIRED' }, { status: 409 });
    }

    // Build canonical metadata — same object goes on session AND subscription
    const metadata = buildCheckoutMetadata(planKey, selectedModules || [], user);

    // Include billing intent in metadata for audit / webhook processing
    metadata.action_type = actionType;
    if (currentPlanKey) {
      metadata.current_plan_key = currentPlanKey;
    }

    // Validate the actual Stripe catalog immediately before checkout.
    // Historical fallback IDs may remain in source after a price is archived.
    // Never create a session for an inactive, one-time or wrong-interval price.
    const verifiedPlan = VERIFIED_LIVE_CATALOG[planKey];
    const expectedInterval = planKey.endsWith('_annual') ? 'year' : 'month';
    const isValidSalePrice = (price) => {
      const productId = typeof price?.product === 'string' ? price.product : price?.product?.id;
      return Boolean(verifiedPlan && price?.active && price.type === 'recurring' &&
        price.recurring?.interval === expectedInterval && price.recurring?.interval_count === 1 &&
        price.currency === 'usd' && price.unit_amount === verifiedPlan.amount &&
        productId === verifiedPlan.product && price.livemode === true);
    };
    let stripePrice;
    try {
      stripePrice = await stripe.prices.retrieve(priceId);
    } catch (error) {
      console.warn('[createCheckoutSession] Configured price lookup failed for', planKey);
    }
    // Environment overrides can be stale/deleted. Fall back only to the exact
    // live price independently verified for this plan, never an arbitrary same-cost product.
    if (!isValidSalePrice(stripePrice) && verifiedPlan && priceId !== verifiedPlan.price) {
      priceId = verifiedPlan.price;
      try {
        stripePrice = await stripe.prices.retrieve(priceId);
      } catch {
        stripePrice = null;
      }
    }
    if (!stripePrice) {
      return Response.json({
        error: 'Unable to verify this subscription price. Please try again later.',
        code: 'PRICE_VERIFICATION_UNAVAILABLE',
      }, { status: 503 });
    }
    if (!stripePrice.active || stripePrice.type !== 'recurring' ||
        stripePrice.recurring?.interval !== expectedInterval || !isValidSalePrice(stripePrice)) {
      console.error('[createCheckoutSession] Invalid Stripe price configuration', { planKey });
      return Response.json({
        error: 'This subscription price is currently unavailable. Please contact support.',
        code: 'INACTIVE_OR_MISMATCHED_PRICE',
      }, { status: 409 });
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: successUrl,
      cancel_url: cancelUrl,
      // Metadata on the session itself (for checkout.session.completed)
      metadata,
      // HOTFIX: Also write metadata onto the subscription so that
      // customer.subscription.* events carry user identity without
      // depending solely on the checkout session event.
      subscription_data: {
        metadata,
      },
      customer_update: { address: 'auto' },
    });

    if (!session?.url) {
      console.error('[createCheckoutSession] Stripe session created but no URL returned. Session ID:', session?.id);
      throw new Error('Stripe checkout session created without URL');
    }

    return Response.json({
      ok: true,
      url: session.url,
      sessionUrl: session.url,
      sessionId: session.id,
      planKey,
      priceId,
    });
  } catch (error) {
    console.error('[Checkout] Error creating session:', error);
    return Response.json(
      { error: error.message || 'Failed to create checkout session' },
      { status: 500 }
    );
  }
});
