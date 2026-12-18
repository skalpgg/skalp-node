import type {
  AccessRule,
  AddAccessRuleParams,
  AddSerialsParams,
  AddSerialsResult,
  AppealFeedbackParams,
  ChangeSubscriptionPlanParams,
  CheckoutSession,
  CheckoutSessionStatus,
  CoinCheckout,
  CoinCheckoutStatus,
  Coupon,
  FlashSale,
  ListFlashSalesParams,
  CreateCheckoutParams,
  CreateCoinCheckoutParams,
  CreateCouponParams,
  CreateFlashSaleParams,
  CreateCustomerParams,
  CreateMeterParams,
  CreditBalances,
  CreditGrantResult,
  CreditTransactionList,
  CustomerRef,
  GrantCreditsParams,
  ListCreditTransactionsParams,
  Meter,
  UsageError,
  UsageEvent,
  UsageResult,
  UsageSummary,
  UsageSummaryParams,
  CreateProductGroupParams,
  CreateProductParams,
  CreateStoreCategoryParams,
  CreateSubscriptionCheckoutParams,
  CreateUsageChargeParams,
  CreateWebhookParams,
  CreatedWebhookEndpoint,
  Customer,
  CustomerDetails,
  CustomerLevel,
  LevelProductRule,
  LevelProducts,
  CustomerList,
  Deleted,
  Feedback,
  FeedbackList,
  HeartbeatParams,
  Invoice,
  LicenseKeyInfo,
  LicenseValidation,
  LicenseVerification,
  ListAccessRulesParams,
  ListCustomersParams,
  ListFeedbackParams,
  ListOrdersParams,
  ListProductsParams,
  ListQueriesParams,
  ListSerialsParams,
  ListSubscriptionsParams,
  Me,
  Order,
  OrderKeysReplaced,
  OrderList,
  Product,
  ProductGroup,
  ProductStock,
  ReplaceOrderKeysParams,
  ReplyParams,
  SerialList,
  SkalpEvent,
  StoreLevels,
  StoreCategory,
  StoreCategoryWithCount,
  Game,
  GameCatalog,
  Subscription,
  SubscriptionCheckout,
  SubscriptionCheckoutStatus,
  SubscriptionList,
  SupportQueryDetails,
  SupportQueryList,
  ResetLicenseDevicesParams,
  UpdateCouponParams,
  UpdateFlashSaleParams,
  UpdateCustomerParams,
  UpdateSubscriptionParams,
  UpdateProductGroupParams,
  UpdateProductParams,
  UpdateStoreCategoryParams,
  UsageCharge,
  ValidateLicenseParams,
  VerifyLicenseParams,
  WebhookEndpoint,
  HeadlessBasket,
  HeadlessCheckout,
  HeadlessCheckoutParams,
} from './types.js'

export type * from './types.js'

export const VERSION = '2.7.0'

const SIGNATURE_HEADER = 'skalp-signature'
const SIGNATURE_TOLERANCE_SECONDS = 300
const PRODUCT_PAGE = 100
const USER_AGENT = `skalp-node/${VERSION}`
const DEFAULT_TIMEOUT_MS = 30_000
const MAX_RETRY_WAIT_SECONDS = 10

export interface SkalpOptions {
  apiKey?: string
  storeToken?: string
  webhookSecret?: string
  baseUrl?: string
  timeout?: number
  maxRetries?: number
  fetch?: typeof fetch
  dangerouslyAllowBrowser?: boolean
}

export type WebhookPayload = string | Uint8Array | ArrayBuffer
export type SignatureSource =
  | string
  | null
  | undefined
  | { get(name: string): string | null }
  | Record<string, string | Array<string> | undefined>

export class SkalpError extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly body: unknown

  constructor(message: string, status: number, code?: string, body?: unknown) {
    super(message)
    this.name = 'SkalpError'
    this.status = status
    this.code = code
    this.body = body
  }
}

export class SkalpConnectionError extends Error {
  constructor(method: string, path: string, cause: unknown) {
    super(`Skalp: ${method} ${path}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause })
    this.name = 'SkalpConnectionError'
  }
}

export type SignatureFailure = 'stale' | 'invalid'

export class SkalpSignatureError extends Error {
  readonly reason: SignatureFailure

  constructor(reason: SignatureFailure = 'invalid') {
    super(
      reason === 'stale'
        ? 'Skalp: webhook signature is outside the replay window'
        : 'Skalp: invalid webhook signature',
    )
    this.name = 'SkalpSignatureError'
    this.reason = reason
  }
}

interface RequestOptions {
  body?: object
  query?: object
  auth?: boolean
  store?: boolean
}

const env = (name: string) => (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name]
const INVALID_SEGMENT = '\0'
const segment = (id: string) => {
  const encoded = encodeURIComponent(id)
  return encoded === '' || encoded === '.' || encoded === '..' ? INVALID_SEGMENT : encoded
}
const isoDate = (value: string | Date) => (value instanceof Date ? value.toISOString() : value)
const optionalDate = <T extends string | Date | null | undefined>(value: T) =>
  value instanceof Date ? value.toISOString() : (value as Exclude<T, Date>)

const PRODUCT_FIELDS = [
  'name',
  'slug',
  'description',
  'shortDescription',
  'price',
  'comparePrice',
  'category',
  'categoryId',
  'game',
  'storeCategoryId',
  'tags',
  'images',
  'videoUrl',
  'fulfillmentType',
  'billingInterval',
  'trialPeriodDays',
  'trialPrice',
  'dynamicUrl',
  'licenseDeviceLimit',
  'licenseDurationDays',
  'deliveryType',
  'deliveryPayload',
  'revokePayload',
  'coinConfig',
  'visibility',
  'sortPriority',
  'deliveryNote',
  'termsOfService',
  'warrantyDays',
  'warrantyText',
  'blockVpn',
  'maxRiskScore',
  'customFields',
  'minQuantity',
  'maxQuantity',
  'minLevel',
  'minLevelUntil',
  'earlyAccessHours',
  'volumeDiscounts',
  'upsells',
  'prices',
  'poolsEnabled',
  'upgradeFrom',
  'includes',
] as const

const COUPON_FIELDS = [
  'discountType',
  'discountPercent',
  'discountAmount',
  'productIds',
  'disabledWithVolumeDiscounts',
  'description',
  'maxUses',
  'minPurchaseAmount',
  'oneTimePerUser',
  'subscriptionDuration',
  'subscriptionMonths',
] as const

const FLASH_SALE_FIELDS = ['title', 'discountPercent', 'maxQuantity'] as const

const GROUP_FIELDS = ['title', 'productIds', 'description', 'image', 'sortPriority', 'unlisted'] as const

function pick<T extends object>(source: T, keys: ReadonlyArray<string>): Partial<T> {
  const picked: Record<string, unknown> = {}
  for (const key of keys) {
    const value = (source as Record<string, unknown>)[key]
    if (value !== undefined) picked[key] = value
  }
  return picked as Partial<T>
}

export class Skalp {
  readonly #apiKey: string | undefined
  readonly #storeToken: string | undefined
  readonly #webhookSecret: string | undefined
  readonly #baseUrl: string
  readonly #timeout: number
  readonly #maxRetries: number
  readonly #fetch: typeof fetch

  constructor(options: string | SkalpOptions = {}) {
    const o = typeof options === 'string' ? { apiKey: options } : options
    this.#apiKey = o.apiKey ?? env('SKALP_API_KEY')
    this.#storeToken = o.storeToken ?? env('SKALP_STORE_TOKEN')
    this.#webhookSecret = o.webhookSecret ?? env('SKALP_WEBHOOK_SECRET')
    this.#baseUrl = (o.baseUrl ?? env('SKALP_API_URL') ?? 'https://api.skalp.gg').replace(/\/+$/, '')
    this.#timeout = o.timeout && o.timeout > 0 ? o.timeout : DEFAULT_TIMEOUT_MS
    this.#maxRetries = o.maxRetries ?? 2
    this.#fetch = o.fetch ?? ((...args) => fetch(...args))

    if (this.#apiKey && 'window' in globalThis && 'document' in globalThis && !o.dangerouslyAllowBrowser) {
      throw new Error(
        'Skalp: your API key is a secret and must never reach the browser. Call the SDK from server code, or pass dangerouslyAllowBrowser: true if you really know what you are doing.',
      )
    }
  }

  readonly me = () => this.#request<Me>('GET', '/v1/me')

  readonly checkout = {
    create: ({ productId, quantity, customerEmail, metadata, couponCode, returnUrl, customFields, player, ads, externalCustomerId, currency }: CreateCheckoutParams) =>
      this.#request<CheckoutSession>('POST', '/v1/checkout/sessions', {
        body: { items: [{ productId, quantity }], customerEmail, metadata, couponCode, returnUrl, customFields, player, ads, externalCustomerId, currency },
      }),
    get: (id: string) => this.#request<CheckoutSessionStatus>('GET', `/v1/checkout/sessions/${segment(id)}`),
  }

  readonly orders = {
    list: ({ status, productId, email, identifier, createdAfter, createdBefore, updatedSince, limit, offset }: ListOrdersParams = {}) =>
      this.#request<OrderList>('GET', '/v1/orders', {
        query: {
          status,
          productId,
          email,
          identifier,
          createdAfter: optionalDate(createdAfter),
          createdBefore: optionalDate(createdBefore),
          updatedSince: optionalDate(updatedSince),
          limit,
          offset,
        },
      }),
    get: (id: string) => this.#request<Order>('GET', `/v1/orders/${segment(id)}`),
    cancel: (id: string) => this.#request<Order>('POST', `/v1/orders/${segment(id)}/cancel`),
    redeliver: (id: string) => this.#request<Order>('POST', `/v1/orders/${segment(id)}/redeliver`),
    replace: (id: string, { serialIds, values, reason }: ReplaceOrderKeysParams = {}) =>
      this.#request<OrderKeysReplaced>('POST', `/v1/orders/${segment(id)}/replacement`, {
        body: { serialIds, values, reason },
      }),
  }

  readonly products = {
    list: async ({ status, limit, offset }: ListProductsParams = {}): Promise<Array<Product>> => {
      if (limit !== undefined || offset !== undefined) {
        return (await this.#send<Array<Product>>('GET', '/v1/products', { query: { status, limit, offset } })).data
      }
      const products: Array<Product> = []
      for (;;) {
        const page = await this.#send<Array<Product>>('GET', '/v1/products', {
          query: { status, limit: PRODUCT_PAGE, offset: products.length },
        })
        products.push(...page.data)
        const total = Number(page.headers.get('x-total-count'))
        if (page.data.length < PRODUCT_PAGE || products.length >= total) return products
      }
    },
    get: (idOrSlug: string) => this.#request<Product>('GET', `/v1/products/${segment(idOrSlug)}`),
    create: (params: CreateProductParams) =>
      this.#request<Product>('POST', '/v1/products', {
        body: pick(params, [...PRODUCT_FIELDS, 'productType', 'submit']),
      }),
    update: (idOrSlug: string, params: UpdateProductParams) =>
      this.#request<Product>('PATCH', `/v1/products/${segment(idOrSlug)}`, {
        body: pick(params, [...PRODUCT_FIELDS, 'status']),
      }),
    archive: (idOrSlug: string) => this.#request<Product>('DELETE', `/v1/products/${segment(idOrSlug)}`),
    submit: (idOrSlug: string) => this.#request<Product>('POST', `/v1/products/${segment(idOrSlug)}/submit`),
    stock: (idOrSlug: string) => this.#request<ProductStock>('GET', `/v1/products/${segment(idOrSlug)}/stock`),
    listSerials: (idOrSlug: string, { status, limit, offset }: ListSerialsParams = {}) =>
      this.#request<SerialList>('GET', `/v1/products/${segment(idOrSlug)}/serials`, {
        query: { status, limit, offset },
      }),
    addSerials: (idOrSlug: string, { serials, text, delimiter }: AddSerialsParams) =>
      this.#request<AddSerialsResult>('POST', `/v1/products/${segment(idOrSlug)}/serials`, {
        body: { serials, text, delimiter },
      }),
    deleteSerial: (idOrSlug: string, serialId: string) =>
      this.#request<Deleted>('DELETE', `/v1/products/${segment(idOrSlug)}/serials/${segment(serialId)}`),
  }

  readonly categories = {
    list: () => this.#request<Array<StoreCategoryWithCount>>('GET', '/v1/categories'),
    create: ({ name }: CreateStoreCategoryParams) =>
      this.#request<StoreCategory>('POST', '/v1/categories', { body: { name } }),
    update: (id: string, { name, sortOrder }: UpdateStoreCategoryParams) =>
      this.#request<StoreCategory>('PATCH', `/v1/categories/${segment(id)}`, { body: { name, sortOrder } }),
    delete: (id: string) => this.#request<Deleted>('DELETE', `/v1/categories/${segment(id)}`),
  }

  readonly gameCatalog = {
    get: (game: Game) => this.#request<GameCatalog>('GET', '/v1/game-catalog', { query: { game } }),
  }

  readonly groups = {
    list: () => this.#request<Array<ProductGroup>>('GET', '/v1/groups'),
    get: (id: string) => this.#request<ProductGroup>('GET', `/v1/groups/${segment(id)}`),
    create: (params: CreateProductGroupParams) =>
      this.#request<ProductGroup>('POST', '/v1/groups', { body: pick(params, GROUP_FIELDS) }),
    update: (id: string, params: UpdateProductGroupParams) =>
      this.#request<ProductGroup>('PATCH', `/v1/groups/${segment(id)}`, { body: pick(params, GROUP_FIELDS) }),
    delete: (id: string) => this.#request<Deleted>('DELETE', `/v1/groups/${segment(id)}`),
  }

  readonly coupons = {
    list: () => this.#request<Array<Coupon>>('GET', '/v1/coupons'),
    get: (id: string) => this.#request<Coupon>('GET', `/v1/coupons/${segment(id)}`),
    create: (params: CreateCouponParams) =>
      this.#request<Coupon>('POST', '/v1/coupons', {
        body: {
          ...pick(params, [...COUPON_FIELDS, 'code']),
          validFrom: optionalDate(params.validFrom),
          validTo: optionalDate(params.validTo),
        },
      }),
    update: (id: string, params: UpdateCouponParams) =>
      this.#request<Coupon>('PATCH', `/v1/coupons/${segment(id)}`, {
        body: {
          ...pick(params, [...COUPON_FIELDS, 'isActive']),
          validFrom: optionalDate(params.validFrom),
          validTo: optionalDate(params.validTo),
        },
      }),
    delete: (id: string) => this.#request<Deleted>('DELETE', `/v1/coupons/${segment(id)}`),
  }

  readonly flashSales = {
    list: ({ productId }: ListFlashSalesParams = {}) =>
      this.#request<Array<FlashSale>>('GET', '/v1/flash-sales', { query: { productId } }),
    get: (id: string) => this.#request<FlashSale>('GET', `/v1/flash-sales/${segment(id)}`),
    create: (params: CreateFlashSaleParams) =>
      this.#request<FlashSale>('POST', '/v1/flash-sales', {
        body: {
          ...pick(params, [...FLASH_SALE_FIELDS, 'productId', 'subscriptionDuration', 'subscriptionMonths']),
          startAt: optionalDate(params.startAt),
          endAt: isoDate(params.endAt),
        },
      }),
    update: (id: string, params: UpdateFlashSaleParams) =>
      this.#request<FlashSale>('PATCH', `/v1/flash-sales/${segment(id)}`, {
        body: { ...pick(params, FLASH_SALE_FIELDS), endAt: optionalDate(params.endAt) },
      }),
    end: (id: string) => this.#request<FlashSale>('POST', `/v1/flash-sales/${segment(id)}/end`),
  }

  readonly customers = {
    list: ({ search, limit, offset }: ListCustomersParams = {}) =>
      this.#request<CustomerList>('GET', '/v1/customers', { query: { search, limit, offset } }),
    get: (id: string) => this.#request<CustomerDetails>('GET', `/v1/customers/${segment(id)}`),
    create: ({ email, name, note }: CreateCustomerParams) =>
      this.#request<Customer>('POST', '/v1/customers', { body: { email, name, note } }),
    update: (id: string, { name, note }: UpdateCustomerParams) =>
      this.#request<Customer>('PATCH', `/v1/customers/${segment(id)}`, { body: { name, note } }),
    delete: (id: string) => this.#request<Deleted>('DELETE', `/v1/customers/${segment(id)}`),
  }

  readonly usage = {
    ingest: (async (events: UsageEvent | Array<UsageEvent>) => {
      if (!Array.isArray(events)) {
        return this.#request<UsageResult>('POST', '/v1/usage/events', { body: usageEvent(events) })
      }
      const { data } = await this.#request<{ data: Array<UsageResult | UsageError> }>('POST', '/v1/usage/events', {
        body: { events: events.map(usageEvent) },
      })
      return data
    }) as {
      (event: UsageEvent): Promise<UsageResult>
      (events: Array<UsageEvent>): Promise<Array<UsageResult | UsageError>>
    },
    summary: ({ meter, from, to, interval, ...customer }: UsageSummaryParams) =>
      this.#request<UsageSummary>('GET', '/v1/usage', {
        query: { meter, from: optionalDate(from), to: optionalDate(to), interval, ...customerQuery(customer) },
      }),
  }

  readonly credits = {
    get: (customer: CustomerRef) =>
      this.#request<CreditBalances>('GET', '/v1/credits', { query: customerQuery(customer) }),
    transactions: ({ meter, limit, offset, ...customer }: ListCreditTransactionsParams) =>
      this.#request<CreditTransactionList>('GET', '/v1/credits/transactions', {
        query: { meter, limit, offset, ...customerQuery(customer) },
      }),
    grant: ({ meter, amount, idempotencyKey, expiresAt, note, metadata, ...customer }: GrantCreditsParams) =>
      this.#request<CreditGrantResult>('POST', '/v1/credits/grants', {
        body: { meter, amount, idempotencyKey, expiresAt: optionalDate(expiresAt), note, metadata, ...customerQuery(customer) },
      }),
  }

  readonly meters = {
    list: async () => (await this.#request<{ data: Array<Meter> }>('GET', '/v1/meters')).data,
    create: ({ name, unit, key }: CreateMeterParams) =>
      this.#request<Meter>('POST', '/v1/meters', { body: { name, unit, key } }),
  }

  readonly levels = {
    get: () => this.#request<StoreLevels>('GET', '/v1/levels'),
    customer: (email: string) => this.#request<CustomerLevel>('GET', `/v1/levels/customers/${segment(email)}`),
    giveXp: (email: string, amount: number, reason?: string) =>
      this.#request<CustomerLevel>('POST', `/v1/levels/customers/${segment(email)}/xp`, { body: { amount, reason } }),
    setProductRule: (productIds: Array<string>, rule: LevelProductRule | null) =>
      this.#request<LevelProducts>('PATCH', '/v1/levels/products', { body: { productIds, rule } }),
  }

  readonly feedback = {
    list: ({ productId, rating, limit, offset }: ListFeedbackParams = {}) =>
      this.#request<FeedbackList>('GET', '/v1/feedback', { query: { productId, rating, limit, offset } }),
    get: (id: string) => this.#request<Feedback>('GET', `/v1/feedback/${segment(id)}`),
    reply: (id: string, { message }: ReplyParams) =>
      this.#request<Feedback>('POST', `/v1/feedback/${segment(id)}/reply`, { body: { message } }),
    appeal: (id: string, { reason }: AppealFeedbackParams) =>
      this.#request<Feedback>('POST', `/v1/feedback/${segment(id)}/appeal`, { body: { reason } }),
  }

  readonly queries = {
    list: ({ status, limit, offset }: ListQueriesParams = {}) =>
      this.#request<SupportQueryList>('GET', '/v1/queries', { query: { status, limit, offset } }),
    get: (id: string) => this.#request<SupportQueryDetails>('GET', `/v1/queries/${segment(id)}`),
    reply: (id: string, { message }: ReplyParams) =>
      this.#request<SupportQueryDetails>('POST', `/v1/queries/${segment(id)}/reply`, { body: { message } }),
    close: (id: string) => this.#request<SupportQueryDetails>('POST', `/v1/queries/${segment(id)}/close`),
    reopen: (id: string) => this.#request<SupportQueryDetails>('POST', `/v1/queries/${segment(id)}/reopen`),
  }

  readonly blacklist = this.#accessRules('blacklist')
  readonly whitelist = this.#accessRules('whitelist')

  #accessRules(list: 'blacklist' | 'whitelist') {
    return {
      list: ({ type }: ListAccessRulesParams = {}) =>
        this.#request<Array<AccessRule>>('GET', `/v1/${list}`, { query: { type } }),
      add: ({ type, value, note }: AddAccessRuleParams) =>
        this.#request<AccessRule>('POST', `/v1/${list}`, { body: { type, value, note } }),
      remove: (id: string) => this.#request<Deleted>('DELETE', `/v1/${list}/${segment(id)}`),
    }
  }

  readonly coins = {
    createCheckout: ({ steamHex, coins, idempotencyKey, returnUrl }: CreateCoinCheckoutParams) =>
      this.#request<CoinCheckout>('POST', '/coins/checkout', {
        body: { steamHex, coins, idempotencyKey, returnUrl },
      }),
    getCheckoutStatus: (reference: string) =>
      this.#request<CoinCheckoutStatus>('GET', `/coins/checkout/${segment(reference)}/status`),
  }

  readonly subscriptions = {
    createCheckout: ({
      productId,
      productSlug,
      customerEmail,
      externalCustomerId,
      externalRef,
      metadata,
      currency,
      returnUrl,
      ads,
    }: CreateSubscriptionCheckoutParams) =>
      this.#request<SubscriptionCheckout>('POST', '/v1/subscriptions/checkout', {
        body: { productId, productSlug, customerEmail, externalCustomerId, externalRef, metadata, currency, returnUrl, ads },
      }),
    getCheckout: (id: string) =>
      this.#request<SubscriptionCheckoutStatus>('GET', `/v1/subscriptions/checkout/${segment(id)}`),
    list: ({ externalCustomerId, externalRef, status, updatedSince, limit, offset }: ListSubscriptionsParams = {}) =>
      this.#request<SubscriptionList>('GET', '/v1/subscriptions', {
        query: {
          externalCustomerId,
          externalRef,
          status,
          updatedSince: updatedSince instanceof Date ? updatedSince.toISOString() : updatedSince,
          limit,
          offset,
        },
      }),
    get: (id: string) => this.#request<Subscription>('GET', `/v1/subscriptions/${segment(id)}`),
    changePlan: (id: string, { productId, productSlug }: ChangeSubscriptionPlanParams) =>
      this.#request<Subscription>('POST', `/v1/subscriptions/${segment(id)}/plan`, {
        body: { productId, productSlug },
      }),
    update: (id: string, { externalCustomerId, externalRef }: UpdateSubscriptionParams) =>
      this.#request<Subscription>('PATCH', `/v1/subscriptions/${segment(id)}`, { body: { externalCustomerId, externalRef } }),
    cancel: (id: string) => this.#request<Subscription>('DELETE', `/v1/subscriptions/${segment(id)}`),
    createUsageCharge: (
      id: string,
      { amount, currency, description, idempotencyKey, periodStart, periodEnd }: CreateUsageChargeParams,
    ) =>
      this.#request<UsageCharge>('POST', `/v1/subscriptions/${segment(id)}/usage-charges`, {
        body: {
          amount,
          currency,
          description,
          idempotencyKey,
          periodStart: isoDate(periodStart),
          periodEnd: isoDate(periodEnd),
        },
      }),
    listInvoices: (id: string) =>
      this.#request<{ data: Array<Invoice> }>('GET', `/v1/subscriptions/${segment(id)}/invoices`).then((r) => r.data),
  }

  readonly licenses = {
    verify: ({ licenseKey, serverIp, serverKey, serverPort }: VerifyLicenseParams) =>
      this.#request<LicenseVerification>('POST', '/licenses/verify', {
        body: { licenseKey, serverIp, serverKey, serverPort },
        auth: false,
      }),
    heartbeat: ({ licenseKey, serverIp }: HeartbeatParams) =>
      this.#request<{ valid: boolean }>('POST', '/licenses/heartbeat', {
        body: { licenseKey, serverIp },
        auth: false,
      }),
    // Keys sold with the "License key" delivery. Needs the licenses:validate
    // scope; a key with only that scope may ship inside your app.
    validate: ({ key, productId, hardwareId }: ValidateLicenseParams) =>
      this.#request<LicenseValidation>('POST', '/v1/licenses/validate', {
        body: { key, productId, hardwareId },
      }),
    // Frees the machines a key is bound to. Needs licenses:write; call it
    // from your server only.
    resetDevices: ({ key, hardwareId }: ResetLicenseDevicesParams) =>
      this.#request<{ license: LicenseKeyInfo }>('POST', '/v1/licenses/devices/reset', {
        body: { key, hardwareId },
      }),
  }

  readonly headless = {
    baskets: {
      create: () => this.#request<HeadlessBasket>('POST', '/headless/v1/baskets', { store: true }),
      get: (ident: string) => this.#request<HeadlessBasket>('GET', `/headless/v1/baskets/${segment(ident)}`, { store: true }),
      addItem: (ident: string, { productId, quantity }: { productId: string; quantity?: number }) =>
        this.#request<HeadlessBasket>('POST', `/headless/v1/baskets/${segment(ident)}/items`, {
          store: true,
          body: { productId, quantity },
        }),
      updateItem: (ident: string, productId: string, { quantity }: { quantity: number }) =>
        this.#request<HeadlessBasket>('PATCH', `/headless/v1/baskets/${segment(ident)}/items/${segment(productId)}`, {
          store: true,
          body: { quantity },
        }),
      removeItem: (ident: string, productId: string) =>
        this.#request<HeadlessBasket>('DELETE', `/headless/v1/baskets/${segment(ident)}/items/${segment(productId)}`, {
          store: true,
        }),
      setCoupon: (ident: string, code: string) =>
        this.#request<HeadlessBasket>('PUT', `/headless/v1/baskets/${segment(ident)}/coupon`, { store: true, body: { code } }),
      removeCoupon: (ident: string) =>
        this.#request<HeadlessBasket>('DELETE', `/headless/v1/baskets/${segment(ident)}/coupon`, { store: true }),
      checkout: (ident: string, params?: HeadlessCheckoutParams) =>
        this.#request<HeadlessCheckout>('POST', `/headless/v1/baskets/${segment(ident)}/checkout`, {
          store: true,
          body: params && pick(params, ['externalRef', 'metadata', 'returnUrl', 'skipCart']),
        }),
    },
  }

  readonly webhooks = {
    list: () => this.#request<Array<WebhookEndpoint>>('GET', '/v1/webhooks'),
    create: ({ url, events, productIds }: CreateWebhookParams) =>
      this.#request<CreatedWebhookEndpoint>('POST', '/v1/webhooks', { body: { url, events, productIds } }),
    delete: (id: string) => this.#request<{ id: string; deleted: true }>('DELETE', `/v1/webhooks/${segment(id)}`),
    verify: async (payload: WebhookPayload, signature: SignatureSource, secret?: string): Promise<boolean> =>
      (await this.#checkSignature(payload, signature, secret)) === undefined,
    constructEvent: async (payload: WebhookPayload, signature: SignatureSource, secret?: string): Promise<SkalpEvent> => {
      const failure = await this.#checkSignature(payload, signature, secret)
      if (failure) throw new SkalpSignatureError(failure)
      const text = typeof payload === 'string' ? payload : new TextDecoder().decode(payload)
      return JSON.parse(text) as SkalpEvent
    },
  }

  async #checkSignature(
    payload: WebhookPayload,
    signature: SignatureSource,
    secret?: string,
  ): Promise<SignatureFailure | undefined> {
    const key = secret ?? this.#webhookSecret
    if (!key) {
      throw new Error('Skalp: missing webhook secret. Pass it as the third argument or set SKALP_WEBHOOK_SECRET.')
    }
    const encoder = new TextEncoder()
    const body = toBytes(payload, encoder)
    const parsed = parseSignature(readSignature(signature))
    if (!parsed) return 'invalid'
    if (Math.abs(Date.now() / 1000 - parsed.timestamp) > SIGNATURE_TOLERANCE_SECONDS) return 'stale'

    const prefix = encoder.encode(`${parsed.timestamp}.`)
    const signed = new Uint8Array(prefix.length + body.length)
    signed.set(prefix)
    signed.set(body, prefix.length)
    const hmac = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    return (await crypto.subtle.verify('HMAC', hmac, parsed.signature, signed)) ? undefined : 'invalid'
  }

  async #request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    return (await this.#send<T>(method, path, options)).data
  }

  async #send<T>(
    method: string,
    path: string,
    { body, query, auth = true, store = false }: RequestOptions = {},
  ): Promise<{ data: T; headers: Headers }> {
    if (store && !this.#storeToken) {
      throw new Error('Skalp: missing store token. Pass storeToken to new Skalp() or set SKALP_STORE_TOKEN.')
    }
    if (auth && !store && !this.#apiKey) {
      throw new Error('Skalp: missing API key. Pass it to new Skalp(apiKey) or set SKALP_API_KEY.')
    }
    if (path.includes(INVALID_SEGMENT)) throw new Error('Skalp: an ID cannot be empty, "." or "..".')

    const url = new URL(this.#baseUrl + path)
    for (const [name, value] of Object.entries(query ?? {})) {
      if (Array.isArray(value)) for (const item of value) url.searchParams.append(name, String(item))
      else if (value !== undefined && value !== null) url.searchParams.set(name, String(value))
    }
    const headers: Record<string, string> = { accept: 'application/json', 'user-agent': USER_AGENT }
    if (store) headers['x-store-token'] = this.#storeToken!
    else if (auth) headers['x-api-key'] = this.#apiKey!
    if (body !== undefined) headers['content-type'] = 'application/json'

    for (let attempt = 0; ; attempt++) {
      let res: Response
      try {
        res = await this.#fetch(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.#timeout),
        })
      } catch (cause) {
        throw new SkalpConnectionError(method, path, cause)
      }

      if (res.status === 429 && attempt < this.#maxRetries) {
        const wait = retryAfterSeconds(res, attempt)
        if (wait <= MAX_RETRY_WAIT_SECONDS) {
          await res.body?.cancel()
          await new Promise((resolve) => setTimeout(resolve, wait * 1000))
          continue
        }
      }

      const text = await res.text()
      let data: unknown = undefined
      try {
        data = text ? JSON.parse(text) : undefined
      } catch {
        data = text
      }

      if (!res.ok) throw toError(res.status, data)
      return { data: data as T, headers: res.headers }
    }
  }
}

function customerQuery({ customerId, externalCustomerId, customerEmail }: CustomerRef) {
  return { customerId, externalCustomerId, customerEmail }
}

function usageEvent({ meter, quantity, idempotencyKey, timestamp, metadata, requireCredits, ...customer }: UsageEvent) {
  return {
    meter,
    quantity,
    idempotencyKey,
    timestamp: optionalDate(timestamp),
    metadata,
    requireCredits,
    ...customerQuery(customer),
  }
}

function readSignature(source: SignatureSource): string | undefined {
  if (source == null || typeof source === 'string') return source ?? undefined
  if (typeof source.get === 'function') return source.get(SIGNATURE_HEADER) ?? undefined
  const record = source as Record<string, string | Array<string> | undefined>
  const value = record[SIGNATURE_HEADER] ?? record['Skalp-Signature']
  return Array.isArray(value) ? value[0] : value
}

function parseSignature(header: string | undefined) {
  let timestamp = NaN
  let hex = ''
  for (const part of header?.split(',') ?? []) {
    const [name, value = ''] = part.trim().split('=')
    if (name === 't' && /^\d+$/.test(value)) timestamp = Number(value)
    if (name === 'v1') hex = value
  }
  if (!Number.isSafeInteger(timestamp) || !/^[0-9a-f]{64}$/i.test(hex)) return undefined
  const signature = new Uint8Array(32)
  for (let i = 0; i < 32; i++) signature[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return { timestamp, signature }
}

function toBytes(payload: WebhookPayload, encoder: TextEncoder): Uint8Array {
  if (typeof payload === 'string') return encoder.encode(payload)
  if (ArrayBuffer.isView(payload)) return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
  if (Object.prototype.toString.call(payload) === '[object ArrayBuffer]') return new Uint8Array(payload)
  throw new TypeError(
    'Skalp: webhook payload must be the raw request body (string, Buffer or ArrayBuffer). A parsed JSON object cannot be verified, because re-serializing it changes the bytes that were signed.',
  )
}

function retryAfterSeconds(res: Response, attempt: number): number {
  const retryAfter = Number(res.headers.get('retry-after'))
  if (retryAfter > 0) return retryAfter
  const reset = Number(res.headers.get('x-ratelimit-reset'))
  if (reset > 0) return Math.max(reset - Date.now() / 1000, 0.5)
  return 2 ** Math.min(attempt, 5)
}

function toError(status: number, body: unknown): SkalpError {
  const b = (body && typeof body === 'object' ? body : {}) as { message?: unknown; code?: unknown }
  let message = typeof b.message === 'string' ? b.message : typeof body === 'string' && body ? body.slice(0, 200) : ''
  if (message.startsWith('{')) {
    try {
      const inner = JSON.parse(message) as { message?: unknown }
      if (Array.isArray(inner.message)) message = inner.message.join('; ')
    } catch {}
  }
  const code = typeof b.code === 'string' ? b.code : undefined
  return new SkalpError(message || `Skalp API responded with ${status}`, status, code, body)
}

export default Skalp
