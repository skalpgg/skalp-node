# skalp

The official Skalp SDK for Node.js and edge runtimes: hosted checkout, subscriptions, your product catalog and key stock, webhook verification and license checks, with types for every response.

Full documentation with Next.js, Express, NestJS, Hono and Fastify examples: https://skalp.gg/docs/sdk

```sh
npm install @skalpgg/sdk
```

Runs on Node 20+, Bun, Deno, Vercel Edge and Cloudflare Workers. No dependencies; ships ESM, CommonJS and types.

## Game servers

Skalp also runs stores for FiveM, Minecraft and Rust servers. Our server plugins deliver each purchase in game, and `skalp.gameCatalog.get(game)` lists what your servers report. Want Skalp on another game? Write to us at https://skalp.gg/contact.

## 2.7.0

`checkout.create` takes `country`, a two-letter code such as `'DE'`. The hosted page opens with that country selected, and the buyer can still change it. `currency` also takes `'GBP'`, `'CAD'`, `'AUD'`, `'CHF'`, `'DKK'`, `'SEK'` and `'NOK'`. Every object has `livemode`, which is `false` for data from a test mode key.

## 2.6.0

`PaymentProvider` is `'CARD'`, `'CRYPTO'`, `'PAYPAL'` or `'GIFT_CARD'`, and a subscription's `cancelReason` is `'requested'`, `'payment_failure'`, `'dispute'`, `'payment_provider'` or `'expired'`. These are the only values the API returns.

## 2.5.0

`checkout.create` takes `currency`: `'EUR'`, `'USD'`, `'PLN'` or `'BRL'`. The buyer pays in that currency whatever their country. See [Orders and customers](#orders-and-customers).

## 2.4.0

`headless.baskets.checkout(ident, { skipCart: true })` returns a `url` that goes straight to payment when the buyer's Skalp cart holds exactly that basket. Otherwise the buyer sees the cart, as without the flag.

## 2.3.0

`skalp.gameCatalog.get(game)` returns what your connected game servers reported for one game: the servers, plus items, vehicles, accounts and groups. Every entry lists the ids of the servers that have it, so you can pick rewards for a product's `deliveryPayload` that exist on the server it delivers to. It needs `products:read`.

## 2.2.0

`flashSales` creates and edits flash sales: a percent off one product until `endAt`, optionally for the first `maxQuantity` units. `ProductSale` carries `quantity`, the units on sale in total, so you can show "37 of 100 left" from `remaining` and `quantity`.

## 2.1.0

`paymentProvider` can also be `'GIFT_CARD'`, for an order a Skalp gift card paid in full. `Order` and the order webhooks carry `giftCardAmount`: the part paid with gift cards, in the order currency and the same units as `amount`, `0` without one.

## Upgrading to 2.0

2.0.0 changes payment values in responses and webhooks. `paymentProvider` is now `'CARD' | 'CRYPTO' | 'PAYPAL'`. A failed payment step throws `SkalpError` with `code` `PAYMENT_PROVIDER_ERROR` or `PAYMENT_PROVIDER_UNAVAILABLE`, and `subscription.canceled` can carry `cancelReason: 'payment_provider'`. `invoiceId` and `disputeId` are opaque ids, the same in responses and webhooks. The types still accept the old values, so code that compares them keeps compiling, but it should check the new ones. The method signatures are unchanged.

## Quickstart

```sh
SKALP_API_KEY=sk_live_xxx
SKALP_WEBHOOK_SECRET=your_webhook_secret
```

```ts
import { Skalp } from '@skalpgg/sdk'

const skalp = new Skalp()

const session = await skalp.checkout.create({
  productId: 'prod_xxx',
  customerEmail: 'buyer@example.com',
  returnUrl: 'https://example.com/thanks',
})

console.log(session.url)
```

Send the buyer to `session.url`, then confirm the payment from the `order.paid` webhook.

`new Skalp()` reads `SKALP_API_KEY` and `SKALP_WEBHOOK_SECRET`. You can also pass them in: `new Skalp('sk_live_xxx')` or `new Skalp({ apiKey, storeToken, webhookSecret, baseUrl, timeout, maxRetries, fetch })`.

Create the key on the API keys page of your dashboard. Each key is bound to one store.

## Methods

| Method | Scope |
| --- | --- |
| `me()` | none |
| `checkout.create({ productId, quantity?, customerEmail?, metadata?, couponCode?, returnUrl?, customFields?, player?, ads?, currency? })` | `checkout:write` |
| `checkout.get(id)` | `checkout:read` |
| `orders.list({ status?, productId?, email?, identifier?, createdAfter?, createdBefore?, updatedSince?, limit?, offset? })` | `orders:read` |
| `orders.get(id)` | `orders:read` |
| `orders.cancel(id)` | `orders:write` |
| `orders.redeliver(id)` | `orders:write` |
| `orders.replace(id, { serialIds?, values?, reason? })` | `orders:write` |
| `products.list({ status?, limit?, offset? })` | `products:read` |
| `products.get(idOrSlug)` | `products:read` |
| `products.create({ name, price, fulfillmentType?, submit?, ... })` | `products:write` |
| `products.update(idOrSlug, { price?, status?: 'DRAFT' \| 'ARCHIVED', ... })` | `products:write` |
| `products.archive(idOrSlug)` | `products:write` |
| `products.submit(idOrSlug)` | `products:write` |
| `products.stock(idOrSlug)` | `products:read` |
| `products.listSerials(idOrSlug, { status?, limit?, offset? })` | `products:write` |
| `products.addSerials(idOrSlug, { serials?, text?, delimiter? })` | `products:write` |
| `products.deleteSerial(idOrSlug, serialId)` | `products:write` |
| `categories.list()` | `products:read` |
| `categories.create({ name })` / `categories.update(id, { name?, sortOrder? })` / `categories.delete(id)` | `products:write` |
| `gameCatalog.get(game)` | `products:read` |
| `groups.list()` / `groups.get(id)` | `products:read` |
| `groups.create({ title, productIds, ... })` / `groups.update(id, { ... })` / `groups.delete(id)` | `products:write` |
| `coupons.list()` / `coupons.get(id)` | `coupons:read` |
| `coupons.create({ code, discountType?, discountPercent?, discountAmount?, validFrom?, validTo?, maxUses?, subscriptionDuration?, subscriptionMonths?, ... })` / `coupons.update(id, { ... })` / `coupons.delete(id)` | `coupons:write` |
| `flashSales.list({ productId? })` / `flashSales.get(id)` | `products:read` |
| `flashSales.create({ productId, discountPercent, endAt, startAt?, maxQuantity?, title?, subscriptionDuration?, subscriptionMonths? })` / `flashSales.update(id, { title?, discountPercent?, endAt?, maxQuantity? })` / `flashSales.end(id)` | `products:write` |
| `customers.list({ search?, limit?, offset? })` / `customers.get(id)` | `customers:read` |
| `customers.create({ email, name?, note? })` / `customers.update(id, { name?, note? })` / `customers.delete(id)` | `customers:write` |
| `levels.get()` / `levels.customer(email)` | `customers:read` |
| `levels.giveXp(email, amount, reason?)` | `customers:write` |
| `levels.setProductRule(productIds, rule)` | `products:write` |
| `feedback.list({ productId?, rating?, limit?, offset? })` / `feedback.get(id)` | `feedback:read` |
| `feedback.reply(id, { message })` / `feedback.appeal(id, { reason })` | `feedback:write` |
| `queries.list({ status?, limit?, offset? })` / `queries.get(id)` | `queries:read` |
| `queries.reply(id, { message })` / `queries.close(id)` / `queries.reopen(id)` | `queries:write` |
| `blacklist.list({ type? })` / `blacklist.add({ type, value, note? })` / `blacklist.remove(id)` | `blacklist:read` / `blacklist:write` |
| `whitelist.list({ type? })` / `whitelist.add({ type, value, note? })` / `whitelist.remove(id)` | `whitelist:read` / `whitelist:write` |
| `subscriptions.createCheckout({ productId \| productSlug, externalCustomerId?, customerEmail?, currency?, ads?, ... })` | `checkout:write` |
| `subscriptions.getCheckout(id)` | `checkout:read` |
| `subscriptions.list({ externalCustomerId?, status?, updatedSince?, limit?, offset? })` | `subscriptions:read` |
| `subscriptions.get(id)` | `subscriptions:read` |
| `subscriptions.changePlan(id, { productId \| productSlug })` | `subscriptions:write` |
| `subscriptions.update(id, { externalCustomerId })` | `subscriptions:write` |
| `subscriptions.cancel(id)` | `subscriptions:write` |
| `subscriptions.createUsageCharge(id, { amount, currency, description, idempotencyKey, periodStart, periodEnd })` | `subscriptions:write` |
| `subscriptions.listInvoices(id)` | `subscriptions:read` |
| `usage.ingest(event \| events[])` | `usage:write` |
| `usage.summary({ meter, customer?, from?, to?, interval? })` | `usage:read` |
| `credits.get({ customerId \| externalCustomerId \| customerEmail })` | `usage:read` |
| `credits.transactions({ customer, meter?, limit?, offset? })` | `usage:read` |
| `credits.grant({ meter, customer, amount, idempotencyKey, expiresAt?, note? })` | `usage:write` |
| `meters.list()` | `usage:read` |
| `meters.create({ name, unit?, key? })` | `usage:write` |
| `coins.createCheckout({ steamHex, coins, idempotencyKey?, returnUrl? })` | `coins:purchase` |
| `coins.getCheckoutStatus(reference)` | `coins:read` |
| `licenses.validate({ key, productId?, hardwareId? })` | `licenses:validate` |
| `licenses.resetDevices({ key, hardwareId? })` | `licenses:write` |
| `licenses.verify({ licenseKey, serverIp, serverKey, serverPort? })` | none |
| `licenses.heartbeat({ licenseKey, serverIp })` | none |
| `webhooks.list()` | `webhooks:read` |
| `webhooks.create({ url, events, productIds? })` / `webhooks.delete(id)` | `webhooks:write` |
| `webhooks.constructEvent(rawBody, headers)` | none |
| `webhooks.verify(rawBody, headers)` | none |

`products:write` does not include `products:read`: a key that manages the catalog usually needs both. Every catalog call counts against the key's rate limit.

### Ad conversions

If the store connected Meta, TikTok or Google Analytics under Integrations, pass `ads` and the purchase reaches them once it is paid. `consent` is what the buyer allowed in your cookie banner: `ads` for Meta and TikTok, `analytics` for Google Analytics. `cookies` are the buyer's `_fbp`, `_fbc`, `_ttp`, `_ga` and `_ga_<stream>` cookies from your site, copied as they are. Without consent nothing is sent.

```ts
const session = await skalp.checkout.create({
  productId: 'prod_xxx',
  ads: {
    consent: { ads: true, analytics: true },
    cookies: { _fbp: req.cookies._fbp, _ga: req.cookies._ga },
    fbclid: req.query.fbclid,
    pageUrl: 'https://example.com/pricing',
  },
})
```

## Catalog

```ts
const product = await skalp.products.create({
  name: 'Aurora Pro key',
  price: 19.5,
  fulfillmentType: 'SERIAL',
})

const { added, skipped, stock } = await skalp.products.addSerials(product.id, {
  text: await readFile('keys.txt', 'utf8'),
})

await skalp.products.submit(product.id)
```

A product starts as a `DRAFT`. `submit` sends it to review, and the review sets `ACTIVE` or `REJECTED`; read the product to see which. `update` accepts only `DRAFT` and `ARCHIVED` as a `status`, and `archive` takes a product off sale without deleting anything. Pass `null` to `update` to clear `comparePrice`, `storeCategoryId`, `dynamicUrl`, `licenseDurationDays` or `trialPrice`. `trialPrice` is what the buyer pays for the trial of a recurring product in a digital store, in the store currency, and `null` makes the trial free. Every price is net and VAT goes on top, unless the store sets prices with VAT: then `pricesIncludeVat` is `true` on the product and every buyer pays the price as it is.

`price` is in your store currency, and buyers in Poland, the euro area, the US and Brazil pay it converted at the day's rate. To charge a round local price instead, pass `prices: [{ currency: 'PLN', price: 79 }]`: up to three currencies other than the store one, from 5 to 999999 each, not on coin packs. The list replaces the old one, and `[]` removes them.

`addSerials` splits `text` on new lines unless you pass `delimiter` (`'comma'`, `'semicolon'` or any other string). A key the product already has is counted in `skipped` and not added again. `listSerials` returns the plain key values, which is why it needs `products:write`.

## Orders and customers

```ts
const { data: orders } = await skalp.orders.list({ status: 'COMPLETED', updatedSince: lastSync, limit: 100 })

await skalp.orders.cancel(order.id)

const { data: mine } = await skalp.orders.list({ identifier: ['steam:110000112345679', 'discord:123456789012345678'] })

await skalp.orders.redeliver(order.id)

const { replacements } = await skalp.orders.replace(order.id, { reason: 'Key does not activate' })
```

`cancel` works only on a `PENDING` order and returns it as `CANCELED`. `replace` swaps the delivered keys of a completed order: with no `serialIds` it replaces every key, and with no `values` it draws the new ones from stock (`values` is required for keys that come from your server). The replacement keys come back in `replacements[].value`. `orders.get` also returns `serialsReplaced`, the `replacements` history and `serials`: the id, status, `deliveredAt` and `replacedById` of every delivered or replaced key (never its value), which are the ids `serialIds` expects.

`identifier` keeps the orders of one player (up to 10 values of up to 200 characters; a longer list or value is a 400). A value is a game identity: `steam:<hex>`, a SteamID64, any `kind:value` such as `discord:123456789012345678` or `license:abc...`, or a bare value. It matches orders whose buyer or gift recipient connected that Steam account, or where a checkout custom field answer equals the value (case and a leading `kind:` prefix on either side are ignored). It combines with the other filters.

`redeliver` takes the order's id or its number (`SKP-XXXX-XXXX-XXXX`) and sends a completed order that was not delivered again: a `FAILED` delivery goes back to `PENDING` and the `order.paid` and `purchase.completed` webhooks are sent again to the store's game server, which delivers it as a normal purchase. It returns the order as `orders.get` does. It answers 400 when the order is not `COMPLETED`, is already `DELIVERED`, is a gift nobody has claimed yet, or never had a licence issued, and 404 when the order is not in the key's store.

`updatedSince` lists oldest change first, so you can page through it and keep the last `updatedAt` as your cursor; without it, newest orders come first. Amounts are in major units (`19.5`).

Coupons take `validFrom`, `validTo` as an ISO string or a `Date`; `coupons.update` accepts `null` to clear `validTo`, `maxUses`, `minPurchaseAmount`, `subscriptionMonths` and `description`. On a subscription, `subscriptionDuration` sets how long the discount lasts: `ONCE` (the default), `REPEATING` for `subscriptionMonths` (1 to 36) or `FOREVER`.

A flash sale takes `productId` as an ID or a slug, `discountPercent` from 1 to 90 and `startAt`, `endAt` as an ISO string or a `Date` (`startAt` is now if left out). A product can have one running or scheduled sale at a time. `maxQuantity` caps the units sold at the sale price; `flashSales.update` refuses a limit below `soldCount` and takes `null` to remove it. `isActive` is true while the sale runs. `end` stops it now.

```ts
const sale = await skalp.flashSales.create({
  productId: 'lifetime',
  discountPercent: 20,
  endAt: new Date('2026-12-31T23:59:59Z'),
  maxQuantity: 100,
})
console.log(`${sale.remaining} of ${sale.maxQuantity} left`)
```

`me()` returns the store and the key you are using, with its scopes. `checkout.create` takes `player`, a `name` and game `ids` such as `steamid64` or `mc_name`, when your server already knows who gets the order. Its `currency`, one of `'EUR'`, `'USD'`, `'PLN'` or `'BRL'`, charges the buyer in that currency whatever their country: the product's price in it if you set one, otherwise the day's rate, plus 1% into PLN or BRL. VAT still follows the buyer's country, and payment methods follow both their country and the currency. Orders carry `serviceFee`, the buyer fee included in `amount`, and customers carry `spent`, one total per currency.

## Buyer levels

When a store has levels on, buyers earn 10 XP for every unit of store currency they spend. `levels.get()` returns the ladder and any running XP boost. `levels.customer(email)` returns one buyer's XP, level and level discount. An email without an account comes back at level 1 with 0 XP. `levels.giveXp` adds XP, or takes it away with a negative amount, up to 1,000,000 at a time. The buyer needs a Skalp account, and a store with levels off answers 400 `LEVELS_DISABLED`.

```ts
const { level, xpToNext } = await skalp.levels.giveXp('buyer@example.com', 250, 'Won the weekend event')
```

Each tier carries its perks: `discountPercent`, a one-time `gift` coupon, a Discord role, `gemMultiplier` for Ametysty and `gameReward` (only its `label`; the command stays private). `badgeUrl` is the image the seller uploaded for the level, or `null` for the built-in badge. `levels.customer` returns the buyer's `gemMultiplier` and `badgeUrl` too.

### Level-locked products

A product with `minLevel` can only be bought from that level up. Buyers below it still see it. Pick one of three rules:

- Level only: `minLevel` alone. The lock stays until you clear it.
- Early access: `minLevel` plus `earlyAccessHours` (1 to 720). That level buys first, everyone else after the hours run out. On a product that is not out yet, the hours start when it goes live; on a live product they start now and come back as `minLevelUntil`.
- Until a date: `minLevel` plus `minLevelUntil`.

Send `earlyAccessHours` or `minLevelUntil`, not both (400 `LEVEL_RULE_CONFLICT`). `minLevel: null` clears the rule. `products.create` and `products.update` take these fields; `levels.setProductRule` sets one rule on up to 100 products at once and returns every product that has a rule. `earlyAccessHours` is only in your own API responses, never on the storefront.

```ts
await skalp.levels.setProductRule(['prod_1', 'prod_2'], { minLevel: 4, earlyAccessHours: 48 })
await skalp.levels.setProductRule(['prod_1'], null)
```

`customer.level_up` and `customer.level_down` are not in the default webhook list: subscribe to them by name. `data` carries `email`, `userId`, `level`, `previousLevel`, `xp` and the `tier` the buyer is on now.

## Support and access rules

`feedback` and `queries` expose product reviews and buyer conversations. `queries.reply`, `close` and `reopen` return the whole conversation with its `messages`. `blacklist` and `whitelist` use the same calls, each with its own read and write scope; a whitelisted buyer is never blocked by a blacklist rule.

```ts
await skalp.blacklist.add({ type: 'EMAIL', value: 'chargeback@example.com', note: 'Disputed order 1042' })
```

`type` is `EMAIL`, `IP`, `COUNTRY`, `ISP`, `ASN` or `HOST`. `blacklist.list` and `whitelist.list` return every rule as one array, not a page.

## Credits and usage

Create a meter in the dashboard (or with `meters.create`), add credits to a product, then report usage as it happens:

```ts
const { balance, access } = await skalp.usage.ingest({
  meter: 'tokens',
  externalCustomerId: user.id,
  quantity: 1250,
  idempotencyKey: requestId,
})

if (!access) return showTopUp()
```

Pass your own user ID as `externalCustomerId` to `checkout.create` or `subscriptions.createCheckout` and the credits from that purchase land on that customer. `subscriptions.list` and `subscriptions.update` take it too, and `externalRef` still works as its older name. The first event for a new ID also needs `customerEmail`.

The same `idempotencyKey` is recorded once and comes back with `duplicate: true`. Send up to 1000 events as an array, and each one gets its own result or `error`. With `requireCredits: true` an event that would go below zero is refused with a 402 `INSUFFICIENT_CREDITS` and nothing is written. `credits.granted` and `credits.depleted` webhooks tell you when a balance changes hands.

## Usage charges

```ts
const charge = await skalp.subscriptions.createUsageCharge(subscription.id, {
  amount: 12.34,
  currency: 'EUR',
  description: 'Traffic over your plan, September 2026',
  idempotencyKey: `overage:${tenantId}:2026-09`,
  periodStart: new Date('2026-09-01T00:00:00Z'),
  periodEnd: new Date('2026-10-01T00:00:00Z'),
})

if (charge.status === 'open') await emailPaymentLink(charge.hostedUrl)
```

The same `idempotencyKey` always returns the same charge, so retry with it after a timeout or a 5xx. A `502 PAYMENT_PROVIDER_ERROR` or `503 PAYMENT_PROVIDER_UNAVAILABLE` keeps the charge, so the same retry is safe.

## Headless baskets

Build your own cart on the Headless API and let Skalp take the payment. These calls use the store's public token (`pk_...`, from Integrations → Headless API) instead of the secret key, so they also run in the browser. Pass it as `storeToken` or set `SKALP_STORE_TOKEN`.

```ts
const skalp = new Skalp({ storeToken: 'pk_live_xxx' })

const { ident } = await skalp.headless.baskets.create()
await skalp.headless.baskets.addItem(ident, { productId: 'prod_a', quantity: 2 })
await skalp.headless.baskets.addItem(ident, { productId: 'prod_b' })

const { url } = await skalp.headless.baskets.checkout(ident, {
  externalRef: 'cart-42',
  metadata: { customerId: 'cus_981' },
  returnUrl: 'https://shop.example.com/thanks',
  skipCart: true,
})
```

Send the buyer to `url`. It opens the Skalp cart with the basket's items and coupon, where the buyer checks them and pays. With `skipCart: true` the buyer goes straight to payment when their cart holds exactly that basket; otherwise the cart shows as usual. The other basket calls are `get`, `updateItem(ident, productId, { quantity })`, `removeItem`, `setCoupon(ident, code)` and `removeCoupon`; each returns the basket with server-side prices.

`externalRef` (up to 255 characters) and `metadata` (up to 10 string values) come back on the paid order: as `externalRef`, `basketIdent` and `metadata` in `order.paid`, `purchase.completed` and `orders.get`. They are attached only when the buyer pays for exactly the basket's items, and only one order can claim a basket. Once a basket is paid, `checkout` and every change answer 409 with `code: 'BASKET_COMPLETED'`, so start a new basket for the next order.

After a card, wallet, PayPal or crypto payment, the buyer goes back to `returnUrl` with `orderId` and `externalRef` added to its query string. Its host must be on the store's Allowed return domains (Integrations → Headless API), otherwise `checkout` answers 400 with `code: 'RETURN_URL_NOT_ALLOWED'`. It must be https; plain http works only for `localhost`.

The return URL is not proof of payment, since anyone can open it. Mark the order paid from the signed `order.paid` webhook or from `orders.get` with your secret key, and check that `basketIdent` or `externalRef` and the amount match your order.

## Webhooks

Pass the raw request body, not parsed JSON, together with the request headers. `constructEvent` checks the `Skalp-Signature` header, an HMAC-SHA256 over the timestamp and the exact bytes Skalp sent, and rejects deliveries older than 5 minutes.

```ts
export async function POST(request: Request) {
  const event = await skalp.webhooks.constructEvent(await request.text(), request.headers).catch(() => null)
  if (!event) return new Response('Invalid signature', { status: 400 })

  if (event.type === 'order.paid') {
    await grantAccess(event.data.buyerEmail, event.data.licenses ?? [])
  }
  return new Response(null, { status: 200 })
}
```

`webhooks.create` returns the endpoint's signing `secret` once, so store it then. `events` takes event names or `'*'` for all of them.

```ts
const { id, secret } = await skalp.webhooks.create({ url: 'https://example.com/skalp', events: ['order.paid', 'subscription.renewed'] })
```

A webhook with the default events receives every purchase as both `order.paid` and its legacy name `purchase.completed`. Handle `order.paid` and deduplicate on `data.idempotencyKey`.

`order.created`, `order.updated`, `order.canceled`, `order.replaced`, `query.created`, `query.replied`, `feedback.received` and the subscription events `subscription.trial_started`, `subscription.trial_ended` and `subscription.upcoming` are not in the default list either: subscribe the webhook to them by name, and `event.type` narrows `event.data` to the right payload. `order.created`, `order.updated` and `order.canceled` carry the order as `orders.get` returns it, plus `previousStatus`; `order.replaced` adds `reason` and the new keys in `replacements[].key`. Every one of them, like `query.created`, `query.replied` and `feedback.received`, carries a `data.idempotencyKey` that stays the same on every retry of the same event, so deduplicate on it. `subscription.trial_started` follows `subscription.created` when a subscription starts with a trial, free or paid, `subscription.trial_ended` comes when the trial is over, and `subscription.upcoming` comes before a renewal is charged.

### Renewal grace period

A store can give buyers a few days after a failed renewal. During that time the subscription is `PAST_DUE`, `graceUntil` holds the moment it ends, and the buyer keeps access until then. `currentPeriodEnd` stays at the last paid day. `subscription.past_due` comes once with `graceUntil`; a payment inside the grace sends `subscription.renewed` and clears it, and when the grace runs out `subscription.canceled` follows with `cancelReason: 'payment_failure'`. With no grace set, `graceUntil` is `null` and a failed renewal ends the subscription at once.

```ts
if (event.type === 'subscription.past_due' && event.data.graceUntil) {
  await keepAccessUntil(event.data.subscriptionId, new Date(event.data.graceUntil))
}
```

`product.created`, `product.updated` and `product.stock` are not in the default list: subscribe the webhook to them by name. `product.stock` carries `stock`, `previousStock` and `change` whenever the number of available keys changes.

## Errors

A refusal from the API throws `SkalpError` with `status`, `code` (for example `STORE_REQUIRED`) and the parsed `body`. A network failure or a timeout throws `SkalpConnectionError`, naming the call and keeping the original in `cause`, so the two are easy to tell apart:

```ts
try {
  await skalp.orders.get(id)
} catch (error) {
  if (error instanceof SkalpError) return reportRefusal(error.code, error.status)
  if (error instanceof SkalpConnectionError) return retryLater()
  throw error
}
```

A `429` is retried up to `maxRetries` times (default 2) when the limit resets within 10 seconds. `constructEvent` throws `SkalpSignatureError` with `reason: 'stale' | 'invalid'`: `'stale'` means the delivery is outside the 5 minute replay window, `'invalid'` means the bytes or the secret do not match.

The constructor throws if it finds an API key in a browser, so the mistake shows up the first time you run the code rather than after a secret key has shipped to users. Pass `dangerouslyAllowBrowser: true` to override it.
