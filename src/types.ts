export type Currency = 'EUR' | 'USD' | 'PLN' | (string & {})
export type FulfillmentType = 'FILE' | 'SERIAL' | 'GAME' | 'SERVICE' | 'DYNAMIC' | 'LICENSE'
export type ProductStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'PROCESSING'
  | 'PROCESSING_FAILED'
  | 'ACTIVE'
  | 'REJECTED'
  | 'ARCHIVED'
export type ProductType = 'ONE_TIME' | 'RECURRING' | 'COINS'
export type Game = 'fivem' | 'minecraft' | 'rust'
export type BillingInterval = 'WEEK' | 'MONTH' | 'QUARTER' | 'HALF_YEAR' | 'YEAR'
export type OrderStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | 'DISPUTED' | 'CANCELED'
export type PaymentProvider = 'CARD' | 'CRYPTO' | 'PAYPAL' | 'GIFT_CARD'
export type DeliveryStatus = 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED'
export type SubscriptionStatus =
  | 'ACTIVE'
  | 'CANCELED'
  | 'PAST_DUE'
  | 'UNPAID'
  | 'INCOMPLETE'
  | 'INCOMPLETE_EXPIRED'
  | 'TRIALING'
  | 'PAUSED'
export type Metadata = Record<string, string>

export type PlayerIdKey =
  | 'fivem'
  | 'license2'
  | 'steam'
  | 'discord'
  | 'xbl'
  | 'live'
  | 'fivemId'
  | 'mc_uuid'
  | 'mc_name'
  | 'steamid64'

export interface PlayerInput {
  name?: string
  ids?: Partial<Record<PlayerIdKey, string>>
}

export interface Player {
  name: string | null
  ids: Partial<Record<PlayerIdKey, string>>
}

export interface AdsInput {
  consent: { ads?: boolean; analytics?: boolean }
  cookies?: Record<string, string>
  fbclid?: string
  ttclid?: string
  pageUrl?: string
}

export interface CreateCheckoutParams {
  productId: string
  /** Units to sell, within the product's minQuantity and maxQuantity. Defaults to minQuantity. */
  quantity?: number
  customerEmail?: string
  metadata?: Metadata
  couponCode?: string
  returnUrl?: string
  /** Answers you already have, by field key; the buyer adds the rest on the pay page. */
  customFields?: Record<string, string>
  player?: PlayerInput
  ads?: AdsInput
  externalCustomerId?: string
  /** Charges the buyer in this currency whatever their country: the product's price in it, or the day's rate, plus 1% into any currency other than EUR and USD. */
  currency?: 'EUR' | 'USD' | 'PLN' | 'BRL' | 'GBP' | 'CAD' | 'AUD' | 'CHF' | 'DKK' | 'SEK' | 'NOK'
  /** Two-letter billing country the hosted page opens with, such as DE. The buyer can still change it. */
  country?: string
}

export interface CheckoutSession {
  id: string
  url: string
  expiresAt: string
  status: 'pending'
}

export interface CheckoutSessionStatus {
  id: string
  status: 'pending' | 'completed' | 'failed' | 'canceled'
  orderNumber: string
  amount: number
  currency: Currency
  completedAt: string | null
  metadata: Metadata
}

export interface Order {
  id: string
  orderNumber: string
  status: OrderStatus
  amount: number
  netAmount: number | null
  vatAmount: number | null
  vatRate: number | null
  currency: Currency
  discountAmount: number
  giftCardAmount: number
  serviceFee: number | null
  sellerPaymentFee: number | null
  couponCode: string | null
  levelDiscount?: { level: number; percent: number; amount: number } | null
  productId: string
  productName: string
  productSlug: string
  /** Units of productId. */
  quantity: number
  fulfillmentType: FulfillmentType | null
  bundleId: string | null
  buyerEmail: string
  buyerCountry: string | null
  paymentProvider: PaymentProvider | null
  isGift: boolean
  granted: boolean
  deliveryStatus: DeliveryStatus | null
  serialsCount?: number
  serialsReplaced?: number
  /** Delivered and replaced keys by id, never their values. Filled in by orders.get, orders.cancel and orders.redeliver. */
  serials?: Array<OrderSerial>
  createdAt: string
  updatedAt: string
  completedAt: string | null
  metadata: Metadata
  externalRef: string | null
  basketIdent: string | null
  /** One entry per product: a bundle or a cart order has several. */
  items?: Array<OrderItem>
  replacements?: Array<OrderReplacement>
}

export interface OrderSerial {
  id: string
  productId: string
  status: 'DELIVERED' | 'REPLACED'
  deliveredAt: string | null
  /** The serial that took this one's place, once replaced. */
  replacedById: string | null
}

export interface OrderReplacement {
  id: string
  productId: string
  oldSerialId: string | null
  newSerialId: string | null
  reason: string | null
  source: string
  createdAt: string
}

export interface ListOrdersParams {
  status?: OrderStatus
  productId?: string
  email?: string
  identifier?: string | Array<string>
  createdAfter?: string | Date
  createdBefore?: string | Date
  updatedSince?: string | Date
  limit?: number
  offset?: number
}

export interface OrderList {
  data: Array<Order>
  total: number
  limit: number
  offset: number
}

export interface ReplaceOrderKeysParams {
  serialIds?: Array<string>
  values?: Array<string>
  reason?: string
}

export interface OrderKeyReplacement {
  productId: string
  productName: string
  oldSerialId: string
  newSerialId: string
  value: string
}

export interface OrderKeysReplaced {
  orderId: string
  replacements: Array<OrderKeyReplacement>
}

export interface OrderItem {
  productId: string
  name: string
  /** Per unit, after every discount. */
  price: number | null
  quantity: number
  /** The buyer's answers to the product's custom fields. */
  customFields: Record<string, string>
}

/** Another product of the store, discountPercent off when bought with this one. */
export interface ProductSale {
  title: string | null
  discountPercent: number
  price: number
  endsAt: string
  /** Units on sale in total, null without a limit. */
  quantity: number | null
  remaining: number | null
}

export interface ProductUpsell {
  productId: string
  discountPercent: number
}

export interface ProductUpsellInput {
  productId: string
  /** 0 to 90; defaults to 0. */
  discountPercent?: number
}

/** An order of at least quantity units costs percent less. */
export interface VolumeDiscount {
  quantity: number
  percent: number
}

export type CustomFieldType = 'text' | 'textarea' | 'number' | 'email' | 'checkbox' | 'select' | 'hidden'

/** A question the buyer answers at checkout. */
export interface CustomField {
  key: string
  label: string
  type: CustomFieldType
  required: boolean
  placeholder: string | null
  options: Array<string>
}

export interface CustomFieldInput {
  /** Lowercase letters, digits and underscores, starting with a letter. */
  key: string
  label: string
  type: CustomFieldType
  required?: boolean
  placeholder?: string | null
  /** For select: up to 20 choices. */
  options?: Array<string>
}

export type DeliveryType = 'COMMAND' | 'SQL'

/**
 * PUBLIC is listed and buyable, UNLISTED is buyable from its link only,
 * ON_HOLD is listed but not buyable, PRIVATE sells only through the API.
 */
export type ProductVisibility = 'PUBLIC' | 'UNLISTED' | 'ON_HOLD' | 'PRIVATE'

export interface ProductPrice {
  currency: Currency
  price: number
}

export interface Product {
  id: string
  storeId: string
  name: string
  slug: string
  description: string
  shortDescription: string | null
  price: number
  comparePrice: number | null
  currency: Currency
  pricesIncludeVat: boolean
  /** Round prices the seller set in other currencies. A buyer whose local currency is listed pays it exactly. */
  prices: Array<ProductPrice>
  status: ProductStatus
  rejectionReason: string | null
  productType: ProductType
  billingInterval: BillingInterval | null
  trialPeriodDays: number
  trialPrice: number | null
  fulfillmentType: FulfillmentType | null
  game: Game | null
  category: string
  categoryId: string | null
  storeCategoryId: string | null
  tags: Array<string>
  images: Array<string>
  videoUrl: string | null
  licenseDeviceLimit: number
  licenseDurationDays: number | null
  dynamicUrl: string | null
  /** Server stores: COMMAND or SQL. */
  deliveryType: DeliveryType | null
  /** Server stores: what the game server runs after payment. */
  deliveryPayload: string | null
  revokePayload: string | null
  coinConfig: CoinConfig | null
  pendingChanges: { submittedAt: string; changes: Partial<Record<ReviewedProductField, unknown>> } | null
  pendingChangesRejection: string | null
  visibility: ProductVisibility
  /** Higher comes first on the store page. */
  sortPriority: number
  /** Shown to the buyer after paying. */
  deliveryNote: string | null
  /** The buyer accepts them before paying. */
  termsOfService: string | null
  warrantyDays: number | null
  warrantyText: string | null
  blockVpn: boolean
  maxRiskScore: number | null
  customFields: Array<CustomField>
  minQuantity: number
  /** null allows up to 1000. */
  maxQuantity: number | null
  minLevel: number | null
  minLevelUntil: string | null
  earlyAccessHours: number | null
  volumeDiscounts: Array<VolumeDiscount>
  /** Products offered on this product's checkout page. */
  upsells: Array<ProductUpsell>
  poolsEnabled: boolean | null
  upgradeFrom: Array<string>
  includes: Array<string>
  stock: number | null
  sale: ProductSale | null
  salesCount: number
  rating: number | null
  reviewCount: number
  url: string
  createdAt: string
  updatedAt: string
}

export interface CoinBonusTier {
  thresholdCoins: number
  bonusPercent: number
}

export interface CoinConfig {
  unitPriceCents: number
  minQty: number
  maxQty: number
  step: number
  currency: string
  bonusTiers: Array<CoinBonusTier>
}

export type CoinConfigInput = Omit<CoinConfig, 'currency'>

export type ReviewedProductField =
  | 'name'
  | 'shortDescription'
  | 'description'
  | 'images'
  | 'videoUrl'
  | 'features'
  | 'requirements'
  | 'customFields'
  | 'deliveryNote'
  | 'termsOfService'
  | 'warrantyText'
  | 'deliveryType'
  | 'deliveryPayload'
  | 'revokePayload'

export interface ListProductsParams {
  status?: ProductStatus | 'all'
  limit?: number
  offset?: number
}

interface ProductFields {
  slug?: string
  description?: string
  shortDescription?: string
  category?: string
  categoryId?: string
  game?: Game | null
  storeCategoryId?: string | null
  tags?: Array<string>
  images?: Array<string>
  videoUrl?: string
  fulfillmentType?: FulfillmentType
  billingInterval?: BillingInterval
  trialPeriodDays?: number
  trialPrice?: number | null
  dynamicUrl?: string | null
  licenseDeviceLimit?: number
  licenseDurationDays?: number | null
  /** Required for a server store, refused for the others. */
  deliveryType?: DeliveryType
  /** Required for a server store; needs a placeholder such as {steamhex}. */
  deliveryPayload?: string
  revokePayload?: string
  coinConfig?: CoinConfigInput
  visibility?: ProductVisibility
  sortPriority?: number
  /** null or an empty string clears it. */
  deliveryNote?: string | null
  /** null or an empty string clears it. */
  termsOfService?: string | null
  warrantyDays?: number | null
  warrantyText?: string | null
  blockVpn?: boolean
  maxRiskScore?: number | null
  /** Up to 10 questions; the list replaces the old one, [] or null removes them all. */
  customFields?: Array<CustomFieldInput> | null
  /** SERIAL, LICENSE, SERVICE and GAME one-time products only. */
  minQuantity?: number
  maxQuantity?: number | null
  minLevel?: number | null
  minLevelUntil?: string | Date | null
  earlyAccessHours?: number | null
  /** Up to 10 tiers; the list replaces the old one, [] or null removes them all. */
  volumeDiscounts?: Array<VolumeDiscount> | null
  /** Up to 3 one-time products of the store; the list replaces the old one, [] or null removes them all. */
  upsells?: Array<ProductUpsellInput> | null
  /** Up to 3 currencies other than the store currency, not for coin packs; the list replaces the old one, [] or null removes them all. */
  prices?: Array<ProductPrice> | null
  poolsEnabled?: boolean
  upgradeFrom?: Array<string>
  includes?: Array<string>
}

export interface CreateProductParams extends ProductFields {
  name: string
  price: number
  comparePrice?: number
  productType?: 'ONE_TIME' | 'RECURRING' | 'COINS'
  submit?: boolean
}

export interface UpdateProductParams extends ProductFields {
  name?: string
  price?: number
  comparePrice?: number | null
  status?: 'DRAFT' | 'ARCHIVED'
}

export interface ProductStock {
  productId: string
  available: number
  delivered: number
  revoked: number
  total: number
}

export type SerialStatus = 'AVAILABLE' | 'DELIVERED' | 'REVOKED'
export type SerialSource = 'POOL' | 'DYNAMIC' | 'MANUAL'

export interface Serial {
  id: string
  value: string
  status: SerialStatus | 'REPLACED'
  source: SerialSource
  orderId: string | null
  createdAt: string
  deliveredAt: string | null
}

export interface ListSerialsParams {
  status?: SerialStatus
  limit?: number
  offset?: number
}

export interface SerialList {
  data: Array<Serial>
  total: number
  limit: number
  offset: number
}

export interface AddSerialsParams {
  serials?: Array<string>
  text?: string
  delimiter?: 'newline' | 'comma' | 'semicolon' | (string & {})
}

export interface AddSerialsResult {
  added: number
  skipped: number
  stock: number
}

export interface Deleted {
  id: string
  deleted: true
}

export interface Me {
  store: { id: string; name: string; slug: string; currency: Currency; url: string | null }
  key: { name: string; scopes: Array<string> }
}

export type WebhookEventName = SkalpEventType | '*'

export interface WebhookEndpoint {
  id: string
  url: string
  events: Array<WebhookEventName>
  format: 'skalp' | (string & {})
  isActive: boolean
  createdAt: string
}

export interface CreateWebhookParams {
  url: string
  events: Array<WebhookEventName>
  productIds?: Array<string>
}

export interface CreatedWebhookEndpoint {
  id: string
  url: string
  events: Array<WebhookEventName>
  secret: string
}

export interface StoreCategory {
  id: string
  name: string
  sortOrder: number
  createdAt: string
}

export interface StoreCategoryWithCount extends StoreCategory {
  activeProducts: number
}

export interface GameCatalogServer {
  id: string
  name: string
  framework: string | null
  catalogAt: string | null
}

export interface GameCatalog {
  servers: Array<GameCatalogServer>
  items: Array<{ name: string; label: string | null; servers: Array<string> }>
  vehicles: Array<{ model: string; label: string | null; category: string | null; servers: Array<string> }>
  accounts: Array<{ name: string; servers: Array<string> }>
  groups: Array<{ name: string; label: string | null; servers: Array<string> }>
}

export interface CreateStoreCategoryParams {
  name: string
}

export interface UpdateStoreCategoryParams {
  name?: string
  sortOrder?: number
}

export interface ProductGroupItem {
  id: string
  name: string
  slug: string
  status: ProductStatus
  price: number
}

export interface ProductGroup {
  id: string
  storeId: string
  title: string
  description: string | null
  image: string | null
  sortPriority: number
  unlisted: boolean
  productIds: Array<string>
  products: Array<ProductGroupItem>
  createdAt: string
  updatedAt: string
}

export interface CreateProductGroupParams {
  title: string
  productIds: Array<string>
  description?: string | null
  image?: string | null
  sortPriority?: number
  unlisted?: boolean
}

export interface UpdateProductGroupParams {
  title?: string
  productIds?: Array<string>
  description?: string | null
  image?: string | null
  sortPriority?: number
  unlisted?: boolean
}

export type CouponDiscountType = 'PERCENT' | 'FIXED'
export type CouponDuration = 'ONCE' | 'REPEATING' | 'FOREVER'

export interface Coupon {
  id: string
  code: string
  description: string | null
  discountType: CouponDiscountType
  discountPercent: number | null
  discountAmount: number | null
  productIds: Array<string>
  disabledWithVolumeDiscounts: boolean
  subscriptionDuration: CouponDuration
  subscriptionMonths: number | null
  validFrom: string
  validTo: string | null
  maxUses: number | null
  usedCount: number
  minPurchaseAmount: number | null
  oneTimePerUser: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateCouponParams {
  code: string
  discountType?: CouponDiscountType
  discountPercent?: number
  discountAmount?: number
  productIds?: Array<string>
  disabledWithVolumeDiscounts?: boolean
  description?: string
  validFrom?: string | Date
  validTo?: string | Date
  maxUses?: number
  minPurchaseAmount?: number
  oneTimePerUser?: boolean
  subscriptionDuration?: CouponDuration
  subscriptionMonths?: number
}

export interface UpdateCouponParams {
  discountType?: CouponDiscountType
  discountPercent?: number
  discountAmount?: number
  productIds?: Array<string>
  disabledWithVolumeDiscounts?: boolean
  description?: string | null
  validFrom?: string | Date
  validTo?: string | Date | null
  maxUses?: number | null
  minPurchaseAmount?: number | null
  oneTimePerUser?: boolean
  isActive?: boolean
  subscriptionDuration?: CouponDuration
  subscriptionMonths?: number | null
}

/** A percent-off sale on one product, optionally for the first maxQuantity units. */
export interface FlashSale {
  id: string
  productId: string
  title: string | null
  discountPercent: number
  startAt: string
  endAt: string
  maxQuantity: number | null
  soldCount: number
  remaining: number | null
  /** True while the sale runs: started, not ended and not sold out. */
  isActive: boolean
  subscriptionDuration: CouponDuration
  subscriptionMonths: number | null
}

export interface ListFlashSalesParams {
  /** Product ID or slug. */
  productId?: string
}

export interface CreateFlashSaleParams {
  /** Product ID or slug. */
  productId: string
  title?: string
  /** 1 to 90. */
  discountPercent: number
  /** Now if left out. */
  startAt?: string | Date
  endAt: string | Date
  maxQuantity?: number
  subscriptionDuration?: CouponDuration
  subscriptionMonths?: number
}

export interface UpdateFlashSaleParams {
  title?: string | null
  discountPercent?: number
  endAt?: string | Date
  /** Not below soldCount; null removes the limit. */
  maxQuantity?: number | null
}

export interface Customer {
  id: string
  email: string
  name: string | null
  note: string | null
  country: string | null
  ordersCount: number
  totalSpent: number
  currency: Currency
  spent: Array<{ currency: Currency; amount: number }>
  firstOrderAt: string | null
  lastOrderAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CustomerDetails extends Customer {
  recentOrders: Array<Order>
  recentSubscriptionPayments: Array<SubscriptionPayment>
}

export interface SubscriptionPayment {
  id: string
  orderNumber: string | null
  status: 'COMPLETED' | 'REFUNDED'
  amount: number
  currency: Currency
  productName: string
  subscriptionId: string
  createdAt: string
}

export interface ListCustomersParams {
  search?: string
  limit?: number
  offset?: number
}

export interface CustomerList {
  data: Array<Customer>
  total: number
  limit: number
  offset: number
}

export interface CreateCustomerParams {
  email: string
  name?: string
  note?: string
}

export interface UpdateCustomerParams {
  name?: string | null
  note?: string | null
}

export type LevelGiftType = 'PERCENT' | 'FIXED'

export interface LevelGift {
  type: LevelGiftType
  value: number
}

export interface LevelTier {
  level: number
  xp: number
  name: string | null
  discountPercent: number
  gift: LevelGift | null
  discordRoleId: string | null
  discordRoleName: string | null
  gemMultiplier: number
  gameReward: LevelGameReward | null
  badgeUrl: string | null
}

export interface LevelGameReward {
  label: string
}

export interface LevelBoost {
  multiplier: number
  endsAt: string
}

export interface StoreLevels {
  enabled: boolean
  xpPerUnit: number
  tiers: Array<LevelTier>
  boost: LevelBoost | null
}

export interface LevelProductRule {
  minLevel: number
  minLevelUntil?: string | Date | null
  earlyAccessHours?: number | null
}

export interface LevelProduct {
  id: string
  name: string
  slug: string
  status: ProductStatus
  image: string | null
  minLevel: number | null
  minLevelUntil: string | null
  earlyAccessHours: number | null
}

export interface LevelProducts {
  products: Array<LevelProduct>
}

export interface CustomerLevel {
  email: string
  xp: number
  level: number
  next: LevelTier | null
  xpToNext: number
  progress: number
  discountPercent: number
  gemMultiplier: number
  badgeUrl: string | null
}

export interface FeedbackReply {
  id: string
  content: string
  createdAt: string
}

export type FeedbackAppealStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED'

export interface FeedbackAppeal {
  id: string
  status: FeedbackAppealStatus
  reason: string
  adminNote: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface Feedback {
  id: string
  productId: string
  productName: string
  rating: number
  title: string | null
  content: string | null
  customerName: string | null
  verified: boolean
  helpfulCount: number
  replies: Array<FeedbackReply>
  appeal: FeedbackAppeal | null
  createdAt: string
  updatedAt: string
}

export interface ListFeedbackParams {
  productId?: string
  rating?: number
  limit?: number
  offset?: number
}

export interface FeedbackList {
  data: Array<Feedback>
  total: number
  limit: number
  offset: number
}

export interface ReplyParams {
  message: string
}

export interface AppealFeedbackParams {
  reason: string
}

export type QueryStatus = 'PENDING' | 'SHOP_REPLY' | 'CUSTOMER_REPLY' | 'CLOSED'

export interface QueryMessage {
  id: string
  content: string
  from: 'customer' | 'shop'
  ai: boolean
  createdAt: string
}

export interface SupportQuery {
  id: string
  title: string | null
  status: QueryStatus
  customerEmail: string
  customerName: string | null
  productId: string | null
  productName: string | null
  orderId: string | null
  orderNumber: string | null
  messageCount: number
  lastMessage: QueryMessage | null
  closedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SupportQueryDetails extends SupportQuery {
  messages: Array<QueryMessage>
}

export interface ListQueriesParams {
  status?: QueryStatus
  limit?: number
  offset?: number
}

export interface SupportQueryList {
  data: Array<SupportQuery>
  total: number
  limit: number
  offset: number
}

export type AccessList = 'BLACKLIST' | 'WHITELIST'
export type AccessRuleType = 'EMAIL' | 'IP' | 'COUNTRY' | 'ISP' | 'ASN' | 'HOST'

export interface AccessRule {
  id: string
  list: AccessList
  type: AccessRuleType
  value: string
  note: string | null
  createdAt: string
}

export interface ListAccessRulesParams {
  type?: AccessRuleType
}

export interface AddAccessRuleParams {
  type: AccessRuleType
  value: string
  note?: string
}

export interface CreateSubscriptionCheckoutParams {
  productId?: string
  productSlug?: string
  customerEmail?: string
  externalCustomerId?: string
  externalRef?: string
  metadata?: Metadata
  currency?: 'EUR' | 'USD' | 'PLN' | 'BRL' | 'GBP' | 'CAD' | 'AUD' | 'CHF' | 'DKK' | 'SEK' | 'NOK'
  country?: string
  returnUrl?: string
  ads?: AdsInput
}

export interface SubscriptionCheckout {
  id: string
  url: string
  expiresAt: string
  status: 'pending'
}

export interface SubscriptionCheckoutStatus {
  id: string
  status: 'pending' | 'completed' | 'expired'
  subscriptionId: string | null
  externalRef: string | null
  expiresAt: string
  metadata: Metadata
}

export interface Subscription {
  id: string
  status: SubscriptionStatus
  active: boolean
  externalCustomerId: string | null
  externalRef: string | null
  productId: string
  productSlug: string
  productName: string
  billingInterval: BillingInterval
  amount: number
  currency: Currency
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  canceledAt: string | null
  trialEnd: string | null
  graceUntil: string | null
  buyerEmail: string
  metadata: Metadata
  createdAt: string
  updatedAt: string
}

export interface ChangeSubscriptionPlanParams {
  productId?: string
  productSlug?: string
}

export type UpdateSubscriptionParams =
  | { externalCustomerId: string | null; externalRef?: never }
  | { externalRef: string | null; externalCustomerId?: never }

export interface ListSubscriptionsParams {
  externalCustomerId?: string
  externalRef?: string
  status?: SubscriptionStatus
  updatedSince?: string | Date
  limit?: number
  offset?: number
}

export interface SubscriptionList {
  data: Array<Subscription>
  total: number
  limit: number
  offset: number
}

export interface InvoiceLine {
  description: string | null
  amount: number
  currency: Currency
  periodStart: string
  periodEnd: string
  usageChargeId?: string
}

export interface Invoice {
  id: string
  number: string | null
  issuedAt: string
  dueAt: string | null
  total: number
  currency: Currency
  status: string | null
  hostedUrl: string | null
  pdfUrl: string | null
  lines: Array<InvoiceLine>
}

export interface CreateUsageChargeParams {
  amount: number
  currency: Currency
  description: string
  idempotencyKey: string
  periodStart: string | Date
  periodEnd: string | Date
}

export interface UsageCharge {
  id: string
  invoiceId: string | null
  hostedUrl: string | null
  amount: number
  currency: Currency
  status: 'paid' | 'open' | 'pending'
}

export interface CreateCoinCheckoutParams {
  steamHex: string
  coins: number
  idempotencyKey?: string
  returnUrl?: string
}

export interface CoinCheckout {
  checkoutUrl: string
  reference: string
  coins: number
  baseCoins: number
  bonusCoins: number
  amount: number
  amountIsNet: boolean
  currency: Currency
  expiresAt: string
}

export interface CoinCheckoutStatus {
  status: 'pending' | 'paid' | 'failed' | 'refunded'
  coins: number
  deliveryStatus: DeliveryStatus | null
  paidAt: string | null
}

export interface VerifyLicenseParams {
  licenseKey: string
  serverIp: string
  serverKey: string
  serverPort?: number
}

export type LicenseError =
  | 'INVALID_FORMAT'
  | 'INVALID_LICENSE'
  | 'LICENSE_INACTIVE'
  | 'LICENSE_EXPIRED'
  | 'PRODUCT_INACTIVE'
  | 'SERVER_NOT_ACTIVATED'
  | 'SERVER_KEY_REQUIRED'
  | 'SERVER_KEY_MISMATCH'
  | 'RATE_LIMITED'
  | 'REPLAY_DETECTED'
  | (string & {})

export interface ValidateLicenseParams {
  key: string
  productId?: string
  hardwareId?: string
}

export interface ResetLicenseDevicesParams {
  key: string
  hardwareId?: string
}

export type LicenseCheckCode =
  | 'VALID'
  | 'NOT_FOUND'
  | 'PRODUCT_MISMATCH'
  | 'LICENSING_DISABLED'
  | 'REVOKED'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'SUBSCRIPTION_INACTIVE'
  | 'DEVICE_LIMIT_REACHED'

export interface LicenseKeyInfo {
  key: string
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'EXPIRED'
  productId: string
  productName: string
  orderId: string | null
  subscriptionId: string | null
  createdAt: string
  expiresAt: string | null
  devices: { used: number; limit: number | null }
}

export interface LicenseValidation {
  valid: boolean
  code: LicenseCheckCode
  message: string
  license?: LicenseKeyInfo
}

export interface LicenseVerification {
  valid: boolean
  error?: LicenseError
  message?: string
  activatedServers?: Array<string>
  license?: {
    key: string
    product: string
    version: string | null
    expiresAt: string | null
  }
  token?: string
  expiresAt?: string
  publicKey?: string
}

export interface HeartbeatParams {
  licenseKey: string
  serverIp: string
}

interface Envelope<TType extends string, TData> {
  type: TType
  timestamp: string
  livemode: boolean
  data: TData
}

export interface WebhookLicense {
  licenseId: string
  licenseKey: string
  productId: string
  productSlug: string
  productName: string
}

export interface OrderPaidData {
  orderId: string
  orderNumber: string
  productId: string
  productName: string
  productSlug: string
  buyerId: string
  buyerEmail: string
  licenseId: string
  licenseKey: string
  licenses?: Array<WebhookLicense>
  serials?: Array<string>
  amount: number
  currency: Currency
  quantity: number
  granted?: boolean
  coins?: number
  baseCoins?: number
  bonusCoins?: number
  idempotencyKey: string
  steamhex: string | null
  identifier: string | null
  metadata: Metadata
  externalRef: string | null
  basketIdent: string | null
  /** The buyer's answers to the product's custom fields. */
  customFields: Record<string, string>
  deliveryType?: string
  deliveryCommand?: string
  player?: Player
}

export interface OrderRefundedData {
  orderId: string
  orderNumber: string
  refundId: string | null
  amount: number
  reason: string | null
  identifier: string | null
  steamHex: string | null
  coins?: number
  giftRecipient: boolean
  granted?: boolean
  fullRefund: boolean
  licenses: Array<WebhookLicense>
  revocations: Array<Revocation>
  upgradedTo?: string
  player?: Player
}

export interface Revocation {
  productId: string
  productSlug: string
  productName: string
  deliveryKey: string
  delivered: boolean
  deliveryType: DeliveryType
  revokeCommand: string
}

export interface OrderDisputedData {
  orderId: string
  orderNumber: string
  disputeId: string
  reason: string
  steamHex: string | null
  identifier: string | null
  coins: number
  banned: boolean
  licenses: Array<WebhookLicense>
}

export interface AccountRestoreData {
  identifier: string
  steamHex: string
  reason: string
}

export interface SubscriptionEventData {
  subscriptionId: string
  externalRef: string | null
  status: SubscriptionStatus
  active: boolean
  storeId: string
  productId: string
  productSlug: string
  productName: string
  buyerId: string
  billingInterval: BillingInterval
  amount: number
  currency: Currency
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  canceledAt: string | null
  trialEnd: string | null
  graceUntil: string | null
  metadata: Metadata
  identifier: string | null
  steamhex: string | null
  idempotencyKey: string
  licenseId: string | null
  licenseKey: string | null
  licenseStatus: string | null
  licenseExpiresAt: string | null
  deliveryType?: string
  deliveryCommand?: string
  player?: Player
}

export interface ProductEventData {
  productId: string
  productName: string
  productSlug: string
  status: ProductStatus
  price: number
  fulfillmentType: FulfillmentType | null
  productType: ProductType
  game: Game | null
}

export interface ProductStockData {
  productId: string
  productName: string
  productSlug: string
  stock: number
  previousStock: number
  change: number
}

export interface WebhookTestData {
  message: string
  webhookId: string
  sample: Partial<OrderPaidData>
}

export type OrderEventData = Omit<Order, 'serialsCount' | 'serialsReplaced' | 'serials' | 'replacements'> & {
  previousStatus: OrderStatus | null
  /** Dedupe key: `order.created:<orderId>`, `order.updated:<orderId>:<transition>` or `order.canceled:<orderId>`. */
  idempotencyKey: string
}

export interface OrderReplacedData extends Omit<Order, 'serialsCount' | 'serialsReplaced' | 'serials' | 'replacements'> {
  /** Dedupe key: `order.replaced:<orderId>:<first new serial id>`. */
  idempotencyKey: string
  reason: string | null
  replacements: Array<OrderKeyReplacement>
}

export interface QueryEventData {
  /** Dedupe key: `query.created:<queryId>` or `query.replied:<messageId>`. */
  idempotencyKey: string
  queryId: string
  title: string
  status: QueryStatus
  customerEmail: string
  productId: string | null
  orderId: string | null
  message: { id: string; content: string; createdAt: string }
}

export interface FeedbackReceivedData {
  /** Dedupe key: `feedback.received:<feedbackId>`. */
  idempotencyKey: string
  feedbackId: string
  productId: string
  productName: string
  rating: number
  title: string | null
  content: string | null
  customerName: string | null
  createdAt: string
}

export interface SubscriptionCheckoutExpiredData {
  idempotencyKey: string
  checkoutId: string
  externalRef: string | null
  status: 'EXPIRED'
  active: false
  reason: 'payment_not_completed'
  storeId: string
  productId: string
  productSlug: string
  productName: string
  buyerId: string
  buyerEmail: string | null
  amount: number
  currency: string
  metadata: Record<string, unknown>
}

export interface CustomerLevelEventData {
  storeId: string
  email: string | null
  userId: string
  level: number
  previousLevel: number
  xp: number
  tier: LevelTier
}

export interface CustomerRef {
  customerId?: string
  externalCustomerId?: string
  customerEmail?: string
}

export interface UsageEvent extends CustomerRef {
  meter: string
  quantity?: number
  idempotencyKey?: string
  timestamp?: string | Date
  metadata?: Record<string, string>
  requireCredits?: boolean
}

export interface UsageResult {
  id: string
  duplicate: boolean
  balance: number
  access: boolean
}

export interface UsageError {
  error: { code: string; message: string }
}

export interface CreditOverage {
  price: number
  units: number
  currency: Currency
}

export interface CreditBalance {
  meter: string
  name: string
  unit: string
  balance: number
  granted: number
  used: number
  expiresNext: { amount: number; at: string } | null
  access: boolean
  overage: CreditOverage | null
}

export interface CreditBalances {
  customerId: string | null
  data: Array<CreditBalance>
}

export type CreditTransactionType =
  | 'grant'
  | 'usage'
  | 'adjustment'
  | 'expiration'
  | 'revocation'
  | 'overage'
  | 'overage_reversal'

export interface CreditTransaction {
  id: string
  type: CreditTransactionType
  meter: string
  amount: number
  balanceAfter: number
  note: string | null
  metadata: Record<string, unknown>
  idempotencyKey: string | null
  grantId: string | null
  orderId: string | null
  subscriptionId: string | null
  occurredAt: string
  createdAt: string
}

export interface CreditTransactionList {
  data: Array<CreditTransaction>
  total: number
  limit: number
  offset: number
}

export interface ListCreditTransactionsParams extends CustomerRef {
  meter?: string
  limit?: number
  offset?: number
}

export interface GrantCreditsParams extends CustomerRef {
  meter: string
  amount: number
  idempotencyKey: string
  expiresAt?: string | Date
  note?: string
  metadata?: Record<string, string>
}

export interface CreditGrantResult {
  id: string
  grantId: string | null
  duplicate: boolean
  amount: number
  balance: number
  access: boolean
}

export interface UsageSummaryParams extends Partial<CustomerRef> {
  meter: string
  from?: string | Date
  to?: string | Date
  interval?: 'hour' | 'day' | 'month'
}

export interface UsageSummary {
  meter: string
  interval: 'hour' | 'day' | 'month'
  from: string
  to: string
  total: number
  events: number
  data: Array<{ start: string; quantity: number; events: number }>
}

export interface Meter {
  id: string
  key: string
  name: string
  unit: string
  archived: boolean
  createdAt: string
}

export interface CreateMeterParams {
  name: string
  unit?: string
  key?: string
}

export interface CreditEventCustomer {
  customerId: string
  externalCustomerId: string | null
  customerEmail: string | null
  meter: string
  meterId: string
  balance: number
}

export interface CreditsGrantedData extends CreditEventCustomer {
  grantId: string
  amount: number
  source: 'order' | 'subscription' | 'manual' | 'api'
  expiresAt: string | null
  orderId: string | null
  subscriptionId: string | null
}

export interface HeadlessMoney {
  amount: string
  currency: Currency
}

export interface HeadlessBasketItem {
  productId: string
  name: string
  image?: string | null
  quantity: number
  quantityLimits: { min: number; max: number }
  unitPrice: HeadlessMoney
  subtotal: HeadlessMoney
  total: HeadlessMoney
}

export interface HeadlessBasket {
  ident: string
  items: Array<HeadlessBasketItem>
  coupon: { code: string; applied: boolean; error?: string } | null
  subtotal: HeadlessMoney
  discount: HeadlessMoney
  total: HeadlessMoney
  expiresAt: string
}

export interface HeadlessCheckoutParams {
  externalRef?: string
  metadata?: Record<string, string>
  returnUrl?: string
  skipCart?: boolean
}

export interface HeadlessCheckout {
  url: string
}

export type SkalpEvent =
  | Envelope<'order.created' | 'order.updated' | 'order.canceled', OrderEventData>
  | Envelope<'order.replaced', OrderReplacedData>
  | Envelope<'order.paid' | 'purchase.completed', OrderPaidData>
  | Envelope<'order.refunded', OrderRefundedData>
  | Envelope<'order.disputed' | 'account.suspend', OrderDisputedData>
  | Envelope<'account.restore', AccountRestoreData>
  | Envelope<'subscription.created' | 'subscription.updated' | 'subscription.trial_started' | 'subscription.trial_ended', SubscriptionEventData>
  | Envelope<'subscription.upcoming', SubscriptionEventData & { amountDue: number; nextPaymentAttempt: string | null }>
  | Envelope<'subscription.renewed', SubscriptionEventData & { invoiceId: string; amountPaid: number; periodExtendedTo: string }>
  | Envelope<'subscription.checkout_expired', SubscriptionCheckoutExpiredData>
  | Envelope<'subscription.past_due', SubscriptionEventData & { invoiceId?: string; attemptCount?: number; nextPaymentAttempt?: string | null }>
  | Envelope<'subscription.canceled', SubscriptionEventData & { endedAt: string | null; cancelReason: 'requested' | 'payment_failure' | 'dispute' | 'payment_provider' | 'expired'; revokeCommand?: string }>
  | Envelope<'subscription.refunded', SubscriptionEventData & { invoiceId: string; amountRefunded: number; fullyRefunded: boolean }>
  | Envelope<'subscription.disputed', SubscriptionEventData & { invoiceId: string; disputeId: string; disputeStatus: 'open' | 'won' | 'lost'; disputeReason: string | null }>
  | Envelope<'product.created' | 'product.updated', ProductEventData>
  | Envelope<'product.stock', ProductStockData>
  | Envelope<'query.created' | 'query.replied', QueryEventData>
  | Envelope<'feedback.received', FeedbackReceivedData>
  | Envelope<'customer.level_up' | 'customer.level_down', CustomerLevelEventData>
  | Envelope<'credits.granted', CreditsGrantedData>
  | Envelope<'credits.depleted', CreditEventCustomer>
  | Envelope<'webhook.test', WebhookTestData>

export type SkalpEventType = SkalpEvent['type']
