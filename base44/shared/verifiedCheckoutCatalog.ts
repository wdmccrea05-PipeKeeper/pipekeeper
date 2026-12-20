// Active CollectionKeeper products and prices verified read-only against Stripe on 2026-12-19.
export const VERIFIED_LIVE_CATALOG: Record<string, { price: string; product: string; amount: number }> = {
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

export function isValidLiveSalePrice(planKey: string, price: any): boolean {
  const expected = VERIFIED_LIVE_CATALOG[planKey];
  const productId = typeof price?.product === 'string' ? price.product : price?.product?.id;
  return Boolean(expected && price?.active && price.type === 'recurring' &&
    price.recurring?.interval === (planKey.endsWith('_annual') ? 'year' : 'month') &&
    price.recurring?.interval_count === 1 && price.currency === 'usd' &&
    price.unit_amount === expected.amount && productId === expected.product &&
    price.livemode === true);
}
