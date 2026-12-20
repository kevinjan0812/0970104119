const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup() {
  let now = 0;
  let authChanged;
  const session = { user: { id: 'user1' } };
  const storage = new Map();
  const events = [];
  const requests = [];
  const listeners = {};
  const screen = { hidden: false, classList: { add() {}, remove() {} }, querySelector: () => null };
  const status = { style: {}, classList: { add() {}, remove() {} } };
  const body = {
    dataset: {}, append() {}, setAttribute() {},
    classList: { add: name => events.push(name), remove() {} }
  };
  const document = {
    body, visibilityState: 'visible',
    getElementById: id => id === 'cloudBootstrapScreen' ? screen : status,
    querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({
      querySelector() { return this; }, addEventListener() {}, classList: body.classList
    }),
    addEventListener(type, fn) { listeners[type] = fn; }
  };
  const cloud = {
    auth: {
      onAuthStateChange(fn) { authChanged = fn; },
      async getSession() { return { data: { session } }; }
    },
    member: { company_id: 'company1', role: 'staff', read_only: false },
    rows: [],
    from(table) {
      requests.push(table);
      return {
        select() { return this; }, eq() { return this; }, limit() { return this; }, is() { return this; },
        async maybeSingle() { return { data: cloud.member, error: cloud.error }; },
        async order() { return table === 'cases' ? { data: await cloud.rows } : { data: [] }; }
      };
    }
  };
  const window = {
    location: new URL('https://example.test/'),
    SUPABASE_CONFIG: { url: 'https://example.test', publishableKey: 'test' },
    supabase: { createClient: () => cloud },
    setTimeout(fn, delay) { if (!delay) queueMicrotask(fn); },
    addEventListener: document.addEventListener,
    dispatchEvent(event) { events.push(event.type); }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../supabase-integration.js'), 'utf8'), {
    document, window, URL, URLSearchParams, Date: class extends Date { static now() { return now; } },
    MutationObserver: class { observe() {} },
    CustomEvent: class { constructor(type) { this.type = type; } },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)
    }
  });
  return {
    cloud, document, session, screen, status, requests, events, listeners, storage, authChanged,
    advance(ms) { now += ms; },
    returnToPage() {
      document.visibilityState = 'visible';
      listeners.visibilitychange();
      listeners.pageshow();
      authChanged('SIGNED_IN', session);
    }
  };
}

const flush = () => new Promise(resolve => setImmediate(resolve));
const syncQueries = ['company_members', 'cases', 'relocation_cases'];

test('重複登入、換頁與權杖更新共用一次初始化，回到頁面只在間隔到期後靜默同步', async () => {
  const app = setup();
  app.authChanged('INITIAL_SESSION', app.session);
  await flush();
  assert.deepEqual(app.requests, syncQueries);
  assert.equal(app.screen.hidden, true);
  app.status.textContent = '輸入中';
  app.events.length = 0;
  app.advance(59999);
  app.returnToPage();
  app.authChanged('TOKEN_REFRESHED', app.session);
  await flush();
  assert.deepEqual(app.requests, syncQueries);
  assert.deepEqual(app.events, []);
  app.advance(1);
  app.document.visibilityState = 'hidden';
  app.listeners.visibilitychange();
  await flush();
  assert.deepEqual(app.requests, syncQueries);
  app.cloud.rows = [{ payload: { updated: true } }];
  app.returnToPage();
  app.returnToPage();
  await flush();
  assert.deepEqual(app.requests.slice(3).sort(), [...syncQueries].sort());
  assert.equal(app.status.textContent, '輸入中');
  assert.equal(app.screen.hidden, true);
  assert.deepEqual(app.events.sort(), ['funeral:cloud-synced', 'relocation:cloud-synced']);
  assert.equal(app.storage.get('funeral-case-records-v1'), '[{"updated":true}]');
});

test('切換帳號時重新載入，舊的背景請求不能覆蓋新帳號資料', async () => {
  const app = setup();
  await flush();
  let finish;
  app.cloud.rows = new Promise(resolve => { finish = resolve; });
  app.advance(61000);
  app.returnToPage();
  await flush();
  app.authChanged('SIGNED_OUT', null);
  await flush();
  app.cloud.rows = [{ payload: { account: 2 } }];
  app.cloud.member.company_id = 'company2';
  app.authChanged('SIGNED_IN', { user: { id: 'user2' } });
  await flush();
  finish([{ payload: { account: 1 } }]);
  await flush();
  assert.equal(app.storage.get('funeral-case-records-v1'), '[{"account":2}]');
  assert.equal(app.events.filter(event => event === 'funeral-cloud-ready').length, 2);
});

test('權限改變會重新驗證，失去公司資格時遮住案件', async () => {
  const app = setup();
  await flush();
  app.cloud.member.read_only = true;
  app.advance(60000);
  app.returnToPage();
  await flush();
  assert.equal(app.document.body.dataset.cloudReadOnly, 'true');
  app.cloud.member = null;
  app.advance(60000);
  app.returnToPage();
  await flush();
  assert.equal(app.screen.hidden, false);
});

test('背景連線失敗只提示一次，下一次返回可以恢復同步', async () => {
  const app = setup();
  await flush();
  app.events.length = 0;
  app.cloud.error = new Error('無法連線');
  app.advance(60000);
  app.returnToPage();
  await flush();
  app.returnToPage();
  await flush();
  assert.deepEqual(app.requests.slice(3), ['company_members']);
  assert.match(app.status.textContent, /無法連線/);
  assert.equal(app.screen.hidden, true);
  app.cloud.error = null;
  app.advance(60000);
  app.returnToPage();
  await flush();
  assert.deepEqual(app.events.sort(), ['funeral:cloud-synced', 'relocation:cloud-synced']);
});
