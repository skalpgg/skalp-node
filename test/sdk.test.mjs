import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import vm from 'node:vm'
import { Skalp, SkalpConnectionError, SkalpError, SkalpSignatureError, VERSION } from '../dist/esm/index.js'

function fakeFetch(responses) {
  const calls = []
  const fn = async (url, init) => {
    calls.push({ url: String(url), ...init, body: init.body && JSON.parse(init.body) })
    const r = responses.shift()
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status ?? 200, headers: r.headers })
  }
  fn.calls = calls
  return fn
}

function sign(secret, body, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=` + createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')
}

test('checkout.create posts one item with the key and returns the session', async () => {
  const fetch = fakeFetch([{ body: { id: 'o1', url: 'https://skalp.gg/pay/o1', expiresAt: 'x', status: 'pending' } }])
  const skalp = new Skalp({ apiKey: 'sk_live_1', fetch })
  const session = await skalp.checkout.create({ productId: 'p1', metadata: { ref: 'A' } })

  assert.equal(session.url, 'https://skalp.gg/pay/o1')
  const [call] = fetch.calls
  assert.equal(call.url, 'https://api.skalp.gg/v1/checkout/sessions')
  assert.equal(call.method, 'POST')
  assert.equal(call.headers['x-api-key'], 'sk_live_1')
  assert.deepEqual(call.body, { items: [{ productId: 'p1' }], metadata: { ref: 'A' } })
})

test('ids are path-encoded and list params become a query string', async () => {
  const fetch = fakeFetch([{ body: {} }, { body: { data: [], total: 0, limit: 5, offset: 0 } }])
  const skalp = new Skalp({ apiKey: 'k', baseUrl: 'http://localhost:3000/', fetch })
  await skalp.orders.get('../products')
  await skalp.subscriptions.list({ externalRef: 't 1', limit: 5, updatedSince: new Date('2026-01-01T00:00:00Z'), status: undefined })

  assert.equal(fetch.calls[0].url, 'http://localhost:3000/v1/orders/..%2Fproducts')
  assert.equal(fetch.calls[1].url, 'http://localhost:3000/v1/subscriptions?externalRef=t+1&updatedSince=2026-01-01T00%3A00%3A00.000Z&limit=5')
})

test('API errors become SkalpError with status, code and message', async () => {
  const fetch = fakeFetch([
    { status: 403, body: { code: 'STORE_REQUIRED', message: 'not bound' } },
    { status: 400, body: { statusCode: 400, message: '{"message":["a","b"],"error":"Bad Request","statusCode":400}' } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  await assert.rejects(skalp.products.list(), (e) => e instanceof SkalpError && e.status === 403 && e.code === 'STORE_REQUIRED' && e.message === 'not bound')
  await assert.rejects(skalp.checkout.get('x'), (e) => e.status === 400 && e.message === 'a; b' && e.code === undefined)
})

test('429 is retried after Retry-After, and gives up when the wait is too long', async () => {
  const fetch = fakeFetch([{ status: 429, headers: { 'retry-after': '0.01' } }, { body: [] }])
  assert.deepEqual(await new Skalp({ apiKey: 'k', fetch }).products.list(), [])
  assert.equal(fetch.calls.length, 2)

  const slow = fakeFetch([{ status: 429, headers: { 'retry-after': '60' }, body: { message: 'Rate limit exceeded' } }])
  await assert.rejects(new Skalp({ apiKey: 'k', fetch: slow }).products.list(), (e) => e.status === 429)
  assert.equal(slow.calls.length, 1)
})

test('missing key throws before any request; licenses never send the key', async () => {
  const fetch = fakeFetch([{ body: { valid: true } }])
  const noKey = new Skalp({ fetch })
  await assert.rejects(noKey.products.list(), /missing API key/)
  assert.equal(fetch.calls.length, 0)

  const withKey = new Skalp({ apiKey: 'sk_live_secret', fetch })
  await withKey.licenses.verify({ licenseKey: 'SKALP-AAAA-BBBB-CCCC-DDDD', serverIp: '1.2.3.4', serverKey: 'bot-1' })
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/licenses/verify')
  assert.equal(fetch.calls[0].headers['x-api-key'], undefined)
})

test('licenses.validate and resetDevices send the key to the v1 licensing routes', async () => {
  const fetch = fakeFetch([
    { body: { valid: false, code: 'DEVICE_LIMIT_REACHED', message: 'm' } },
    { body: { license: { key: 'SKALP-AAAA-BBBB-CCCC-DDDD', devices: { used: 1, limit: 1 } } } },
  ])
  const skalp = new Skalp({ apiKey: 'sk_live_validate', fetch })

  const check = await skalp.licenses.validate({ key: 'SKALP-AAAA-BBBB-CCCC-DDDD', hardwareId: 'machine-b' })
  assert.equal(check.code, 'DEVICE_LIMIT_REACHED')
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/v1/licenses/validate')
  assert.equal(fetch.calls[0].headers['x-api-key'], 'sk_live_validate')
  assert.deepEqual(fetch.calls[0].body, { key: 'SKALP-AAAA-BBBB-CCCC-DDDD', hardwareId: 'machine-b' })

  const reset = await skalp.licenses.resetDevices({ key: 'SKALP-AAAA-BBBB-CCCC-DDDD', hardwareId: 'machine-b' })
  assert.equal(reset.license.devices.used, 1)
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/v1/licenses/devices/reset')
})

test('webhook signatures cover the timestamp and body for every body and header shape', async () => {
  const secret = 'whsec_test'
  const body = JSON.stringify({ type: 'order.paid', timestamp: 't', data: { orderId: 'o1' } })
  const now = Math.floor(Date.now() / 1000)
  const signature = sign(secret, body, now)
  const skalp = new Skalp({ webhookSecret: secret })

  assert.equal(await skalp.webhooks.verify(body, signature), true)
  assert.equal(await skalp.webhooks.verify(Buffer.from(body), { 'skalp-signature': signature }), true)
  assert.equal(await skalp.webhooks.verify(new TextEncoder().encode(body).buffer, new Headers({ 'Skalp-Signature': signature })), true)
  assert.equal(await skalp.webhooks.verify(body.replace('o1', 'o2'), signature), false)
  assert.equal(await skalp.webhooks.verify(body, signature, 'wrong'), false)
  assert.equal(await skalp.webhooks.verify(body, signature.replace(`t=${now}`, `t=${now + 1}`)), false)
  assert.equal(await skalp.webhooks.verify(body, sign(secret, body, now - 301)), false)
  assert.equal(await skalp.webhooks.verify(body, sign(secret, body, now + 301)), false)
  assert.equal(await skalp.webhooks.verify(body, undefined), false)
  assert.equal(await skalp.webhooks.verify(body, 't=1,v1=zz'), false)
  const legacy = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex')
  assert.equal(await skalp.webhooks.verify(body, { 'x-skalp-signature-256': legacy }), false)

  const event = await skalp.webhooks.constructEvent(body, signature)
  assert.equal(event.type, 'order.paid')
  await assert.rejects(skalp.webhooks.constructEvent(body, sign('other', body)), SkalpSignatureError)
  await assert.rejects(skalp.webhooks.verify(JSON.parse(body), undefined), TypeError)
  await assert.rejects(new Skalp().webhooks.verify(body, signature), /missing webhook secret/)
})

test('CommonJS build exposes the same client', () => {
  const require = createRequire(import.meta.url)
  const cjs = require('../dist/cjs/index.js')
  assert.equal(typeof cjs.Skalp, 'function')
  assert.equal(cjs.default, cjs.Skalp)
})

test('subscriptions.changePlan posts the slug to the subscription and returns it', async () => {
  const fetch = fakeFetch([{ body: { id: 's1', productSlug: 'pro-yearly', status: 'ACTIVE' } }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  const sub = await skalp.subscriptions.changePlan('s 1', { productSlug: 'pro-yearly' })

  assert.equal(sub.productSlug, 'pro-yearly')
  const [call] = fetch.calls
  assert.equal(call.url, 'https://api.skalp.gg/v1/subscriptions/s%201/plan')
  assert.equal(call.method, 'POST')
  assert.deepEqual(call.body, { productSlug: 'pro-yearly' })
})

test('subscriptions.update and list take externalCustomerId', async () => {
  const fetch = fakeFetch([{ body: { id: 's1', externalCustomerId: 'user_42', externalRef: 'user_42' } }, { body: { data: [], total: 0, limit: 50, offset: 0 } }])
  const skalp = new Skalp({ apiKey: 'sk_test', fetch })
  const sub = await skalp.subscriptions.update('s1', { externalCustomerId: 'user_42' })
  await skalp.subscriptions.list({ externalCustomerId: 'user 42' })
  assert.equal(sub.externalCustomerId, 'user_42')
  assert.deepEqual(fetch.calls[0].body, { externalCustomerId: 'user_42' })
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/v1/subscriptions?externalCustomerId=user+42')
})

test('subscriptions.update patches the externalRef and sends null to clear it', async () => {
  const fetch = fakeFetch([{ body: { id: 's1', externalRef: 'ws_1' } }, { body: { id: 's1', externalRef: null } }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  const sub = await skalp.subscriptions.update('s1', { externalRef: 'ws_1' })
  await skalp.subscriptions.update('s1', { externalRef: null })

  assert.equal(sub.externalRef, 'ws_1')
  const [moved, cleared] = fetch.calls
  assert.equal(moved.url, 'https://api.skalp.gg/v1/subscriptions/s1')
  assert.equal(moved.method, 'PATCH')
  assert.deepEqual(moved.body, { externalRef: 'ws_1' })
  assert.deepEqual(cleared.body, { externalRef: null })
})

test('levels reads the ladder and a buyer, and giveXp posts the amount to the encoded email', async () => {
  const level = { email: 'a+b@x.io', xp: 990, level: 2, next: null, xpToNext: 0, progress: 1, discountPercent: 5 }
  const fetch = fakeFetch([{ body: { enabled: true, xpPerUnit: 10, tiers: [], boost: null } }, { body: level }, { status: 201, body: level }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  const ladder = await skalp.levels.get()
  await skalp.levels.customer('a+b@x.io')
  const given = await skalp.levels.giveXp('a+b@x.io', -250, 'Refund by hand')

  assert.equal(ladder.xpPerUnit, 10)
  assert.equal(given.level, 2)
  const [get, customer, give] = fetch.calls
  assert.equal(get.url, 'https://api.skalp.gg/v1/levels')
  assert.equal(customer.url, 'https://api.skalp.gg/v1/levels/customers/a%2Bb%40x.io')
  assert.equal(give.url, 'https://api.skalp.gg/v1/levels/customers/a%2Bb%40x.io/xp')
  assert.equal(give.method, 'POST')
  assert.deepEqual(give.body, { amount: -250, reason: 'Refund by hand' })
})

test('levels.setProductRule patches the products with one rule, null clears it', async () => {
  const fetch = fakeFetch([{ body: { products: [] } }, { body: { products: [] } }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.levels.setProductRule(['p1', 'p2'], { minLevel: 4, earlyAccessHours: 48 })
  await skalp.levels.setProductRule(['p1'], null)

  const [set, cleared] = fetch.calls
  assert.equal(set.url, 'https://api.skalp.gg/v1/levels/products')
  assert.equal(set.method, 'PATCH')
  assert.deepEqual(set.body, { productIds: ['p1', 'p2'], rule: { minLevel: 4, earlyAccessHours: 48 } })
  assert.deepEqual(cleared.body, { productIds: ['p1'], rule: null })
})

test('products.update sends the level rule fields', async () => {
  const fetch = fakeFetch([{ body: {} }])
  await new Skalp({ apiKey: 'k', fetch }).products.update('p1', { minLevel: 3, earlyAccessHours: 24, name: 'X' })
  assert.deepEqual(fetch.calls[0].body, { name: 'X', minLevel: 3, earlyAccessHours: 24 })
})

test('the published version, the User-Agent and package.json agree', async () => {
  const fetch = fakeFetch([{ body: [] }])
  await new Skalp({ apiKey: 'k', fetch }).products.list()

  const { version } = createRequire(import.meta.url)('../package.json')
  assert.equal(VERSION, version)
  assert.equal(fetch.calls[0].headers['user-agent'], `skalp-node/${version}`)
})

test('a stale signature is distinguishable from a forged one', async () => {
  const secret = 'whsec_test'
  const body = '{"type":"webhook.test"}'
  const skalp = new Skalp({ webhookSecret: secret })
  const stale = sign(secret, body, Math.floor(Date.now() / 1000) - 301)

  await assert.rejects(skalp.webhooks.constructEvent(body, stale), (e) => e.reason === 'stale')
  await assert.rejects(skalp.webhooks.constructEvent(body, sign('other', body)), (e) => e.reason === 'invalid')
  assert.equal(await skalp.webhooks.verify(body, stale), false)
})

test('a transport failure is a SkalpConnectionError naming the call, not a raw fetch error', async () => {
  const skalp = new Skalp({
    apiKey: 'k',
    fetch: async () => {
      throw new TypeError('fetch failed')
    },
  })

  await assert.rejects(skalp.products.list(), (e) => {
    assert.ok(e instanceof SkalpConnectionError)
    assert.equal(e.message, 'Skalp: GET /v1/products: fetch failed')
    assert.ok(e.cause instanceof TypeError)
    return true
  })
})

test('checkout.create sends the forced currency', async () => {
  const fetch = fakeFetch([{ body: {} }])
  await new Skalp({ apiKey: 'k', fetch }).checkout.create({ productId: 'p1', currency: 'PLN' })

  assert.deepEqual(fetch.calls[0].body, { items: [{ productId: 'p1' }], currency: 'PLN' })
})

test('unknown params never reach the API, which rejects them', async () => {
  const fetch = fakeFetch([{ body: {} }])
  await new Skalp({ apiKey: 'k', fetch }).checkout.create({ productId: 'p1', quantity: 2, couponCode: undefined, price: 1 })

  assert.deepEqual(fetch.calls[0].body, { items: [{ productId: 'p1', quantity: 2 }] })
})

test('timeout 0 falls back to the default instead of aborting every request', async () => {
  const fetch = fakeFetch([{ body: [] }])
  assert.deepEqual(await new Skalp({ apiKey: 'k', timeout: 0, fetch }).products.list(), [])
  assert.ok(fetch.calls[0].signal.aborted === false)
})

test('products.list sends the status filter and the catalog methods hit the product routes', async () => {
  const product = { id: 'p1', slug: 'aurora-pro-key', status: 'DRAFT', stock: 0 }
  const fetch = fakeFetch([
    { body: [product] },
    { status: 201, body: product },
    { body: { ...product, comparePrice: null } },
    { body: { ...product, status: 'ARCHIVED' } },
    { status: 201, body: { ...product, status: 'PENDING_REVIEW' } },
    { body: { productId: 'p1', available: 3, delivered: 1, revoked: 0, total: 4 } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  await skalp.products.list({ status: 'all' })
  const created = await skalp.products.create({
    name: 'Aurora Pro key',
    price: 19.5,
    fulfillmentType: 'SERIAL',
    volumeDiscounts: [{ quantity: 5, percent: 10 }],
    prices: [{ currency: 'PLN', price: 79 }],
    submit: true,
    bogus: 1,
  })
  await skalp.products.update('aurora pro', { comparePrice: null, storeCategoryId: null, status: 'DRAFT', price: undefined })
  const archived = await skalp.products.archive('p1')
  const submitted = await skalp.products.submit('p1')
  const stock = await skalp.products.stock('p1')

  assert.equal(created.slug, 'aurora-pro-key')
  assert.equal(archived.status, 'ARCHIVED')
  assert.equal(submitted.status, 'PENDING_REVIEW')
  assert.equal(stock.available, 3)
  assert.deepEqual(
    fetch.calls.map((c) => `${c.method} ${c.url}`),
    [
      'GET https://api.skalp.gg/v1/products?status=all&limit=100&offset=0',
      'POST https://api.skalp.gg/v1/products',
      'PATCH https://api.skalp.gg/v1/products/aurora%20pro',
      'DELETE https://api.skalp.gg/v1/products/p1',
      'POST https://api.skalp.gg/v1/products/p1/submit',
      'GET https://api.skalp.gg/v1/products/p1/stock',
    ],
  )
  assert.deepEqual(fetch.calls[1].body, {
    name: 'Aurora Pro key',
    price: 19.5,
    fulfillmentType: 'SERIAL',
    volumeDiscounts: [{ quantity: 5, percent: 10 }],
    prices: [{ currency: 'PLN', price: 79 }],
    submit: true,
  })
  assert.deepEqual(fetch.calls[2].body, { comparePrice: null, storeCategoryId: null, status: 'DRAFT' })
  assert.equal(fetch.calls[3].body, undefined)
})

test('keys are listed with paging, added from text and deleted one by one', async () => {
  const fetch = fakeFetch([
    { body: { data: [{ id: 's1', value: 'AAA-1', status: 'AVAILABLE', source: 'POOL', orderId: null }], total: 3, limit: 1, offset: 2 } },
    { status: 201, body: { added: 2, skipped: 1, stock: 5 } },
    { body: { id: 's/1', deleted: true } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  const page = await skalp.products.listSerials('p1', { status: 'AVAILABLE', limit: 1, offset: 2 })
  const added = await skalp.products.addSerials('p1', { text: 'AAA-1;BBB-2;CCC-3', delimiter: 'semicolon' })
  const deleted = await skalp.products.deleteSerial('p1', 's/1')

  assert.equal(page.data[0].value, 'AAA-1')
  assert.deepEqual(added, { added: 2, skipped: 1, stock: 5 })
  assert.equal(deleted.deleted, true)
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/v1/products/p1/serials?status=AVAILABLE&limit=1&offset=2')
  assert.deepEqual(fetch.calls[1].body, { text: 'AAA-1;BBB-2;CCC-3', delimiter: 'semicolon' })
  assert.equal(fetch.calls[2].method, 'DELETE')
  assert.equal(fetch.calls[2].url, 'https://api.skalp.gg/v1/products/p1/serials/s%2F1')
})

test('gameCatalog.get reads what the connected servers reported for one game', async () => {
  const catalog = {
    servers: [{ id: 'w1', name: 'Main city', framework: 'qbox', catalogAt: '2026-11-28T10:00:00.000Z' }],
    items: [{ name: 'water', label: 'Water', servers: ['w1'] }],
    vehicles: [{ model: 'adder', label: 'Adder', category: 'super', servers: ['w1'] }],
    accounts: [{ name: 'bank', servers: ['w1'] }],
    groups: [{ name: 'police', label: 'LSPD', servers: ['w1'] }],
  }
  const fetch = fakeFetch([{ body: catalog }])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  const got = await skalp.gameCatalog.get('fivem')

  assert.deepEqual(got, catalog)
  const url = new URL(fetch.calls[0].url)
  assert.equal(`${fetch.calls[0].method} ${url.pathname}`, 'GET /v1/game-catalog')
  assert.equal(url.searchParams.get('game'), 'fivem')
})

test('store categories and product groups have their own namespaces', async () => {
  const group = { id: 'g1', title: 'Tiers', productIds: ['a', 'b'], products: [], unlisted: false }
  const fetch = fakeFetch([
    { body: [{ id: 'c1', name: 'Plans', sortOrder: 0, activeProducts: 2 }] },
    { status: 201, body: { id: 'c2', name: 'Add-ons', sortOrder: 1 } },
    { body: { id: 'c2', name: 'Extras', sortOrder: 5 } },
    { body: { id: 'c2', deleted: true } },
    { status: 201, body: group },
    { body: { ...group, productIds: ['b', 'a'], unlisted: true } },
    { body: [group] },
    { body: group },
    { body: { id: 'g1', deleted: true } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  const [category] = await skalp.categories.list()
  await skalp.categories.create({ name: 'Add-ons' })
  const renamed = await skalp.categories.update('c2', { name: 'Extras', sortOrder: 5 })
  await skalp.categories.delete('c2')
  await skalp.groups.create({ title: 'Tiers', productIds: ['a', 'b'], sortPriority: 3 })
  const reordered = await skalp.groups.update('g1', { productIds: ['b', 'a'], unlisted: true, image: null })
  await skalp.groups.list()
  await skalp.groups.get('g1')
  await skalp.groups.delete('g1')

  assert.equal(category.activeProducts, 2)
  assert.equal(renamed.sortOrder, 5)
  assert.deepEqual(reordered.productIds, ['b', 'a'])
  assert.deepEqual(
    fetch.calls.map((c) => `${c.method} ${new URL(c.url).pathname}`),
    [
      'GET /v1/categories',
      'POST /v1/categories',
      'PATCH /v1/categories/c2',
      'DELETE /v1/categories/c2',
      'POST /v1/groups',
      'PATCH /v1/groups/g1',
      'GET /v1/groups',
      'GET /v1/groups/g1',
      'DELETE /v1/groups/g1',
    ],
  )
  assert.deepEqual(fetch.calls[2].body, { name: 'Extras', sortOrder: 5 })
  assert.deepEqual(fetch.calls[4].body, { title: 'Tiers', productIds: ['a', 'b'], sortPriority: 3 })
  assert.deepEqual(fetch.calls[5].body, { productIds: ['b', 'a'], image: null, unlisted: true })
})

test('subscriptions.createUsageCharge sends ISO periods and returns the charge', async () => {
  const charge = { id: 'u1', invoiceId: 'in_1', hostedUrl: 'https://pay.example.com/i/1', amount: 12.34, currency: 'EUR', status: 'paid' }
  const fetch = fakeFetch([{ status: 201, body: charge }])
  const skalp = new Skalp({ apiKey: 'k', fetch })

  const result = await skalp.subscriptions.createUsageCharge('sub 1', {
    amount: 12.34,
    currency: 'EUR',
    description: 'Traffic over your plan, September 2026',
    idempotencyKey: 'overage:tenant_1:2026-09',
    periodStart: new Date('2026-09-01T00:00:00Z'),
    periodEnd: '2026-10-01T00:00:00Z',
  })

  assert.deepEqual(result, charge)
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/v1/subscriptions/sub%201/usage-charges')
  assert.deepEqual(fetch.calls[0].body, {
    amount: 12.34,
    currency: 'EUR',
    description: 'Traffic over your plan, September 2026',
    idempotencyKey: 'overage:tenant_1:2026-09',
    periodStart: '2026-09-01T00:00:00.000Z',
    periodEnd: '2026-10-01T00:00:00Z',
  })
})

test('coins checkout and its status use the coins routes with the key', async () => {
  const fetch = fakeFetch([
    { status: 201, body: { checkoutUrl: 'https://skalp.gg/c', reference: 'o1', coins: 1100, amount: 10, amountIsNet: true, currency: 'EUR' } },
    { body: { status: 'paid', coins: 1100, deliveryStatus: 'DELIVERED', paidAt: '2026-09-30T10:00:00.000Z' } },
  ])
  const skalp = new Skalp({ apiKey: 'sk_live_coins', fetch })

  const checkout = await skalp.coins.createCheckout({ steamHex: 'steam:110000112345678', coins: 1000, idempotencyKey: 'tx-1' })
  const status = await skalp.coins.getCheckoutStatus(checkout.reference)

  assert.equal(status.status, 'paid')
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/coins/checkout')
  assert.equal(fetch.calls[0].headers['x-api-key'], 'sk_live_coins')
  assert.deepEqual(fetch.calls[0].body, { steamHex: 'steam:110000112345678', coins: 1000, idempotencyKey: 'tx-1' })
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/coins/checkout/o1/status')
})

test('product events verify and parse like every other event', async () => {
  const secret = 'whsec_test'
  const body = JSON.stringify({
    type: 'product.stock',
    timestamp: '2026-10-02T14:11:08.000Z',
    data: { productId: 'p1', productName: 'Aurora Pro key', productSlug: 'aurora-pro-key', stock: 117, previousStock: 118, change: -1 },
  })
  const event = await new Skalp({ webhookSecret: secret }).webhooks.constructEvent(body, sign(secret, body))

  assert.equal(event.type, 'product.stock')
  assert.equal(event.data.change, -1)
})

test('orders list with filters, cancel and replace use the order routes', async () => {
  const fetch = fakeFetch([
    { body: { data: [], total: 0, limit: 10, offset: 20 } },
    { body: { id: 'o1', status: 'CANCELED' } },
    { body: { orderId: 'o1', replacements: [] } },
    { body: { orderId: 'o1', replacements: [] } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.orders.list({
    status: 'COMPLETED',
    email: 'a@b.co',
    createdAfter: new Date('2026-01-01T00:00:00Z'),
    updatedSince: '2026-02-01T00:00:00Z',
    limit: 10,
    offset: 20,
  })
  const canceled = await skalp.orders.cancel('o 1')
  await skalp.orders.replace('o1', { serialIds: ['s1'], reason: 'dead key' })
  await skalp.orders.replace('o1')

  assert.equal(
    fetch.calls[0].url,
    'https://api.skalp.gg/v1/orders?status=COMPLETED&email=a%40b.co&createdAfter=2026-01-01T00%3A00%3A00.000Z&updatedSince=2026-02-01T00%3A00%3A00Z&limit=10&offset=20',
  )
  assert.equal(fetch.calls[0].method, 'GET')
  assert.equal(canceled.status, 'CANCELED')
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/v1/orders/o%201/cancel')
  assert.equal(fetch.calls[1].method, 'POST')
  assert.equal(fetch.calls[1].body, undefined)
  assert.equal(fetch.calls[2].url, 'https://api.skalp.gg/v1/orders/o1/replacement')
  assert.deepEqual(fetch.calls[2].body, { serialIds: ['s1'], reason: 'dead key' })
  assert.deepEqual(fetch.calls[3].body, {})
})

test('orders list sends one identifier param per value and redeliver posts to the order', async () => {
  const fetch = fakeFetch([
    { body: { data: [], total: 0, limit: 50, offset: 0 } },
    { body: { data: [], total: 0, limit: 50, offset: 0 } },
    { body: { data: [], total: 0, limit: 50, offset: 0 } },
    { body: { id: 'o1', status: 'COMPLETED', deliveryStatus: 'PENDING' } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.orders.list({ identifier: ['steam:110000112345679', 'discord:123456789012345678'], status: 'COMPLETED' })
  await skalp.orders.list({ identifier: 'license:abc' })
  await skalp.orders.list({ identifier: [] })
  const order = await skalp.orders.redeliver('SKP-AAAA-BBBB-CCCC')

  assert.equal(
    fetch.calls[0].url,
    'https://api.skalp.gg/v1/orders?status=COMPLETED&identifier=steam%3A110000112345679&identifier=discord%3A123456789012345678',
  )
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/v1/orders?identifier=license%3Aabc')
  assert.equal(fetch.calls[2].url, 'https://api.skalp.gg/v1/orders')
  assert.equal(fetch.calls[3].url, 'https://api.skalp.gg/v1/orders/SKP-AAAA-BBBB-CCCC/redeliver')
  assert.equal(fetch.calls[3].method, 'POST')
  assert.equal(fetch.calls[3].body, undefined)
  assert.equal(order.deliveryStatus, 'PENDING')
})

test('coupons use the coupon routes, send dates as ISO and keep null to clear', async () => {
  const fetch = fakeFetch([{ body: [] }, { body: {} }, { body: {} }, { body: {} }, { body: { id: 'c1', deleted: true } }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.coupons.list()
  await skalp.coupons.get('c1')
  await skalp.coupons.create({
    code: 'SUMMER',
    discountType: 'PERCENT',
    discountPercent: 15,
    validTo: new Date('2026-12-31T00:00:00Z'),
    maxUses: 100,
    isActive: false,
  })
  await skalp.coupons.update('c1', { validTo: null, maxUses: null, isActive: false, code: 'NOPE' })
  const deleted = await skalp.coupons.delete('c1')

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url]),
    [
      ['GET', 'https://api.skalp.gg/v1/coupons'],
      ['GET', 'https://api.skalp.gg/v1/coupons/c1'],
      ['POST', 'https://api.skalp.gg/v1/coupons'],
      ['PATCH', 'https://api.skalp.gg/v1/coupons/c1'],
      ['DELETE', 'https://api.skalp.gg/v1/coupons/c1'],
    ],
  )
  assert.deepEqual(fetch.calls[2].body, {
    code: 'SUMMER',
    discountType: 'PERCENT',
    discountPercent: 15,
    maxUses: 100,
    validTo: '2026-12-31T00:00:00.000Z',
  })
  assert.deepEqual(fetch.calls[3].body, { validTo: null, maxUses: null, isActive: false })
  assert.equal(deleted.deleted, true)
})

test('flash sales use their routes and send dates as ISO', async () => {
  const fetch = fakeFetch(Array.from({ length: 5 }, () => ({ body: {} })))
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.flashSales.list({ productId: 'lifetime' })
  await skalp.flashSales.get('s1')
  await skalp.flashSales.create({
    productId: 'lifetime',
    discountPercent: 20,
    endAt: new Date('2026-12-31T00:00:00Z'),
    maxQuantity: 100,
    soldCount: 5,
  })
  await skalp.flashSales.update('s1', { maxQuantity: null, title: null, isActive: true })
  await skalp.flashSales.end('s1')

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url]),
    [
      ['GET', 'https://api.skalp.gg/v1/flash-sales?productId=lifetime'],
      ['GET', 'https://api.skalp.gg/v1/flash-sales/s1'],
      ['POST', 'https://api.skalp.gg/v1/flash-sales'],
      ['PATCH', 'https://api.skalp.gg/v1/flash-sales/s1'],
      ['POST', 'https://api.skalp.gg/v1/flash-sales/s1/end'],
    ],
  )
  assert.deepEqual(fetch.calls[2].body, {
    productId: 'lifetime',
    discountPercent: 20,
    maxQuantity: 100,
    endAt: '2026-12-31T00:00:00.000Z',
  })
  assert.deepEqual(fetch.calls[3].body, { title: null, maxQuantity: null })
})

test('customers cover CRUD', async () => {
  const fetch = fakeFetch(Array.from({ length: 5 }, () => ({ body: {} })))
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.customers.list({ search: 'ann', limit: 5 })
  await skalp.customers.get('u1')
  await skalp.customers.create({ email: 'ann@example.com', name: 'Ann' })
  await skalp.customers.update('u1', { note: null })
  await skalp.customers.delete('u1')

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url]),
    [
      ['GET', 'https://api.skalp.gg/v1/customers?search=ann&limit=5'],
      ['GET', 'https://api.skalp.gg/v1/customers/u1'],
      ['POST', 'https://api.skalp.gg/v1/customers'],
      ['PATCH', 'https://api.skalp.gg/v1/customers/u1'],
      ['DELETE', 'https://api.skalp.gg/v1/customers/u1'],
    ],
  )
  assert.deepEqual(fetch.calls[2].body, { email: 'ann@example.com', name: 'Ann' })
  assert.deepEqual(fetch.calls[3].body, { note: null })
})

test('feedback and queries use the support routes', async () => {
  const fetch = fakeFetch(Array.from({ length: 9 }, () => ({ body: {} })))
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.feedback.list({ productId: 'p1', rating: 1, offset: 10 })
  await skalp.feedback.get('f1')
  await skalp.feedback.reply('f1', { message: 'Thanks' })
  await skalp.feedback.appeal('f1', { reason: 'This review is abusive and off topic' })
  await skalp.queries.list({ status: 'PENDING' })
  await skalp.queries.get('q1')
  await skalp.queries.reply('q1', { message: 'On it' })
  await skalp.queries.close('q1')
  await skalp.queries.reopen('q1')

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url]),
    [
      ['GET', 'https://api.skalp.gg/v1/feedback?productId=p1&rating=1&offset=10'],
      ['GET', 'https://api.skalp.gg/v1/feedback/f1'],
      ['POST', 'https://api.skalp.gg/v1/feedback/f1/reply'],
      ['POST', 'https://api.skalp.gg/v1/feedback/f1/appeal'],
      ['GET', 'https://api.skalp.gg/v1/queries?status=PENDING'],
      ['GET', 'https://api.skalp.gg/v1/queries/q1'],
      ['POST', 'https://api.skalp.gg/v1/queries/q1/reply'],
      ['POST', 'https://api.skalp.gg/v1/queries/q1/close'],
      ['POST', 'https://api.skalp.gg/v1/queries/q1/reopen'],
    ],
  )
  assert.deepEqual(fetch.calls[2].body, { message: 'Thanks' })
  assert.deepEqual(fetch.calls[3].body, { reason: 'This review is abusive and off topic' })
  assert.deepEqual(fetch.calls[6].body, { message: 'On it' })
})

test('blacklist and whitelist share the rule routes under their own path', async () => {
  const fetch = fakeFetch(Array.from({ length: 6 }, () => ({ body: {} })))
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.blacklist.list({ type: 'IP' })
  await skalp.blacklist.add({ type: 'EMAIL', value: 'bad@example.com', note: 'chargeback' })
  await skalp.blacklist.remove('r1')
  await skalp.whitelist.list()
  await skalp.whitelist.add({ type: 'COUNTRY', value: 'PL' })
  await skalp.whitelist.remove('r 2')

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url]),
    [
      ['GET', 'https://api.skalp.gg/v1/blacklist?type=IP'],
      ['POST', 'https://api.skalp.gg/v1/blacklist'],
      ['DELETE', 'https://api.skalp.gg/v1/blacklist/r1'],
      ['GET', 'https://api.skalp.gg/v1/whitelist'],
      ['POST', 'https://api.skalp.gg/v1/whitelist'],
      ['DELETE', 'https://api.skalp.gg/v1/whitelist/r%202'],
    ],
  )
  assert.deepEqual(fetch.calls[1].body, { type: 'EMAIL', value: 'bad@example.com', note: 'chargeback' })
  assert.deepEqual(fetch.calls[4].body, { type: 'COUNTRY', value: 'PL' })
})

test('order, query, feedback and trial events verify and narrow by type', async () => {
  const secret = 'whsec_test'
  const skalp = new Skalp({ webhookSecret: secret })
  const parse = async (type, data) => {
    const body = JSON.stringify({ type, timestamp: '2026-10-08T10:00:00.000Z', data })
    return skalp.webhooks.constructEvent(body, sign(secret, body))
  }

  const updated = await parse('order.updated', { id: 'o1', status: 'CANCELED', previousStatus: 'PENDING' })
  const replaced = await parse('order.replaced', { id: 'o1', reason: null, replacements: [{ productId: 'p1', productName: 'Aurora', oldSerialId: 's1', newSerialId: 's2', value: 'K-2' }] })
  const query = await parse('query.created', { queryId: 'q1', title: 'Help', status: 'PENDING', customerEmail: 'a@b.co', productId: null, orderId: null, message: { id: 'm1', content: 'Hi', createdAt: 'x' } })
  const feedback = await parse('feedback.received', { feedbackId: 'f1', productId: 'p1', productName: 'Aurora', rating: 5, title: null, content: null, customerName: 'Ann', createdAt: 'x' })
  const trial = await parse('subscription.trial_started', { subscriptionId: 'sub1', status: 'TRIALING', trialEnd: 'x' })

  if (updated.type === 'order.updated') assert.equal(updated.data.previousStatus, 'PENDING')
  else assert.fail('order.updated did not narrow')
  if (replaced.type === 'order.replaced') assert.equal(replaced.data.replacements[0].value, 'K-2')
  else assert.fail('order.replaced did not narrow')
  if (query.type === 'query.created' || query.type === 'query.replied') assert.equal(query.data.queryId, 'q1')
  else assert.fail('query.created did not narrow')
  if (feedback.type === 'feedback.received') assert.equal(feedback.data.rating, 5)
  else assert.fail('feedback.received did not narrow')
  assert.equal(trial.type, 'subscription.trial_started')
})

test('orders.get returns serials by id and events carry an idempotencyKey', async () => {
  const serial = { id: 's1', productId: 'p1', status: 'REPLACED', deliveredAt: '2026-10-08T09:00:00.000Z', replacedById: 's2' }
  const fetch = fakeFetch([{ body: { id: 'o1', serialsCount: 1, serials: [serial] } }])
  const skalp = new Skalp({ apiKey: 'k', webhookSecret: 'whsec_1', fetch })
  const order = await skalp.orders.get('o1')
  assert.deepEqual(order.serials, [serial])

  for (const [type, key] of [
    ['order.created', 'order.created:o1'],
    ['order.updated', 'order.updated:o1:9'],
    ['order.canceled', 'order.canceled:o1'],
    ['order.replaced', 'order.replaced:o1:s2'],
    ['query.created', 'query.created:q1'],
    ['query.replied', 'query.replied:m1'],
    ['feedback.received', 'feedback.received:f1'],
  ]) {
    const body = JSON.stringify({ type, timestamp: 't', data: { idempotencyKey: key } })
    const event = await skalp.webhooks.constructEvent(body, sign('whsec_1', body))
    assert.equal(event.data.idempotencyKey, key)
  }
})

const BACKEND_VECTOR = {
  secret: 'a3f1c2e4b5d6978812345678901234567890abcdef1234567890abcdef123456',
  now: 1793534400000,
  body: '{"type":"order.paid","timestamp":"2026-11-01T12:00:00.000Z","data":{"orderId":"o1","productName":"Żółw – “Pro” 🐢","amount":12.5}}',
  header: 't=1793534400,v1=a9886cd1fa916f620b2d6793e5e9042d2546119af0aaf05bf4ed94989680a52e',
}

test('a signature made by the backend verifies byte for byte, from any body type', async (t) => {
  t.mock.method(Date, 'now', () => BACKEND_VECTOR.now)
  const skalp = new Skalp({ webhookSecret: BACKEND_VECTOR.secret })
  const { body, header } = BACKEND_VECTOR
  const bytes = new TextEncoder().encode(body)
  const foreign = new (vm.runInNewContext('Uint8Array'))(bytes)
  const offset = Buffer.concat([Buffer.from('xx'), Buffer.from(body)]).subarray(2)

  for (const payload of [body, Buffer.from(body), bytes.buffer, foreign, offset]) {
    assert.equal(await skalp.webhooks.verify(payload, header), true)
  }
  assert.equal(await skalp.webhooks.verify(body.replace('12.5', '12.6'), header), false)
  assert.equal((await skalp.webhooks.constructEvent(body, { 'skalp-signature': header })).data.productName, 'Żółw – “Pro” 🐢')
})

const backendSigner = new URL('../../skalp_be/src/api-keys/webhook-signature.util.ts', import.meta.url)

test('the SDK accepts what the backend signer sends today', { skip: (!existsSync(backendSigner) && 'backend source not present') || (!process.features.typescript && 'this Node cannot import .ts') }, async () => {
  const { buildWebhookHeaders } = await import(backendSigner.href)
  const secret = 'whsec_live'
  const body = JSON.stringify({ type: 'subscription.renewed', timestamp: new Date().toISOString(), data: { note: 'zażółć 🎮' } })
  const headers = new Headers(buildWebhookHeaders(secret, 'subscription.renewed', body))
  const event = await new Skalp({ webhookSecret: secret }).webhooks.constructEvent(Buffer.from(body), headers)
  assert.equal(event.type, 'subscription.renewed')
})

test('me and webhook endpoints use the v1 routes', async () => {
  const fetch = fakeFetch([
    { body: { store: { id: 's1', name: 'S', slug: 's', currency: 'EUR', url: 'https://s.skalp.gg' }, key: { name: 'k', scopes: [] } } },
    { body: [] },
    { status: 201, body: { id: 'w1', url: 'https://x.dev/hook', events: ['*'], secret: 'abc' } },
    { body: { deleted: true } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  assert.equal((await skalp.me()).store.slug, 's')
  await skalp.webhooks.list()
  assert.equal((await skalp.webhooks.create({ url: 'https://x.dev/hook', events: ['*'] })).secret, 'abc')
  assert.deepEqual(await skalp.webhooks.delete('w 1'), { deleted: true })

  assert.deepEqual(
    fetch.calls.map((c) => [c.method, c.url, c.body]),
    [
      ['GET', 'https://api.skalp.gg/v1/me', undefined],
      ['GET', 'https://api.skalp.gg/v1/webhooks', undefined],
      ['POST', 'https://api.skalp.gg/v1/webhooks', { url: 'https://x.dev/hook', events: ['*'] }],
      ['DELETE', 'https://api.skalp.gg/v1/webhooks/w%201', undefined],
    ],
  )
})

test('checkout sends the player, coupons send subscription terms and products send pass fields', async () => {
  const fetch = fakeFetch([{ body: {} }, { body: {} }, { body: {} }, { body: {} }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.checkout.create({ productId: 'p1', player: { name: 'Mike', ids: { steamid64: '76561198000000001' } } })
  await skalp.coupons.create({ code: 'PASS', discountPercent: 20, subscriptionDuration: 'REPEATING', subscriptionMonths: 3 })
  await skalp.coupons.update('c1', { subscriptionDuration: 'FOREVER', subscriptionMonths: null })
  await skalp.products.update('p1', { includes: ['a', 'b'], upgradeFrom: ['c'], poolsEnabled: true })

  assert.deepEqual(fetch.calls[0].body.player, { name: 'Mike', ids: { steamid64: '76561198000000001' } })
  assert.deepEqual(fetch.calls[1].body, { code: 'PASS', discountPercent: 20, subscriptionDuration: 'REPEATING', subscriptionMonths: 3 })
  assert.deepEqual(fetch.calls[2].body, { subscriptionDuration: 'FOREVER', subscriptionMonths: null })
  assert.deepEqual(fetch.calls[3].body, { includes: ['a', 'b'], upgradeFrom: ['c'], poolsEnabled: true })
})

test('a dot or empty ID rejects before any request and normal IDs still go out', async () => {
  const fetch = fakeFetch([{ body: { id: 'a.b' } }])
  const skalp = new Skalp({ apiKey: 'sk_live_1', fetch })
  for (const id of ['', '.', '..', ['.']]) {
    await assert.rejects(skalp.orders.get(id), /cannot be empty/)
    await assert.rejects(skalp.products.deleteSerial('p1', id), /cannot be empty/)
  }
  assert.equal(fetch.calls.length, 0)
  await skalp.orders.get('a.b')
  assert.match(fetch.calls[0].url, /\/v1\/orders\/a\.b$/)
})

test('subscriptions and past_due events carry graceUntil', async () => {
  const graceUntil = '2026-12-25T10:00:00.000Z'
  const fetch = fakeFetch([{ body: { id: 's1', status: 'PAST_DUE', active: false, graceUntil } }])
  const skalp = new Skalp({ apiKey: 'k', webhookSecret: 'whsec_1', fetch })
  const sub = await skalp.subscriptions.get('s1')
  assert.equal(sub.graceUntil, graceUntil)

  const body = JSON.stringify({ type: 'subscription.past_due', timestamp: '2026-12-22T10:00:00.000Z', data: { subscriptionId: 's1', status: 'PAST_DUE', active: false, graceUntil } })
  const event = await skalp.webhooks.constructEvent(body, sign('whsec_1', body))
  assert.equal(event.data.graceUntil, graceUntil)

  const types = readFileSync(new URL('../dist/esm/types.d.ts', import.meta.url), 'utf8')
  assert.equal(types.match(/graceUntil: string \| null/g)?.length, 2)
})

test('checkout and subscription checkout pass ads through', async () => {
  const ads = { consent: { ads: true, analytics: false }, cookies: { _fbp: 'fb.1.1.2' }, fbclid: 'abc' }
  const fetch = fakeFetch([{ body: { id: 'o1', url: 'u', expiresAt: 'x', status: 'pending' } }, { body: { id: 'c1', url: 'u', expiresAt: 'x', status: 'pending' } }])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  await skalp.checkout.create({ productId: 'p1', ads })
  await skalp.subscriptions.createCheckout({ productId: 'p2', ads })
  assert.deepEqual(fetch.calls[0].body.ads, ads)
  assert.deepEqual(fetch.calls[1].body.ads, ads)
})

test('usage.ingest sends one event or a batch and returns balance and access', async () => {
  const fetch = fakeFetch([
    { body: { id: 't1', duplicate: false, balance: 990, access: true } },
    { body: { data: [{ id: 't2', duplicate: true, balance: 990, access: true }, { error: { code: 'METER_NOT_FOUND', message: 'x' } }] } },
    { status: 402, body: { code: 'INSUFFICIENT_CREDITS', message: 'Not enough credits for this event.' } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  const one = await skalp.usage.ingest({
    meter: 'tokens',
    externalCustomerId: 'user_42',
    quantity: 10,
    idempotencyKey: 'req-1',
    timestamp: new Date('2026-11-25T10:00:00Z'),
  })
  assert.deepEqual(one, { id: 't1', duplicate: false, balance: 990, access: true })
  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/v1/usage/events')
  assert.deepEqual(fetch.calls[0].body, {
    meter: 'tokens',
    quantity: 10,
    idempotencyKey: 'req-1',
    timestamp: '2026-11-25T10:00:00.000Z',
    externalCustomerId: 'user_42',
  })

  const batch = await skalp.usage.ingest([
    { meter: 'tokens', customerEmail: 'a@b.co', idempotencyKey: 'req-1' },
    { meter: 'nope', customerId: 'c1' },
  ])
  assert.equal(batch.length, 2)
  assert.equal(batch[1].error.code, 'METER_NOT_FOUND')
  assert.deepEqual(fetch.calls[1].body.events, [
    { meter: 'tokens', customerEmail: 'a@b.co', idempotencyKey: 'req-1' },
    { meter: 'nope', customerId: 'c1' },
  ])

  await assert.rejects(
    skalp.usage.ingest({ meter: 'tokens', customerId: 'c1', quantity: 5, requireCredits: true }),
    (e) => e instanceof SkalpError && e.status === 402 && e.code === 'INSUFFICIENT_CREDITS',
  )
})

test('credits, usage summary and meters use the v1 routes', async () => {
  const fetch = fakeFetch([
    { body: { customerId: 'c1', data: [{ meter: 'tokens', balance: 5, access: true }] } },
    { body: { data: [], total: 0, limit: 10, offset: 0 } },
    { status: 201, body: { id: 't1', grantId: 'g1', duplicate: false, amount: 100, balance: 105, access: true } },
    { body: { meter: 'tokens', interval: 'day', total: 0, events: 0, data: [] } },
    { body: { data: [{ id: 'm1', key: 'tokens' }] } },
    { body: { id: 'm2', key: 'images' } },
  ])
  const skalp = new Skalp({ apiKey: 'k', fetch })
  const balances = await skalp.credits.get({ externalCustomerId: 'user 42' })
  assert.equal(balances.data[0].balance, 5)
  await skalp.credits.transactions({ customerEmail: 'a@b.co', meter: 'tokens', limit: 10 })
  const granted = await skalp.credits.grant({
    meter: 'tokens',
    customerId: 'c1',
    amount: 100,
    idempotencyKey: 'bonus-1',
    expiresAt: new Date('2027-01-01T00:00:00Z'),
  })
  assert.equal(granted.balance, 105)
  await skalp.usage.summary({ meter: 'tokens', from: new Date('2026-11-01T00:00:00Z'), interval: 'day' })
  assert.deepEqual(await skalp.meters.list(), [{ id: 'm1', key: 'tokens' }])
  await skalp.meters.create({ name: 'Images' })

  assert.equal(fetch.calls[0].url, 'https://api.skalp.gg/v1/credits?externalCustomerId=user+42')
  assert.equal(fetch.calls[1].url, 'https://api.skalp.gg/v1/credits/transactions?meter=tokens&limit=10&customerEmail=a%40b.co')
  assert.equal(fetch.calls[2].method, 'POST')
  assert.deepEqual(fetch.calls[2].body, {
    meter: 'tokens',
    amount: 100,
    idempotencyKey: 'bonus-1',
    expiresAt: '2027-01-01T00:00:00.000Z',
    customerId: 'c1',
  })
  assert.equal(fetch.calls[3].url, 'https://api.skalp.gg/v1/usage?meter=tokens&from=2026-11-01T00%3A00%3A00.000Z&interval=day')
  assert.equal(fetch.calls[4].url, 'https://api.skalp.gg/v1/meters')
  assert.deepEqual(fetch.calls[5].body, { name: 'Images' })
})

test('checkout.create passes externalCustomerId and credit events are typed', async () => {
  const fetch = fakeFetch([{ body: { id: 'o1', url: 'u', expiresAt: 'x', status: 'pending' } }])
  const skalp = new Skalp({ apiKey: 'k', webhookSecret: 'whsec_1', fetch })
  await skalp.checkout.create({ productId: 'p1', externalCustomerId: 'user_42' })
  assert.equal(fetch.calls[0].body.externalCustomerId, 'user_42')

  const body = JSON.stringify({ type: 'credits.depleted', timestamp: '2026-11-25T10:00:00.000Z', data: { customerId: 'c1', externalCustomerId: 'user_42', meter: 'tokens', balance: 0 } })
  const event = await skalp.webhooks.constructEvent(body, sign('whsec_1', body))
  assert.equal(event.type, 'credits.depleted')
  const types = readFileSync(new URL('../dist/esm/types.d.ts', import.meta.url), 'utf8')
  assert.match(types, /'credits\.granted', CreditsGrantedData/)
})

test('headless baskets use the store token, never the secret key', async () => {
  const basket = { ident: 'Hq2', items: [], coupon: null }
  const fetch = fakeFetch([
    { status: 201, body: basket },
    { body: basket },
    { status: 201, body: basket },
    { body: basket },
    { body: basket },
    { body: basket },
    { body: basket },
    { body: { url: 'https://shop.skalp.gg/cart?import=p1:2&basket=Hq2' } },
  ])
  const skalp = new Skalp({ storeToken: 'pk_live_1', fetch })
  await skalp.headless.baskets.create()
  await skalp.headless.baskets.get('Hq2')
  await skalp.headless.baskets.addItem('Hq2', { productId: 'p1', quantity: 2 })
  await skalp.headless.baskets.updateItem('Hq2', 'p/1', { quantity: 3 })
  await skalp.headless.baskets.removeItem('Hq2', 'p1')
  await skalp.headless.baskets.setCoupon('Hq2', 'SPRING')
  await skalp.headless.baskets.removeCoupon('Hq2')
  const checkout = await skalp.headless.baskets.checkout('Hq2', {
    externalRef: 'cart-42',
    metadata: { customerId: 'cus_981' },
    returnUrl: 'https://shop.example.com/thanks',
  })

  assert.equal(checkout.url, 'https://shop.skalp.gg/cart?import=p1:2&basket=Hq2')
  const base = 'https://api.skalp.gg/headless/v1/baskets'
  assert.deepEqual(
    fetch.calls.map((c) => `${c.method} ${c.url}`),
    [
      `POST ${base}`,
      `GET ${base}/Hq2`,
      `POST ${base}/Hq2/items`,
      `PATCH ${base}/Hq2/items/p%2F1`,
      `DELETE ${base}/Hq2/items/p1`,
      `PUT ${base}/Hq2/coupon`,
      `DELETE ${base}/Hq2/coupon`,
      `POST ${base}/Hq2/checkout`,
    ],
  )
  for (const call of fetch.calls) {
    assert.equal(call.headers['x-store-token'], 'pk_live_1')
    assert.equal(call.headers['x-api-key'], undefined)
  }
  assert.deepEqual(fetch.calls[2].body, { productId: 'p1', quantity: 2 })
  assert.deepEqual(fetch.calls[3].body, { quantity: 3 })
  assert.deepEqual(fetch.calls[5].body, { code: 'SPRING' })
  assert.deepEqual(fetch.calls[7].body, {
    externalRef: 'cart-42',
    metadata: { customerId: 'cus_981' },
    returnUrl: 'https://shop.example.com/thanks',
  })
})

test('a headless checkout with no params sends no body', async () => {
  const fetch = fakeFetch([{ body: { url: 'https://shop.skalp.gg/cart?import=p1:1' } }])
  await new Skalp({ storeToken: 'pk_1', fetch }).headless.baskets.checkout('Hq2')
  assert.equal(fetch.calls[0].body, undefined)
  assert.equal(fetch.calls[0].headers['content-type'], undefined)
})

test('a headless checkout can ask to skip the cart', async () => {
  const fetch = fakeFetch([{ body: { url: 'https://shop.skalp.gg/cart?import=p1:1&basket=Hq2&pay=1' } }])
  const { url } = await new Skalp({ storeToken: 'pk_1', fetch }).headless.baskets.checkout('Hq2', { skipCart: true })
  assert.equal(url, 'https://shop.skalp.gg/cart?import=p1:1&basket=Hq2&pay=1')
  assert.deepEqual(fetch.calls[0].body, { skipCart: true })
})

test('headless calls need a store token and work in the browser without a secret key', async () => {
  await assert.rejects(new Skalp({ apiKey: 'sk_1', fetch: fakeFetch([]) }).headless.baskets.get('Hq2'), /missing store token/)
  const fetch = fakeFetch([{ body: { ident: 'Hq2' } }])
  const g = globalThis
  g.window = {}
  g.document = {}
  try {
    await new Skalp({ storeToken: 'pk_1', fetch }).headless.baskets.get('Hq2')
  } finally {
    delete g.window
    delete g.document
  }
  assert.equal(fetch.calls.length, 1)
})

test('a 409 on a paid basket surfaces its code', async () => {
  const fetch = fakeFetch([
    { status: 409, body: { statusCode: 409, code: 'BASKET_COMPLETED', message: 'This basket is already paid. Create a new basket for a new order.' } },
  ])
  await assert.rejects(
    new Skalp({ storeToken: 'pk_1', fetch, maxRetries: 0 }).headless.baskets.checkout('Hq2', { externalRef: 'x' }),
    (err) => err instanceof SkalpError && err.status === 409 && err.code === 'BASKET_COMPLETED',
  )
})
