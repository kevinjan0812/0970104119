(() => {
  const bootstrapScreen = document.getElementById('cloudBootstrapScreen');
  const bootstrapTitle = bootstrapScreen?.querySelector('h1');
  const bootstrapMessage = bootstrapScreen?.querySelector('[data-cloud-bootstrap-message]');
  const bootstrapRetry = bootstrapScreen?.querySelector('[data-cloud-bootstrap-retry]');
  let bootstrapRetryAction = () => window.location.reload();
  const showBootstrapLoading = (message = '正在連線雲端，完成同步後才會開啟系統。') => {
    document.body.classList.add('cloud-bootstrap-pending');
    document.body.setAttribute('aria-busy', 'true');
    if (!bootstrapScreen) return;
    bootstrapScreen.hidden = false;
    bootstrapScreen.classList.remove('is-error');
    if (bootstrapTitle) bootstrapTitle.textContent = '正在取得最新資料';
    if (bootstrapMessage) bootstrapMessage.textContent = message;
    if (bootstrapRetry) bootstrapRetry.hidden = true;
  };
  const showBootstrapError = message => {
    document.body.classList.add('cloud-bootstrap-pending');
    document.body.setAttribute('aria-busy', 'false');
    if (!bootstrapScreen) return;
    bootstrapScreen.hidden = false;
    bootstrapScreen.classList.add('is-error');
    if (bootstrapTitle) bootstrapTitle.textContent = '無法取得最新資料';
    if (bootstrapMessage) bootstrapMessage.textContent = message;
    if (bootstrapRetry) bootstrapRetry.hidden = false;
  };
  const showAuthenticationGate = () => {
    document.body.classList.add('cloud-bootstrap-pending');
    document.body.setAttribute('aria-busy', 'false');
    if (bootstrapScreen) bootstrapScreen.hidden = true;
  };
  const revealSyncedApplication = () => {
    document.body.classList.remove('cloud-bootstrap-pending');
    document.body.setAttribute('aria-busy', 'false');
    if (bootstrapScreen) bootstrapScreen.hidden = true;
  };
  bootstrapRetry?.addEventListener('click', () => bootstrapRetryAction());

  const config = window.SUPABASE_CONFIG;
  const factory = window.supabase?.createClient;
  if (!config?.url || !config?.publishableKey || !factory) {
    console.warn('Supabase 尚未載入，系統暫停開啟。');
    showBootstrapError('雲端服務尚未載入，無法確認資料是否為最新版本。請檢查網路後重試。');
    return;
  }

  const rememberKey = 'funeral-cloud-remember-v2';
  const projectReference = new URL(config.url).hostname.split('.')[0];
  const authStorageKey = `sb-${projectReference}-auth-token`;
  const legacyRememberUntilKey = 'funeral-cloud-remember-until-v1';
  let rememberSession = localStorage.getItem(rememberKey) === 'true';
  if (!rememberSession && localStorage.getItem(legacyRememberUntilKey)) {
    // 升級既有「記住我 30 天」的登入為永久記住。
    rememberSession = true;
    localStorage.setItem(rememberKey, 'true');
  }
  localStorage.removeItem(legacyRememberUntilKey);
  const setRememberSession = enabled => {
    rememberSession = Boolean(enabled);
    if (rememberSession) {
      localStorage.setItem(rememberKey, 'true');
      return;
    }
    localStorage.removeItem(rememberKey);
    localStorage.removeItem(authStorageKey);
    localStorage.removeItem(`${authStorageKey}-code-verifier`);
  };
  const authStorage = {
    getItem: key => (rememberSession ? localStorage : sessionStorage).getItem(key),
    setItem: (key, value) => {
      const target = rememberSession ? localStorage : sessionStorage;
      const other = rememberSession ? sessionStorage : localStorage;
      target.setItem(key, value);
      other.removeItem(key);
    },
    removeItem: key => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      if (key === authStorageKey) {
        rememberSession = false;
        localStorage.removeItem(rememberKey);
      }
    }
  };
  const cloud = factory(config.url, config.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: authStorageKey,
      storage: authStorage
    }
  });
  const recordsKey = 'funeral-case-records-v1';
  const companyRecordsKey = companyId => `${recordsKey}:company:${companyId}`;
  const deletedCasesKey = companyId => `funeral-case-deleted-v2:company:${companyId}`;
  const unscopedBackupKey = userId => `${recordsKey}:unscoped-backup:${userId}`;
  const relocationRecordsKey = 'relocation-case-records-v1';
  const relocationCompanyRecordsKey = companyId => `${relocationRecordsKey}:company:${companyId}`;
  const relocationUnscopedBackupKey = userId => `${relocationRecordsKey}:unscoped-backup:${userId}`;
  const relocationMigrationKey = companyId => `${relocationRecordsKey}:cloud-migrated:${companyId}`;
  const relocationCorruptBackupKey = `${relocationRecordsKey}:corrupt-backup`;
  const relocationLastKnownGoodKey = `${relocationRecordsKey}:last-known-good`;
  let activeCompanyId = '';
  let activeUser = null;
  let activeRole = '';
  let activeReadOnly = false;
  let syncPromise = null;
  let relocationSyncPromise = null;
  let sessionInitializationId = 0;
  let sessionState = 'idle';
  let lastRefreshAt = 0;
  let refreshInProgress = false;
  const refreshIntervalMs = 60_000;
  const passwordResetMode = 'reset-password';
  let passwordRecoveryActive =
    new URLSearchParams(window.location.search).get('mode') === passwordResetMode;
  const passwordResetRedirectUrl = (() => {
    if (window.location.protocol === 'file:') {
      return 'https://0970104119.netlify.app/?mode=reset-password';
    }
    const redirectUrl = new URL(window.location.href);
    redirectUrl.search = '';
    redirectUrl.hash = '';
    redirectUrl.searchParams.set('mode', passwordResetMode);
    return redirectUrl.toString();
  })();

  const readRecordsFromKey = key => {
    try {
      const records = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(records) ? records : [];
    } catch {
      return [];
    }
  };

  const readDisplayRecords = () => readRecordsFromKey(recordsKey);
  const readLocalRecords = () =>
    activeCompanyId ? readRecordsFromKey(companyRecordsKey(activeCompanyId)) : [];
  const writeDisplayRecords = records => {
    localStorage.setItem(recordsKey, JSON.stringify(records));
  };
  const writeCompanyLocalRecords = records => {
    if (!activeCompanyId) return;
    localStorage.setItem(companyRecordsKey(activeCompanyId), JSON.stringify(records));
  };
  const writeLocalRecords = records => {
    writeCompanyLocalRecords(records);
    writeDisplayRecords(records);
  };

  const parseRelocationRecords = key => {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') return { records: [], raw, corrupt: false };
    try {
      const records = JSON.parse(raw);
      if (!Array.isArray(records)) throw new Error('資料格式不是案件清單');
      return { records, raw, corrupt: false };
    } catch (error) {
      if (localStorage.getItem(relocationCorruptBackupKey) === null) {
        localStorage.setItem(relocationCorruptBackupKey, raw);
      }
      console.error('遷葬案件本機資料損壞，已保留原始備份。', error);
      return { records: [], raw, corrupt: true, error };
    }
  };

  const readRelocationDisplayState = () => parseRelocationRecords(relocationRecordsKey);
  const readRelocationCompanyState = () => activeCompanyId
    ? parseRelocationRecords(relocationCompanyRecordsKey(activeCompanyId))
    : { records: [], raw: null, corrupt: false };
  const writeRelocationDisplayRecords = records => {
    const current = localStorage.getItem(relocationRecordsKey);
    if (current !== null) {
      try {
        if (Array.isArray(JSON.parse(current))) {
          localStorage.setItem(relocationLastKnownGoodKey, current);
        }
      } catch {
        // 損壞的原始內容已由 parseRelocationRecords 另存，不覆蓋最後一份正常快照。
      }
    }
    localStorage.setItem(relocationRecordsKey, JSON.stringify(records));
  };
  const writeRelocationCompanyRecords = records => {
    if (!activeCompanyId) return;
    localStorage.setItem(relocationCompanyRecordsKey(activeCompanyId), JSON.stringify(records));
  };
  const writeRelocationLocalRecords = records => {
    writeRelocationCompanyRecords(records);
    writeRelocationDisplayRecords(records);
  };

  const backupUnscopedRelocationRecords = () => {
    if (!activeUser) return;
    const raw = localStorage.getItem(relocationRecordsKey);
    if (raw === null) return;
    const backupKey = relocationUnscopedBackupKey(activeUser.id);
    if (localStorage.getItem(backupKey) === null) localStorage.setItem(backupKey, raw);
  };
  const backupUnscopedRecords = () => {
    if (!activeUser) return;
    const backupKey = unscopedBackupKey(activeUser.id);
    if (localStorage.getItem(backupKey) !== null) return;
    const records = readDisplayRecords();
    if (records.length) localStorage.setItem(backupKey, JSON.stringify(records));
  };

  const readDeletedCaseNumbers = () => {
    if (!activeCompanyId) return new Set();
    try {
      const rows = JSON.parse(localStorage.getItem(deletedCasesKey(activeCompanyId)) || '[]');
      return new Set((Array.isArray(rows) ? rows : []).map(String).filter(Boolean));
    } catch {
      return new Set();
    }
  };

  const markCaseDeleted = caseNo => {
    const number = String(caseNo || '').trim();
    if (!number || !activeCompanyId) return;
    const rows = readDeletedCaseNumbers();
    rows.add(number);
    localStorage.setItem(deletedCasesKey(activeCompanyId), JSON.stringify([...rows]));
  };

  const clearDeletedCase = caseNo => {
    const number = String(caseNo || '').trim();
    if (!number || !activeCompanyId) return;
    try {
      const rows = readDeletedCaseNumbers();
      rows.delete(number);
      localStorage.setItem(deletedCasesKey(activeCompanyId), JSON.stringify([...rows]));
    } catch {
      // 無法讀取本機標記時，不影響雲端資料。
    }
  };

  const deleteCloudCase = async caseNo => {
    const number = String(caseNo || '').trim();
    if (!number) return;
    if (activeReadOnly) throw new Error('此帳號僅可瀏覽，不能刪除案件。');
    // 先留下本機刪除標記；即使網路暫時失敗，也不會在重新整理後把案件又帶回來。
    if (!activeCompanyId) {
      const rows = readDisplayRecords().filter(record =>
        String(record?.fields?.case_no || '').trim() !== number
      );
      writeDisplayRecords(rows);
      return;
    }
    const rows = readDisplayRecords().filter(record =>
      String(record?.fields?.case_no || '').trim() !== number
    );
    writeLocalRecords(rows);
    markCaseDeleted(number);
    const { error } = await cloud
      .from('cases')
      .delete()
      .eq('company_id', activeCompanyId)
      .eq('case_no', number);
    if (error) throw error;
    // 保留刪除標記，避免瀏覽器快取或延遲回應把已刪案件重新帶回。
    // 若日後以相同案號新建案件，儲存時才會清除這個標記。
  };

  const showStatus = (message, isError = false) => {
    const status = document.getElementById('status');
    if (!status) return;
    status.textContent = message;
    status.style.background = isError ? '#9f2d2d' : '#163f3b';
    status.classList.add('show');
    window.setTimeout(() => status.classList.remove('show'), 2800);
  };

  const normalizeDate = value => String(value || '').trim().replaceAll('/', '-');
  const createAuthUi = () => {
    const overlay = document.createElement('div');
    overlay.className = 'cloud-auth-overlay';
    overlay.innerHTML = `
      <section class="cloud-auth-card" role="dialog" aria-modal="true" aria-labelledby="cloudAuthTitle">
        <div class="cloud-auth-brand">禮儀案件管理</div>
        <h1 id="cloudAuthTitle">登入雲端系統</h1>
        <p>登入後可在不同電腦與手機查看同一公司的案件。</p>
        <form id="cloudAuthForm" class="cloud-auth-form cloud-auth-form-active">
          <label>公司名稱
            <input name="company_name" autocomplete="organization" placeholder="第一次註冊時填寫">
          </label>
          <label>公司開通序號
            <input name="trial_code" autocomplete="one-time-code" placeholder="新公司註冊時必填">
          </label>
          <label>員工邀請碼
            <input name="invite_code" autocomplete="one-time-code" placeholder="員工註冊時才需要填寫">
          </label>
          <label>電子信箱
            <input name="email" type="email" autocomplete="email" required>
          </label>
          <label>密碼
            <input name="password" type="password" autocomplete="current-password" minlength="8" required>
          </label>
          <div class="cloud-auth-options">
            <label class="cloud-auth-remember">
              <input name="remember_me" type="checkbox">
              <span>永久記住我</span>
            </label>
            <button class="cloud-auth-link" type="button" data-auth-action="forgot-password">忘記密碼？</button>
          </div>
          <div class="cloud-auth-error" aria-live="polite"></div>
          <button class="cloud-auth-primary" type="submit">登入</button>
          <button class="cloud-auth-secondary" type="button" data-auth-action="signup">建立帳號</button>
        </form>
        <form id="cloudRecoveryForm" class="cloud-auth-form" hidden>
          <label>註冊電子信箱
            <input name="recovery_email" type="email" autocomplete="email" required>
          </label>
          <div class="cloud-auth-error" aria-live="polite"></div>
          <button class="cloud-auth-primary" type="submit">寄送重設郵件</button>
          <button class="cloud-auth-secondary" type="button" data-auth-action="back-login">返回登入</button>
        </form>
        <form id="cloudPasswordUpdateForm" class="cloud-auth-form" hidden>
          <label>新密碼
            <input name="new_password" type="password" autocomplete="new-password" minlength="8" required>
          </label>
          <label>再次輸入新密碼
            <input name="confirm_password" type="password" autocomplete="new-password" minlength="8" required>
          </label>
          <div class="cloud-auth-error" aria-live="polite"></div>
          <button class="cloud-auth-primary" type="submit">更新密碼</button>
        </form>
      </section>
    `;
    document.body.append(overlay);

    const title = overlay.querySelector('#cloudAuthTitle');
    const introduction = overlay.querySelector('.cloud-auth-card > p');
    const form = overlay.querySelector('#cloudAuthForm');
    const recoveryForm = overlay.querySelector('#cloudRecoveryForm');
    const passwordUpdateForm = overlay.querySelector('#cloudPasswordUpdateForm');
    const errorBox = form.querySelector('.cloud-auth-error');
    const recoveryMessage = recoveryForm.querySelector('.cloud-auth-error');
    const passwordUpdateMessage = passwordUpdateForm.querySelector('.cloud-auth-error');
    const loginButton = form.querySelector('.cloud-auth-primary');
    const signupButton = form.querySelector('[data-auth-action="signup"]');
    const forgotPasswordButton = form.querySelector('[data-auth-action="forgot-password"]');
    const recoveryButton = recoveryForm.querySelector('.cloud-auth-primary');
    const passwordUpdateButton = passwordUpdateForm.querySelector('.cloud-auth-primary');
    const authForms = [
      { mode: 'login', element: form },
      { mode: 'recovery', element: recoveryForm },
      { mode: 'password-update', element: passwordUpdateForm }
    ];
    let recoveryCooldownTimer = 0;

    const credentials = () => ({
      companyName: form.elements.company_name.value.trim(),
      trialCode: form.elements.trial_code.value.trim(),
      inviteCode: form.elements.invite_code.value.trim(),
      email: form.elements.email.value.trim(),
      password: form.elements.password.value,
      rememberMe: form.elements.remember_me.checked
    });
    const setMessage = (element, text, isSuccess = false) => {
      element.textContent = text;
      element.classList.toggle('success', isSuccess);
    };
    const showMode = (mode, message = '', isSuccess = false) => {
      authForms.forEach(({ mode: formMode, element }) => {
        const isActive = formMode === mode;
        element.hidden = !isActive;
        element.classList.toggle('cloud-auth-form-active', isActive);
        element.setAttribute('aria-hidden', String(!isActive));
      });
      setMessage(errorBox, '', false);
      setMessage(recoveryMessage, '', false);
      setMessage(passwordUpdateMessage, '', false);
      if (mode === 'recovery') {
        title.textContent = '忘記密碼';
        introduction.textContent = '輸入註冊信箱，我們會寄送一次性的密碼重設連結。';
        recoveryForm.elements.recovery_email.value = form.elements.email.value.trim();
        setMessage(recoveryMessage, message, isSuccess);
      } else if (mode === 'password-update') {
        title.textContent = '設定新密碼';
        introduction.textContent = '驗證已完成，請輸入至少 8 個字元的新密碼。';
        passwordUpdateForm.reset();
        setMessage(passwordUpdateMessage, message, isSuccess);
      } else {
        title.textContent = '登入雲端系統';
        introduction.textContent = '登入後可在不同電腦與手機查看同一公司的案件。';
        setMessage(errorBox, message, isSuccess);
      }
      overlay.classList.remove('cloud-auth-hidden');
    };
    const setBusy = busy => {
      loginButton.disabled = busy;
      signupButton.disabled = busy;
      forgotPasswordButton.disabled = busy;
      loginButton.textContent = busy ? '處理中…' : '登入';
    };

    form.addEventListener('submit', async event => {
      event.preventDefault();
      errorBox.textContent = '';
      const { email, password, rememberMe } = credentials();
      setRememberSession(rememberMe);
      setBusy(true);
      const { error } = await cloud.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) {
        setRememberSession(false);
        errorBox.textContent = `登入失敗：${error.message}`;
      }
    });

    signupButton.addEventListener('click', async () => {
      errorBox.textContent = '';
      const { companyName, trialCode, inviteCode, email, password, rememberMe } = credentials();
      if (!inviteCode && (!companyName || !trialCode)) {
        errorBox.textContent = '新公司註冊請填公司名稱與開通序號；員工註冊請填邀請碼。';
        return;
      }
      if (!email || password.length < 8) {
        errorBox.textContent = '請填寫電子信箱，密碼至少需要 8 個字元。';
        return;
      }
      setRememberSession(rememberMe);
      setBusy(true);
      const { data, error } = await cloud.auth.signUp({
        email,
        password,
        options: {
          data: {
            company_name: companyName,
            trial_code: trialCode,
            invite_code: inviteCode
          }
        }
      });
      setBusy(false);
      if (error) {
        setRememberSession(false);
        errorBox.textContent = `註冊失敗：${error.message}`;
      } else if (!data.session) {
        setRememberSession(false);
        errorBox.textContent = '帳號已建立，請先到信箱完成驗證，再回來登入。';
      }
    });

    forgotPasswordButton.addEventListener('click', () => showMode('recovery'));
    recoveryForm.querySelector('[data-auth-action="back-login"]').addEventListener('click', () => {
      showMode('login');
    });
    recoveryForm.addEventListener('submit', async event => {
      event.preventDefault();
      const email = recoveryForm.elements.recovery_email.value.trim();
      if (!email) {
        setMessage(recoveryMessage, '請輸入註冊電子信箱。');
        return;
      }
      setMessage(recoveryMessage, '');
      recoveryButton.disabled = true;
      recoveryButton.textContent = '寄送中…';
      const { error } = await cloud.auth.resetPasswordForEmail(email, {
        redirectTo: passwordResetRedirectUrl
      });
      if (error) {
        const isRateLimited = /rate limit|too many/i.test(error.message || '');
        setMessage(
          recoveryMessage,
          isRateLimited ? '寄送次數過多，請稍後再試。' : '目前無法寄送重設郵件，請稍後再試。'
        );
        recoveryButton.disabled = false;
        recoveryButton.textContent = '寄送重設郵件';
        return;
      }
      setMessage(
        recoveryMessage,
        '若此信箱已註冊，將會收到密碼重設郵件。請檢查收件匣與垃圾郵件。',
        true
      );
      let remainingSeconds = 60;
      window.clearInterval(recoveryCooldownTimer);
      recoveryButton.textContent = `請稍候（${remainingSeconds}）`;
      recoveryCooldownTimer = window.setInterval(() => {
        remainingSeconds -= 1;
        recoveryButton.textContent = remainingSeconds > 0
          ? `請稍候（${remainingSeconds}）`
          : '重新寄送';
        if (remainingSeconds <= 0) {
          window.clearInterval(recoveryCooldownTimer);
          recoveryButton.disabled = false;
        }
      }, 1000);
    });
    passwordUpdateForm.addEventListener('submit', async event => {
      event.preventDefault();
      const password = passwordUpdateForm.elements.new_password.value;
      const confirmation = passwordUpdateForm.elements.confirm_password.value;
      if (password.length < 8) {
        setMessage(passwordUpdateMessage, '新密碼至少需要 8 個字元。');
        return;
      }
      if (password !== confirmation) {
        setMessage(passwordUpdateMessage, '兩次輸入的密碼不一致。');
        return;
      }
      setMessage(passwordUpdateMessage, '');
      passwordUpdateButton.disabled = true;
      passwordUpdateButton.textContent = '更新中…';
      const { error } = await cloud.auth.updateUser({ password });
      if (error) {
        setMessage(passwordUpdateMessage, `密碼更新失敗：${error.message}`);
        passwordUpdateButton.disabled = false;
        passwordUpdateButton.textContent = '更新密碼';
        return;
      }
      passwordRecoveryActive = false;
      window.history.replaceState({}, document.title, window.location.pathname);
      await cloud.auth.signOut();
      showMode('login', '密碼已更新，請使用新密碼登入。', true);
      passwordUpdateButton.disabled = false;
      passwordUpdateButton.textContent = '更新密碼';
    });
    if (passwordRecoveryActive) showMode('password-update');
    return {
      overlay,
      showLogin: (message = '', isSuccess = false) => showMode('login', message, isSuccess),
      showPasswordUpdate: (message = '') => showMode('password-update', message)
    };
  };

  const authUi = createAuthUi();
  const authOverlay = authUi.overlay;

  const createAccountUi = () => {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar || document.querySelector('.cloud-account')) return;
    const panel = document.createElement('div');
    panel.className = 'cloud-account';
    panel.innerHTML = `
      <span class="cloud-dot"></span>
      <span class="cloud-account-email"></span>
      <span class="cloud-account-role"></span>
      <button type="button">登出</button>
    `;
    panel.querySelector('button').addEventListener('click', () => cloud.auth.signOut());
    sidebar.append(panel);
  };

  const missingMembership = '找不到公司資料。若帳號在資料表建立前就已存在，請建立新的登入帳號。';
  const companyForUser = async userId => {
    const { data, error } = await cloud
      .from('company_members')
      .select('company_id, role, read_only')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  };

  const rowFromRecord = record => ({
    company_id: activeCompanyId,
    case_no: String(record?.fields?.case_no || '').trim(),
    case_name: String(record?.fields?.case_name || '').trim() || '未命名案件',
    death_date: normalizeDate(record?.fields?.death_date) || null,
    funeral_date: normalizeDate(record?.fields?.funeral_date) || null,
    payload: record
  });

  const upsertRecords = async records => {
    if (activeReadOnly) throw new Error('此帳號僅可瀏覽，不能新增或修改案件。');
    const rows = records
      .filter(record => String(record?.fields?.case_no || '').trim())
      .map(rowFromRecord);
    if (!rows.length) return;
    const { error } = await cloud
      .from('cases')
      .upsert(rows, { onConflict: 'company_id,case_no' });
    if (error) throw error;
    rows.forEach(row => clearDeletedCase(row.case_no));
  };

  const relocationRowFromRecord = record => ({
    company_id: activeCompanyId,
    case_no: String(record?.fields?.relocation_case_no || '').trim(),
    case_name: String(record?.fields?.relocation_case_name || '').trim() || '未命名案件',
    relocation_date: normalizeDate(record?.fields?.relocation_date) || null,
    payload: record,
    updated_by: activeUser?.id || null,
    deleted_at: null,
    deleted_by: null
  });

  const fetchRelocationCloudRows = async () => {
    const { data, error } = await cloud
      .from('relocation_cases')
      .select('case_no, payload, updated_at')
      .eq('company_id', activeCompanyId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return data || [];
  };

  const upsertRelocationRecords = async records => {
    if (activeReadOnly) throw new Error('此帳號僅可瀏覽，不能新增或修改遷葬案件。');
    const rows = records
      .filter(record => String(record?.fields?.relocation_case_no || '').trim())
      .map(relocationRowFromRecord);
    if (!rows.length) return;
    const { error } = await cloud
      .from('relocation_cases')
      .upsert(rows, { onConflict: 'company_id,case_no' });
    if (error) throw error;
  };

  const notifyRelocationCloudSynced = records => {
    window.dispatchEvent(new CustomEvent('relocation:cloud-synced', {
      detail: { companyId: activeCompanyId, records: records.length }
    }));
  };

  const loadAndMergeRelocationCloud = async () => {
    if (!activeCompanyId) return { ok: false, error: new Error('尚未取得公司資料。') };
    if (relocationSyncPromise) return relocationSyncPromise;
    const sessionId = sessionInitializationId;
    relocationSyncPromise = (async () => {
      try {
        const displayState = readRelocationDisplayState();
        const companyState = readRelocationCompanyState();
        const migrationDone = localStorage.getItem(relocationMigrationKey(activeCompanyId)) === 'true';
        let cloudRows = await fetchRelocationCloudRows();
        if (sessionId !== sessionInitializationId) return;

        if (!activeReadOnly && !migrationDone && !displayState.corrupt) {
          const cloudUpdatedByCaseNo = new Map(cloudRows.map(row => [
            String(row.case_no),
            Date.parse(row.updated_at || '') || 0
          ]));
          const localCandidates = displayState.records.filter(record => {
            const caseNo = String(record?.fields?.relocation_case_no || '').trim();
            if (!caseNo) return false;
            const cloudUpdatedAt = cloudUpdatedByCaseNo.get(caseNo) || 0;
            const localUpdatedAt = Date.parse(record?.updatedAt || '') || 0;
            return !cloudUpdatedAt || localUpdatedAt > cloudUpdatedAt;
          });
          if (localCandidates.length) {
            await upsertRelocationRecords(localCandidates);
            if (sessionId !== sessionInitializationId) return;
            cloudRows = await fetchRelocationCloudRows();
            if (sessionId !== sessionInitializationId) return;
          }
          localStorage.setItem(relocationMigrationKey(activeCompanyId), 'true');
        }

        const records = cloudRows.map(row => row.payload).filter(Boolean);
        if (records.length || (!displayState.corrupt && !companyState.corrupt)) {
          writeRelocationLocalRecords(records);
        }
        notifyRelocationCloudSynced(records);
        if (displayState.corrupt) {
          showStatus('偵測到損壞的遷葬本機資料；原始內容已備份，雲端資料仍可正常使用。', true);
        }
        return { ok: true, records: records.length, localCorrupt: displayState.corrupt };
      } catch (error) {
        if (sessionId !== sessionInitializationId) return;
        console.error('遷葬案件 Supabase 同步失敗', error);
        const cachedState = readRelocationCompanyState();
        if (!cachedState.corrupt && cachedState.records.length) {
          writeRelocationDisplayRecords(cachedState.records);
          notifyRelocationCloudSynced(cachedState.records);
        }
        return { ok: false, error };
      } finally {
        if (sessionId === sessionInitializationId) relocationSyncPromise = null;
      }
    })();
    return relocationSyncPromise;
  };

  const saveRelocationCloudCase = async (record, previousCaseNo = '') => {
    if (!activeCompanyId) throw new Error('尚未連上公司雲端資料，請重新整理後再試。');
    if (activeReadOnly) throw new Error('此帳號僅可瀏覽，不能儲存遷葬案件。');
    const currentCaseNo = String(record?.fields?.relocation_case_no || '').trim();
    if (!currentCaseNo) throw new Error('請輸入遷葬案件案號。');
    await upsertRelocationRecords([record]);

    const oldCaseNo = String(previousCaseNo || '').trim();
    if (oldCaseNo && oldCaseNo !== currentCaseNo) {
      const timestamp = new Date().toISOString();
      const { error } = await cloud
        .from('relocation_cases')
        .update({
          deleted_at: timestamp,
          deleted_by: activeUser?.id || null,
          updated_by: activeUser?.id || null
        })
        .eq('company_id', activeCompanyId)
        .eq('case_no', oldCaseNo)
        .is('deleted_at', null);
      if (error) throw error;
    }

    const records = (await fetchRelocationCloudRows()).map(row => row.payload).filter(Boolean);
    writeRelocationLocalRecords(records);
    notifyRelocationCloudSynced(records);
    return record;
  };

  const deleteRelocationCloudCase = async caseNo => {
    const number = String(caseNo || '').trim();
    if (!number) throw new Error('找不到遷葬案件案號。');
    if (!activeCompanyId) throw new Error('尚未連上公司雲端資料，請重新整理後再試。');
    if (activeReadOnly) throw new Error('此帳號僅可瀏覽，不能刪除遷葬案件。');
    const timestamp = new Date().toISOString();
    const { data, error } = await cloud
      .from('relocation_cases')
      .update({
        deleted_at: timestamp,
        deleted_by: activeUser?.id || null,
        updated_by: activeUser?.id || null
      })
      .eq('company_id', activeCompanyId)
      .eq('case_no', number)
      .is('deleted_at', null)
      .select('case_no');
    if (error) throw error;
    if (!data?.length) throw new Error('找不到可刪除的遷葬案件。');
    const records = (await fetchRelocationCloudRows()).map(row => row.payload).filter(Boolean);
    writeRelocationLocalRecords(records);
    notifyRelocationCloudSynced(records);
  };

  const loadAndMergeCloud = async ({ silent = false } = {}) => {
    if (!activeCompanyId) {
      return { ok: false, error: new Error('尚未取得公司資料。') };
    }
    if (syncPromise) return syncPromise;
    const sessionId = sessionInitializationId;
    syncPromise = (async () => {
      try {
        let syncedRecords = [];
        if (activeReadOnly) {
          const { data: readOnlyRows, error: readOnlyError } = await cloud
            .from('cases')
            .select('case_no, payload, updated_at')
            .eq('company_id', activeCompanyId)
            .order('updated_at', { ascending: false });
          if (sessionId !== sessionInitializationId) return;
          if (readOnlyError) throw readOnlyError;
          syncedRecords = (readOnlyRows || []).map(row => row.payload).filter(Boolean);
          writeLocalRecords(syncedRecords);
          window.dispatchEvent(new CustomEvent('funeral:cloud-synced', {
            detail: { companyId: activeCompanyId, records: syncedRecords.length }
          }));
          if (!silent) showStatus('唯讀案件已從雲端載入');
          return { ok: true, records: syncedRecords.length };
        }
        const deleted = readDeletedCaseNumbers();
        await Promise.all([...deleted].map(async caseNo => {
          try { await deleteCloudCase(caseNo); }
          catch (error) { console.warn('案件雲端刪除將於下次同步重試', caseNo, error); }
        }));
        if (sessionId !== sessionInitializationId) return;
        const { data: cloudRows, error } = await cloud
          .from('cases')
          .select('case_no, payload, updated_at')
          .eq('company_id', activeCompanyId)
          .order('updated_at', { ascending: false });
        if (sessionId !== sessionInitializationId) return;
        if (error) throw error;
        syncedRecords = (cloudRows || [])
          .filter(row => !deleted.has(String(row.case_no)))
          .map(row => row.payload)
          .filter(Boolean);
        writeLocalRecords(syncedRecords);
        // script.js 會在收到此事件後立刻重繪案件列表、月份目錄與到期總覽。
        // 不能只依賴下次重新整理，否則第一次在另一台電腦開啟時仍會停在舊快取。
        window.dispatchEvent(new CustomEvent('funeral:cloud-synced', {
          detail: { companyId: activeCompanyId, records: syncedRecords.length }
        }));
        if (!silent) showStatus('雲端資料同步完成');
        return { ok: true, records: syncedRecords.length };
      } catch (error) {
        if (sessionId !== sessionInitializationId) return;
        console.error('Supabase 同步失敗', error);
        const cachedRecords = readLocalRecords();
        if (cachedRecords.length) writeDisplayRecords(cachedRecords);
        showStatus(`雲端同步失敗：${error.message}`, true);
        return { ok: false, error };
      } finally {
        if (sessionId === sessionInitializationId) syncPromise = null;
      }
    })();
    return syncPromise;
  };

  const syncLatestLocalRecord = async () => {
    if (!activeCompanyId || activeReadOnly) return;
    const records = readDisplayRecords();
    writeCompanyLocalRecords(records);
    const draft = (() => {
      try { return JSON.parse(localStorage.getItem('funeral-case-draft-v1') || 'null'); }
      catch { return null; }
    })();
    const number = String(draft?.fields?.case_no || '').trim();
    const record = records.find(item =>
      String(item?.fields?.case_no || '').trim() === number
    );
    if (!record) return;
    try {
      await upsertRecords([record]);
      showStatus(`案件 ${number} 已同步到雲端`);
    } catch (error) {
      console.error('案件雲端儲存失敗', error);
      showStatus(`本機已儲存，雲端同步失敗：${error.message}`, true);
    }
  };

  let latestRecordSyncTimer = 0;
  const queueLatestLocalRecordSync = () => {
    window.clearTimeout(latestRecordSyncTimer);
    latestRecordSyncTimer = window.setTimeout(syncLatestLocalRecord, 80);
  };

  const roleLabels = {
    owner: '老闆',
    admin: '管理員',
    staff: '員工'
  };

  const escapeHtml = value => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const showCloudManagementView = (button, view, render) => {
    window.__closeAllAppViews();
    document.querySelector('.top')?.style.setProperty('display', 'none');
    view.classList.add('active');
    document.querySelectorAll('.sidebar .nav > button')
      .forEach(item => item.classList.toggle('active', item === button));
    render();
  };

  const createLineManagementUi = () => {
    if (!['owner', 'admin'].includes(activeRole)) return;
    const nav = document.querySelector('.sidebar .nav');
    const main = document.querySelector('.main');
    if (!nav || !main) return;

    let button = nav.querySelector('[data-cloud-line-management]');
    let view = main.querySelector('.cloud-line-management');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.cloudLineManagement = 'true';
      button.textContent = 'LINE　自動下單';
      nav.append(button);
    }
    if (!view) {
      view = document.createElement('section');
      view.className = 'cloud-line-management';
      view.innerHTML = `
        <header class="cloud-staff-header">
          <div>
            <h1>LINE 官方帳號自動下單</h1>
            <p>先將官方帳號加入指定群組，再用一次性綁定碼連接公司。</p>
          </div>
          <button type="button" class="btn" data-line-refresh>重新整理</button>
        </header>
        <section class="cloud-staff-panel cloud-line-guide">
          <h2>群組綁定</h2>
          <ol>
            <li>確認 LINE 官方帳號已開啟「允許加入群組」，並把官方帳號加入要接單的群組。</li>
            <li>按「產生綁定碼」，再於 30 分鐘內到該 LINE 群組輸入顯示的完整指令。</li>
            <li>官方帳號回覆「綁定成功」後，回來按重新整理。</li>
          </ol>
          <button type="button" class="btn primary" data-line-create-code>產生綁定碼</button>
          <div class="cloud-line-code" hidden>
            <span>請在 LINE 群組輸入：</span>
            <strong></strong>
            <button type="button" class="btn" data-line-copy-code>複製指令</button>
          </div>
        </section>
        <div class="cloud-staff-message cloud-line-message" aria-live="polite"></div>
        <section class="cloud-staff-panel">
          <h2>已綁定群組</h2>
          <div class="cloud-line-group-list"></div>
        </section>
        <section class="cloud-staff-panel">
          <div class="cloud-line-log-heading">
            <h2>最近傳送記錄</h2>
            <div class="cloud-line-log-actions">
              <label><input type="checkbox" data-line-log-select-all> 全選</label>
              <button type="button" class="btn cloud-member-remove" data-line-log-delete disabled>刪除勾選記錄</button>
            </div>
          </div>
          <div class="cloud-line-log-list"></div>
        </section>
      `;
      main.append(view);
    }

    if (!document.getElementById('cloud-line-management-style')) {
      const style = document.createElement('style');
      style.id = 'cloud-line-management-style';
      style.textContent = `
        .cloud-line-management{display:none}
        .cloud-line-management.active{display:block}
        .cloud-line-guide ol{margin:8px 0 18px;padding-left:24px;line-height:1.8;color:#475569}
        .cloud-line-code{margin-top:16px;padding:16px;border-radius:10px;background:#e8f5f1;align-items:center;gap:12px;flex-wrap:wrap}
        .cloud-line-code:not([hidden]){display:flex}
        .cloud-line-code strong{font-size:22px;letter-spacing:.08em;color:#115d54}
        .cloud-line-group-row,.cloud-line-log-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--line)}
        .cloud-line-group-row:first-child,.cloud-line-log-row:first-child{border-top:0}
        .cloud-line-group-row span,.cloud-line-log-row span{display:block;color:var(--muted);font-size:13px;margin-top:3px}
        .cloud-line-log-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .cloud-line-log-heading h2{margin:0}
        .cloud-line-log-actions{display:flex;align-items:center;gap:10px}
        .cloud-line-log-actions label{display:flex;align-items:center;gap:6px;white-space:nowrap}
        .cloud-line-log-actions input,.cloud-line-log-select{width:18px;height:18px;margin:0;accent-color:#147d70}
        .cloud-line-log-row{grid-template-columns:auto minmax(0,1fr) auto}
        .cloud-line-status-sent{color:#197a6e;font-weight:800}
        .cloud-line-status-failed{color:#b91c1c;font-weight:800}
        @media(max-width:560px){
          .cloud-line-log-heading{align-items:flex-start;flex-direction:column}
          .cloud-line-log-actions{width:100%;justify-content:space-between}
          .cloud-line-group-row{grid-template-columns:1fr}
          .cloud-line-log-row{grid-template-columns:auto minmax(0,1fr);align-items:start}
          .cloud-line-log-row> b{grid-column:2}
          .cloud-line-group-row .btn{width:100%}
        }
      `;
      document.head.append(style);
    }

    const message = view.querySelector('.cloud-line-message');
    const groupList = view.querySelector('.cloud-line-group-list');
    const logList = view.querySelector('.cloud-line-log-list');
    const codeBox = view.querySelector('.cloud-line-code');
    const codeText = codeBox.querySelector('strong');
    const logSelectAll = view.querySelector('[data-line-log-select-all]');
    const deleteLogButton = view.querySelector('[data-line-log-delete]');
    const setMessage = (text, isError = false) => {
      message.textContent = text;
      message.classList.toggle('error', isError);
    };
    const syncLogSelectionUi = () => {
      const checkboxes = [...logList.querySelectorAll('[data-line-log-select]')];
      const selectedCount = checkboxes.filter(checkbox => checkbox.checked).length;
      logSelectAll.checked = checkboxes.length > 0 && selectedCount === checkboxes.length;
      logSelectAll.indeterminate = selectedCount > 0 && selectedCount < checkboxes.length;
      logSelectAll.disabled = checkboxes.length === 0;
      deleteLogButton.disabled = selectedCount === 0;
      deleteLogButton.textContent = selectedCount
        ? `刪除勾選記錄（${selectedCount}）`
        : '刪除勾選記錄';
    };

    const renderLineManagement = async () => {
      setMessage('載入中…');
      const [{ data: groups, error: groupError }, { data: logs, error: logError }] =
        await Promise.all([
          cloud
            .from('line_groups')
            .select('id, group_name, active, bound_at')
            .eq('company_id', activeCompanyId)
            .order('bound_at', { ascending: false }),
          cloud
            .from('line_order_logs')
            .select('id, case_no, case_name, status, error_message, sent_at')
            .eq('company_id', activeCompanyId)
            .order('sent_at', { ascending: false })
            .limit(20)
        ]);
      if (groupError || logError) {
        setMessage(`讀取失敗：${groupError?.message || logError?.message}`, true);
        return;
      }
      groupList.innerHTML = (groups || []).length ? '' : '<p class="cloud-staff-empty">尚未綁定任何 LINE 群組。</p>';
      (groups || []).forEach(group => {
        const row = document.createElement('div');
        row.className = 'cloud-line-group-row';
        row.innerHTML = `
          <div><strong>${escapeHtml(group.group_name || 'LINE 群組')}</strong>
            <span>${group.active ? '自動下單會傳送到此群組' : '已暫停傳送'}</span></div>
          <button type="button" class="btn ${group.active ? '' : 'primary'}"
            data-line-group-active="${escapeHtml(group.id)}"
            data-next-active="${group.active ? 'false' : 'true'}">${group.active ? '暫停' : '啟用'}</button>
          <button type="button" class="btn cloud-member-remove"
            data-line-group-remove="${escapeHtml(group.id)}">解除綁定</button>
        `;
        groupList.append(row);
      });
      logList.innerHTML = (logs || []).length ? '' : '<p class="cloud-staff-empty">尚無傳送紀錄。</p>';
      (logs || []).forEach(log => {
        const row = document.createElement('div');
        row.className = 'cloud-line-log-row';
        const sentAt = new Date(log.sent_at).toLocaleString('zh-TW');
        row.innerHTML = `
          <input type="checkbox" class="cloud-line-log-select"
            data-line-log-select="${escapeHtml(log.id)}"
            aria-label="選取案件 ${escapeHtml(log.case_no || '')} 的傳送記錄">
          <div><strong>${escapeHtml(log.case_no || '')}　${escapeHtml(log.case_name || '未命名案件')}</strong>
            <span>${escapeHtml(sentAt)}${log.error_message ? ` · ${escapeHtml(log.error_message)}` : ''}</span></div>
          <b class="${log.status === 'sent' ? 'cloud-line-status-sent' : 'cloud-line-status-failed'}">
            ${log.status === 'sent' ? '已送出' : '失敗'}
          </b>
        `;
        logList.append(row);
      });
      syncLogSelectionUi();
      setMessage('');
    };

    if (!view.dataset.bound) {
      view.dataset.bound = 'true';
      view.addEventListener('change', event => {
        if (event.target.matches('[data-line-log-select-all]')) {
          logList.querySelectorAll('[data-line-log-select]').forEach(checkbox => {
            checkbox.checked = event.target.checked;
          });
          syncLogSelectionUi();
          return;
        }
        if (event.target.matches('[data-line-log-select]')) syncLogSelectionUi();
      });
      view.addEventListener('click', async event => {
        const target = event.target.closest('button');
        if (!target) return;
        if (target.matches('[data-line-refresh]')) {
          await renderLineManagement();
          return;
        }
        if (target.matches('[data-line-create-code]')) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(6)))
            .map(number => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[number % 32])
            .join('');
          const { error } = await cloud.from('line_bind_codes').insert({
            company_id: activeCompanyId,
            code,
            created_by: activeUser.id
          });
          if (error) {
            setMessage(`綁定碼建立失敗：${error.message}`, true);
            return;
          }
          codeText.textContent = `綁定 ${code}`;
          codeBox.hidden = false;
          setMessage('綁定碼有效時間為 30 分鐘。');
          return;
        }
        if (target.matches('[data-line-copy-code]')) {
          await navigator.clipboard.writeText(codeText.textContent);
          setMessage('LINE 綁定指令已複製。');
          return;
        }
        if (target.matches('[data-line-log-delete]')) {
          const selectedIds = [...logList.querySelectorAll('[data-line-log-select]:checked')]
            .map(checkbox => checkbox.dataset.lineLogSelect)
            .filter(Boolean);
          if (!selectedIds.length) return;
          if (!window.confirm(`確定刪除勾選的 ${selectedIds.length} 筆傳送記錄？刪除後無法復原。`)) return;
          target.disabled = true;
          setMessage('正在刪除傳送記錄…');
          const { error } = await cloud
            .from('line_order_logs')
            .delete()
            .eq('company_id', activeCompanyId)
            .in('id', selectedIds);
          if (error) {
            setMessage(`刪除失敗：${error.message}`, true);
            syncLogSelectionUi();
          } else {
            await renderLineManagement();
            setMessage(`已刪除 ${selectedIds.length} 筆傳送記錄。`);
          }
          return;
        }
        if (target.dataset.lineGroupActive) {
          const { error } = await cloud
            .from('line_groups')
            .update({ active: target.dataset.nextActive === 'true', updated_at: new Date().toISOString() })
            .eq('company_id', activeCompanyId)
            .eq('id', target.dataset.lineGroupActive);
          if (error) setMessage(`更新失敗：${error.message}`, true);
          else await renderLineManagement();
          return;
        }
        if (target.dataset.lineGroupRemove) {
          if (!window.confirm('確定解除這個 LINE 群組的綁定？')) return;
          const { error } = await cloud
            .from('line_groups')
            .delete()
            .eq('company_id', activeCompanyId)
            .eq('id', target.dataset.lineGroupRemove);
          if (error) setMessage(`解除失敗：${error.message}`, true);
          else await renderLineManagement();
        }
      });
      button.addEventListener('click', () => {
        showCloudManagementView(button, view, renderLineManagement);
      });
    }
  };

  const createStaffManagementUi = () => {
    if (!['owner', 'admin'].includes(activeRole)) return;
    const nav = document.querySelector('.sidebar .nav');
    const main = document.querySelector('.main');
    if (!nav || !main) return;

    let button = nav.querySelector('[data-cloud-staff-management]');
    let view = main.querySelector('.cloud-staff-management');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.cloudStaffManagement = 'true';
      button.textContent = '♙　員工管理';
      nav.append(button);
    }
    if (!view) {
      view = document.createElement('section');
      view.className = 'cloud-staff-management';
      view.innerHTML = `
        <header class="cloud-staff-header">
          <div>
            <h1>員工帳號與權限</h1>
            <p>建立邀請碼後，員工使用指定 Email、邀請碼及自訂密碼註冊。</p>
          </div>
          <button type="button" class="btn" data-staff-refresh>重新整理</button>
        </header>
        <form class="cloud-staff-invite-form">
          <label>員工姓名
            <input name="display_name" required placeholder="例如：王小明">
          </label>
          <label>員工 Email
            <input name="email" type="email" required placeholder="name@example.com">
          </label>
          <label>角色
            <select name="role">
              <option value="staff">員工</option>
              <option value="admin">管理員</option>
            </select>
          </label>
          <label class="cloud-read-only-option">
            <input name="read_only" type="checkbox">
            <span>僅可瀏覽</span>
            <small>不可新增、修改、刪除、自動下單或匯出</small>
          </label>
          <button class="btn primary" type="submit">建立邀請碼</button>
        </form>
        <div class="cloud-staff-message" aria-live="polite"></div>
        ${activeRole === 'owner' ? `
        <section class="cloud-staff-panel cloud-google-config-panel">
          <h2>本公司 Google Cloud 專案</h2>
          <p class="cloud-google-config-help">每家公司使用自己的 Google Cloud 專案。Client Secret 會送到 Supabase 後端加密保存，儲存後不會再顯示。</p>
          <form class="cloud-google-config-form" autocomplete="off">
            <label>OAuth Client ID
              <input name="client_id" required placeholder="xxxxx.apps.googleusercontent.com" autocomplete="off">
            </label>
            <label>OAuth Client Secret
              <input name="client_secret" type="password" required placeholder="輸入公司專案的 Client Secret" autocomplete="new-password">
            </label>
            <button type="submit" class="btn primary">儲存 Google Cloud 設定</button>
          </form>
          <div class="cloud-google-redirect-row">
            <label>Google Cloud 已授權的重新導向 URI
              <input data-google-redirect-uri readonly value="載入中…">
            </label>
            <button type="button" class="btn" data-google-redirect-copy>複製網址</button>
          </div>
          <div class="cloud-google-config-status" aria-live="polite"></div>
        </section>` : ''}
        <section class="cloud-staff-panel">
          <h2>現有成員</h2>
          <div class="cloud-member-list"></div>
        </section>
        <section class="cloud-staff-panel">
          <h2>尚未使用的邀請碼</h2>
          <div class="cloud-invite-list"></div>
        </section>
      `;
      main.append(view);
    }

    const message = view.querySelector('.cloud-staff-message');
    const memberList = view.querySelector('.cloud-member-list');
    const inviteList = view.querySelector('.cloud-invite-list');
    const inviteForm = view.querySelector('.cloud-staff-invite-form');
    const googleConfigForm = view.querySelector('.cloud-google-config-form');
    const googleConfigStatus = view.querySelector('.cloud-google-config-status');
    const googleRedirectInput = view.querySelector('[data-google-redirect-uri]');

    const setMessage = (text, isError = false) => {
      message.textContent = text;
      message.classList.toggle('error', isError);
    };

    const setGoogleConfigMessage = (text, isError = false) => {
      if (!googleConfigStatus) return;
      googleConfigStatus.textContent = text;
      googleConfigStatus.classList.toggle('error', isError);
    };

    const renderGoogleConfigStatus = async () => {
      if (!googleConfigForm) return;
      setGoogleConfigMessage('正在檢查本公司的 Google Cloud 設定…');
      try {
        const result = await invokeGoogleCalendar({
          action: 'config_status',
          company_id: activeCompanyId
        });
        if (googleRedirectInput) googleRedirectInput.value = result.redirect_uri || '';
        googleConfigForm.dataset.configured = result.configured ? 'true' : 'false';
        googleConfigForm.dataset.legacy = result.legacy ? 'true' : 'false';
        if (result.connected && result.authorization_valid === false) {
          const connectionMessage = result.authorization_code === 'google_reconnect_required'
            ? 'Google 行事曆授權已失效。請回到功德法事排程按「加入GOOGLE日曆」重新授權。'
            : `Google 行事曆連線檢查失敗：${result.authorization_message || '請確認 Calendar API 已啟用。'}`;
          setGoogleConfigMessage(result.legacy
            ? `${connectionMessage}目前仍使用舊版共用設定，建議改用本公司的 Google Cloud 專案。`
            : connectionMessage, true);
        } else if (result.configured) {
          setGoogleConfigMessage(result.connected
            ? '已設定本公司的 Google Cloud 專案，且行事曆已完成授權。'
            : '已設定本公司的 Google Cloud 專案；請到功德法事排程按「加入GOOGLE日曆」完成授權。');
        } else if (result.legacy) {
          setGoogleConfigMessage('目前仍使用舊版共用設定。請填入本公司的 Client ID 與 Client Secret，改用獨立 Google Cloud 專案。');
        } else {
          setGoogleConfigMessage('尚未設定。請先在 Google Cloud 建立網頁應用程式憑證，再填入下方資料。');
        }
      } catch (error) {
        setGoogleConfigMessage(`Google Cloud 設定讀取失敗：${error.message}`, true);
      }
    };

    const renderStaffManagement = async () => {
      setMessage('載入中…');
      const [{ data: members, error: memberError }, { data: invites, error: inviteError }] =
        await Promise.all([
          cloud
            .from('company_members')
            .select('user_id, email, display_name, role, read_only, active, created_at')
            .eq('company_id', activeCompanyId)
            .order('created_at', { ascending: true }),
          cloud
            .from('company_invites')
            .select('id, email, display_name, role, read_only, expires_at, accepted_at')
            .eq('company_id', activeCompanyId)
            .is('accepted_at', null)
            .order('created_at', { ascending: false })
        ]);

      if (memberError || inviteError) {
        setMessage(
          `讀取失敗：${memberError?.message || inviteError?.message || '未知錯誤'}`,
          true
        );
        return;
      }

      memberList.innerHTML = '';
      (members || []).forEach(member => {
        const row = document.createElement('div');
        row.className = 'cloud-member-row';
        const isSelf = member.user_id === activeUser.id;
        const canEdit = !isSelf && member.role !== 'owner';
        const canSetReadOnly = canEdit && member.role === 'staff';
        row.innerHTML = `
          <div class="cloud-member-identity">
            <strong>${escapeHtml(member.display_name || member.email || '未命名')}</strong>
            <span>${escapeHtml(member.email || '')}</span>
          </div>
          <select data-member-role="${escapeHtml(member.user_id)}"
            ${canEdit ? '' : 'disabled'}>
            <option value="owner" ${member.role === 'owner' ? 'selected' : ''}>老闆</option>
            <option value="admin" ${member.role === 'admin' ? 'selected' : ''}>管理員</option>
            <option value="staff" ${member.role === 'staff' ? 'selected' : ''}>員工</option>
          </select>
          <label class="cloud-member-read-only">
            <input type="checkbox"
              data-member-read-only="${escapeHtml(member.user_id)}"
              ${member.read_only ? 'checked' : ''}
              ${canSetReadOnly ? '' : 'disabled'}>
            <span>僅可瀏覽</span>
          </label>
          <button type="button" class="btn ${member.active ? '' : 'primary'}"
            data-member-active="${escapeHtml(member.user_id)}"
            data-next-active="${member.active ? 'false' : 'true'}"
            ${canEdit ? '' : 'disabled'}>
            ${member.active ? '停用' : '啟用'}
          </button>
          <button type="button" class="btn cloud-member-remove"
            data-member-remove="${escapeHtml(member.user_id)}"
            ${canEdit ? '' : 'disabled'}>移除</button>
        `;
        memberList.append(row);
      });

      inviteList.innerHTML = '';
      if (!(invites || []).length) {
        inviteList.innerHTML = '<p class="cloud-staff-empty">目前沒有待使用的邀請碼。</p>';
      }
      (invites || []).forEach(invite => {
        const row = document.createElement('div');
        row.className = 'cloud-invite-row';
        row.innerHTML = `
          <div>
            <strong>${escapeHtml(invite.display_name || invite.email)}</strong>
            <span>${escapeHtml(invite.email)} · ${roleLabels[invite.role] || invite.role}${invite.read_only ? ' · 僅可瀏覽' : ''}</span>
          </div>
          <code>${escapeHtml(invite.id)}</code>
          <button type="button" class="btn" data-invite-copy="${escapeHtml(invite.id)}">複製</button>
          <button type="button" class="btn cloud-member-remove"
            data-invite-remove="${escapeHtml(invite.id)}">取消</button>
        `;
        inviteList.append(row);
      });
      setMessage('');
      await renderGoogleConfigStatus();
    };

    if (!view.dataset.bound) {
      view.dataset.bound = 'true';
      const inviteRole = inviteForm.elements.role;
      const inviteReadOnly = inviteForm.elements.read_only;
      const syncInviteReadOnly = () => {
        const isStaff = inviteRole.value === 'staff';
        inviteReadOnly.disabled = !isStaff;
        if (!isStaff) inviteReadOnly.checked = false;
      };
      inviteRole.addEventListener('change', syncInviteReadOnly);
      syncInviteReadOnly();

      googleConfigForm?.addEventListener('submit', async event => {
        event.preventDefault();
        if (googleConfigForm.dataset.configured === 'true'
          && !window.confirm('更新 Google Cloud 專案會清除目前的 Google 行事曆授權，需要重新授權。確定繼續？')) return;
        const values = new FormData(googleConfigForm);
        const clientId = String(values.get('client_id') || '').trim();
        const clientSecret = String(values.get('client_secret') || '').trim();
        setGoogleConfigMessage('正在加密並儲存本公司的 Google Cloud 設定…');
        try {
          const result = await invokeGoogleCalendar({
            action: 'save_config',
            company_id: activeCompanyId,
            client_id: clientId,
            client_secret: clientSecret
          });
          googleConfigForm.reset();
          if (googleRedirectInput) googleRedirectInput.value = result.redirect_uri || '';
          setGoogleConfigMessage('設定已安全儲存。下一步請到功德法事排程按「加入GOOGLE日曆」完成授權。');
          await renderGoogleConfigStatus();
        } catch (error) {
          setGoogleConfigMessage(`儲存失敗：${error.message}`, true);
        }
      });

      view.querySelector('[data-google-redirect-copy]')?.addEventListener('click', async () => {
        const value = String(googleRedirectInput?.value || '').trim();
        if (!value || value === '載入中…') return;
        await navigator.clipboard.writeText(value);
        setGoogleConfigMessage('重新導向 URI 已複製。');
      });

      inviteForm.addEventListener('submit', async event => {
        event.preventDefault();
        const values = new FormData(inviteForm);
        const email = String(values.get('email') || '').trim().toLowerCase();
        const displayName = String(values.get('display_name') || '').trim();
        const role = String(values.get('role') || 'staff');
        const readOnly = role === 'staff' && values.get('read_only') === 'on';
        setMessage('正在建立邀請碼…');
        const { data, error } = await cloud
          .from('company_invites')
          .insert({
            company_id: activeCompanyId,
            email,
            display_name: displayName,
            role,
            read_only: readOnly,
            created_by: activeUser.id
          })
          .select('id')
          .single();
        if (error) {
          setMessage(`建立失敗：${error.message}`, true);
          return;
        }
        inviteForm.reset();
        syncInviteReadOnly();
        setMessage(`邀請碼已建立：${data.id}`);
        await renderStaffManagement();
      });

      view.addEventListener('change', async event => {
        const readOnly = event.target.closest('[data-member-read-only]');
        if (readOnly) {
          const { error } = await cloud
            .from('company_members')
            .update({ read_only: readOnly.checked })
            .eq('company_id', activeCompanyId)
            .eq('user_id', readOnly.dataset.memberReadOnly);
          if (error) {
            readOnly.checked = !readOnly.checked;
            setMessage(`瀏覽權限更新失敗：${error.message}`, true);
          } else {
            setMessage(readOnly.checked ? '此員工已設為僅可瀏覽。' : '此員工已恢復編輯權限。');
          }
          return;
        }
        const select = event.target.closest('[data-member-role]');
        if (!select) return;
        const { error } = await cloud
          .from('company_members')
          .update({ role: select.value })
          .eq('company_id', activeCompanyId)
          .eq('user_id', select.dataset.memberRole);
        if (error) setMessage(`權限更新失敗：${error.message}`, true);
        else {
          setMessage('員工權限已更新。');
          await renderStaffManagement();
        }
      });

      view.addEventListener('click', async event => {
        const target = event.target.closest('button');
        if (!target) return;
        if (target.matches('[data-staff-refresh]')) {
          await renderStaffManagement();
          return;
        }
        if (target.dataset.inviteCopy) {
          await navigator.clipboard.writeText(target.dataset.inviteCopy);
          setMessage('邀請碼已複製。');
          return;
        }
        if (target.dataset.memberActive) {
          const { error } = await cloud
            .from('company_members')
            .update({ active: target.dataset.nextActive === 'true' })
            .eq('company_id', activeCompanyId)
            .eq('user_id', target.dataset.memberActive);
          if (error) setMessage(`更新失敗：${error.message}`, true);
          else await renderStaffManagement();
          return;
        }
        if (target.dataset.memberRemove) {
          if (!window.confirm('確定移除此員工帳號？')) return;
          const { error } = await cloud
            .from('company_members')
            .delete()
            .eq('company_id', activeCompanyId)
            .eq('user_id', target.dataset.memberRemove);
          if (error) setMessage(`移除失敗：${error.message}`, true);
          else await renderStaffManagement();
          return;
        }
        if (target.dataset.inviteRemove) {
          const { error } = await cloud
            .from('company_invites')
            .delete()
            .eq('company_id', activeCompanyId)
            .eq('id', target.dataset.inviteRemove);
          if (error) setMessage(`取消失敗：${error.message}`, true);
          else await renderStaffManagement();
        }
      });

      button.addEventListener('click', () => {
        showCloudManagementView(button, view, renderStaffManagement);
      });
    }
  };

  const readOnlyControlSelector = [
    '#newCaseButton',
    '#saveTop',
    '#reset',
    '#sample',
    '#customSortToggle',
    '#caseForm input:not([readonly])',
    '#caseForm select',
    '#caseForm textarea',
    '#caseForm button[type="submit"]',
    '#caseForm [data-add]',
    '#caseForm .add',
    '#caseForm .remove',
    '#caseForm .vendor-line-order',
    '#lineAutoOrder',
    '#lineOrderGroup',
    '.export-word-case',
    '.export-case',
    '.date-selection-export',
    '#addDateSelection',
    '#date-selection-sheet input:not([readonly])',
    '#date-selection-sheet select',
    '#date-selection-sheet .remove',
    '.case-archive-row .delete-case',
    '.schedule-google-calendar',
    '.schedule-google-calendar-link'
  ].join(',');

  const applyReadOnlyUi = () => {
    document.body.dataset.cloudReadOnly = activeReadOnly ? 'true' : 'false';
    if (!activeReadOnly) {
      document.querySelectorAll('[data-cloud-read-only-disabled="true"]').forEach(control => {
        if (control instanceof HTMLAnchorElement) {
          const href = control.dataset.cloudReadOnlyHref || '';
          if (href) control.setAttribute('href', href);
          control.removeAttribute('aria-disabled');
          delete control.dataset.cloudReadOnlyHref;
        } else if ('disabled' in control) {
          control.disabled = false;
        }
        delete control.dataset.cloudReadOnlyDisabled;
      });
      document.querySelector('.cloud-read-only-banner')?.remove();
      return;
    }

    document.querySelectorAll(readOnlyControlSelector).forEach(control => {
      if (control instanceof HTMLAnchorElement) {
        if (!control.dataset.cloudReadOnlyDisabled) {
          control.dataset.cloudReadOnlyDisabled = 'true';
          control.dataset.cloudReadOnlyHref = control.getAttribute('href') || '';
          control.removeAttribute('href');
          control.setAttribute('aria-disabled', 'true');
        }
        return;
      }
      if (!(control instanceof HTMLButtonElement
        || control instanceof HTMLInputElement
        || control instanceof HTMLSelectElement
        || control instanceof HTMLTextAreaElement)) return;
      if (!control.disabled) {
        control.dataset.cloudReadOnlyDisabled = 'true';
        control.disabled = true;
      }
    });

    if (!document.querySelector('.cloud-read-only-banner')) {
      const banner = document.createElement('div');
      banner.className = 'cloud-read-only-banner';
      banner.textContent = '目前帳號僅可瀏覽；不能新增、修改、刪除案件、自動下單或匯出資料。';
      const main = document.querySelector('.main');
      const top = main?.querySelector('.top');
      if (main) main.insertBefore(banner, top || main.firstChild);
    }
  };

  const applyRoleUi = () => {
    document.body.dataset.cloudRole = activeRole;
    const role = document.querySelector('.cloud-account-role');
    if (role) role.textContent = roleLabels[activeRole] || activeRole;
    if (activeRole === 'staff') {
      document.querySelectorAll('.case-list-view .delete-case, .case-archive-row .delete-case').forEach(button => {
        button.hidden = true;
      });
    } else {
      createStaffManagementUi();
      createLineManagementUi();
    }
    applyReadOnlyUi();
  };

  document.addEventListener('click', event => {
    if (activeReadOnly) {
      const mutationControl = event.target instanceof Element
        ? event.target.closest(readOnlyControlSelector)
        : null;
      if (mutationControl) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const isExportControl = mutationControl.matches('.export-word-case, .export-case, .date-selection-export');
        showStatus(isExportControl
          ? '此帳號僅可瀏覽，不能匯出資料。'
          : '此帳號僅可瀏覽，不能修改資料。', true);
        return;
      }
    }
    if (activeRole !== 'staff') return;
    const deleteButton = event.target instanceof Element
      ? event.target.closest('.case-list-view .delete-case, .case-archive-row .delete-case')
      : null;
    if (!deleteButton) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showStatus('員工帳號沒有刪除案件的權限。', true);
  }, true);

  const caseListObserver = new MutationObserver(() => {
    if (activeRole === 'staff') {
      document.querySelectorAll('.case-list-view .delete-case, .case-archive-row .delete-case').forEach(button => {
        button.hidden = true;
      });
    }
    if (activeReadOnly) applyReadOnlyUi();
  });
  caseListObserver.observe(document.body, { childList: true, subtree: true });

  const initializeSession = async (session, force = false) => {
    const sessionUser = session?.user || null;
    // 分頁恢復時也會收到同帳號的登入通知，不要再次遮住正在操作的畫面。
    if (!force && sessionUser?.id && sessionUser.id === activeUser?.id &&
        (sessionState === 'loading' || sessionState === 'ready')) {
      activeUser = sessionUser;
      const email = document.querySelector('.cloud-account-email');
      if (email && email.textContent !== sessionUser.email) email.textContent = sessionUser.email || '已登入';
      if (sessionState === 'ready') refreshCloudWhenVisible();
      return;
    }
    const initializationId = ++sessionInitializationId;
    sessionState = sessionUser ? 'loading' : 'idle';
    activeCompanyId = '';
    syncPromise = null;
    relocationSyncPromise = null;
    refreshInProgress = false;
    activeUser = sessionUser;
    if (!activeUser) {
      writeDisplayRecords([]);
      activeRole = '';
      activeReadOnly = false;
      applyReadOnlyUi();
      authOverlay.classList.remove('cloud-auth-hidden');
      document.querySelector('.cloud-account')?.remove();
      document.querySelector('[data-cloud-staff-management]')?.remove();
      document.querySelector('.cloud-staff-management')?.remove();
      document.querySelector('[data-cloud-line-management]')?.remove();
      document.querySelector('.cloud-line-management')?.remove();
      showAuthenticationGate();
      return;
    }

    showBootstrapLoading('正在驗證帳號並下載公司的最新案件資料…');
    authOverlay.classList.add('cloud-auth-hidden');
    createAccountUi();
    const email = document.querySelector('.cloud-account-email');
    if (email) email.textContent = activeUser.email || '已登入';
    try {
      const membership = await companyForUser(sessionUser.id);
      if (initializationId !== sessionInitializationId) return;
      if (!membership?.company_id) throw new Error(missingMembership);
      activeCompanyId = membership.company_id;
      activeRole = membership.role;
      activeReadOnly = membership.role === 'staff' && membership.read_only === true;
      backupUnscopedRecords();
      backupUnscopedRelocationRecords();
      writeDisplayRecords(readLocalRecords());
      const relocationCache = readRelocationCompanyState();
      if (!relocationCache.corrupt && relocationCache.records.length) {
        writeRelocationDisplayRecords(relocationCache.records);
      }
      applyRoleUi();
      const syncResult = await loadAndMergeCloud();
      if (initializationId !== sessionInitializationId) return;
      if (!syncResult?.ok) {
        showBootstrapError(`無法確認雲端資料是否為最新版本：${syncResult?.error?.message || '同步失敗'}`);
        return;
      }
      const relocationSyncResult = await loadAndMergeRelocationCloud();
      if (initializationId !== sessionInitializationId) return;
      if (!relocationSyncResult?.ok) {
        showBootstrapError(`無法確認遷葬案件是否為最新版本：${relocationSyncResult?.error?.message || '同步失敗'}`);
        return;
      }
      window.dispatchEvent(new CustomEvent('funeral-cloud-ready', {
        detail: {
          companyId: activeCompanyId,
          role: activeRole,
          readOnly: activeReadOnly,
          relocationRecords: relocationSyncResult.records
        }
      }));
      lastRefreshAt = Date.now();
      sessionState = 'ready';
      revealSyncedApplication();
    } catch (error) {
      if (initializationId !== sessionInitializationId) return;
      showStatus(`雲端初始化失敗：${error.message}`, true);
      showBootstrapError(`無法完成雲端初始化：${error.message}`);
    } finally {
      if (initializationId === sessionInitializationId && sessionState === 'loading') sessionState = 'error';
    }
  };

  bootstrapRetryAction = async () => {
    showBootstrapLoading('正在重新連線並確認最新資料…');
    const { data, error } = await cloud.auth.getSession();
    if (error) {
      showBootstrapError(`無法讀取登入狀態：${error.message}`);
      return;
    }
    await initializeSession(data.session, true);
  };

  document.addEventListener('submit', event => {
    if (event.target?.id !== 'caseForm') return;
    if (activeReadOnly) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showStatus('此帳號僅可瀏覽，不能儲存案件。', true);
      return;
    }
    queueLatestLocalRecordSync();
  }, true);

  document.addEventListener('funeral:case-saved', () => {
    if (!activeCompanyId || activeReadOnly) return;
    queueLatestLocalRecordSync();
  });

  document.addEventListener('funeral:case-deleted', async event => {
    const caseNo = String(event.detail?.caseNo || '').trim();
    if (!caseNo || !activeCompanyId) return;
    try {
      await deleteCloudCase(caseNo);
      showStatus(`案件 ${caseNo} 已從雲端刪除`);
    } catch (error) {
      showStatus(`本機已刪除，雲端刪除將於重新整理時重試：${error.message}`, true);
    }
  });

  document.addEventListener('click', event => {
    const button = event.target instanceof Element
      ? event.target.closest('.case-list-view .delete-case')
      : null;
    if (!button || !activeCompanyId) return;
    const row = button.closest('.case-list-row');
    const rows = [...document.querySelectorAll('.case-list-view .case-list-row')];
    const records = [...readLocalRecords()].sort((a, b) =>
      String(b?.fields?.case_no || '').localeCompare(String(a?.fields?.case_no || ''))
    );
    const caseNo = String(row?.dataset?.caseNo || records[rows.indexOf(row)]?.fields?.case_no || '').trim();
    if (!caseNo) return;
    window.setTimeout(async () => {
      const stillExists = readLocalRecords().some(record =>
        String(record?.fields?.case_no || '').trim() === caseNo
      );
      if (stillExists) return;
      const { error } = await cloud
        .from('cases')
        .delete()
        .eq('company_id', activeCompanyId)
        .eq('case_no', caseNo);
      if (error) showStatus(`本機已刪除，雲端刪除失敗：${error.message}`, true);
      else showStatus(`案件 ${caseNo} 已從雲端刪除`);
    }, 120);
  }, true);

  const refreshCloudWhenVisible = async () => {
    if (document.visibilityState === 'hidden' || passwordRecoveryActive ||
        sessionState !== 'ready' || refreshInProgress || !activeCompanyId) return;
    if (Date.now() - lastRefreshAt < refreshIntervalMs) return;
    const sessionId = sessionInitializationId;
    refreshInProgress = true;
    try {
      const membership = await companyForUser(activeUser.id);
      if (sessionId !== sessionInitializationId) return;
      if (!membership?.company_id) {
        sessionState = 'error';
        activeCompanyId = '';
        showBootstrapError(missingMembership);
        return;
      }
      const readOnly = membership.role === 'staff' && membership.read_only === true;
      if (membership.company_id !== activeCompanyId || membership.role !== activeRole || readOnly !== activeReadOnly) {
        await initializeSession({ user: activeUser }, true);
        return;
      }
      const [, relocation] = await Promise.all([loadAndMergeCloud({ silent: true }), loadAndMergeRelocationCloud()]);
      if (sessionId === sessionInitializationId && !relocation?.ok) {
        showStatus(`遷葬案件同步失敗：${relocation?.error?.message || '請稍後再試'}`, true);
      }
    } catch (error) {
      if (sessionId === sessionInitializationId) showStatus(`雲端同步失敗：${error.message}`, true);
    } finally {
      if (sessionId === sessionInitializationId) {
        lastRefreshAt = Date.now();
        refreshInProgress = false;
      }
    }
  };
  document.addEventListener('visibilitychange', refreshCloudWhenVisible);
  window.addEventListener('pageshow', refreshCloudWhenVisible);

  cloud.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      passwordRecoveryActive = true;
      showAuthenticationGate();
      window.setTimeout(() => authUi.showPasswordUpdate(), 0);
      return;
    }
    if (passwordRecoveryActive) return;
    window.setTimeout(() => initializeSession(session), 0);
  });
  cloud.auth.getSession().then(({ data, error }) => {
    if (error) {
      showBootstrapError(`無法讀取登入狀態：${error.message}`);
      return;
    }
    if (passwordRecoveryActive) {
      showAuthenticationGate();
      authUi.showPasswordUpdate();
      return;
    }
    initializeSession(data.session);
  }).catch(error => {
    showBootstrapError(`無法讀取登入狀態：${error.message}`);
  });

  const invokeGoogleCalendar = async payload => {
    const { data, error } = await cloud.functions.invoke('google-calendar', { body: payload });
    if (error) {
      let detail = null;
      try {
        detail = await error.context?.json();
      } catch {
        // Keep the SDK error when the server did not return JSON.
      }
      const calendarError = new Error(detail?.error || error.message || 'Google 行事曆操作失敗');
      calendarError.code = detail?.code || 'edge_function_error';
      throw calendarError;
    }
    if (data?.error) {
      const calendarError = new Error(data.error);
      calendarError.code = data.code || 'calendar_error';
      throw calendarError;
    }
    return data;
  };

  window.funeralCloud = {
    client: cloud,
    sync: loadAndMergeCloud,
    deleteCase: deleteCloudCase,
    googleCalendar: payload => {
      if (activeReadOnly) {
        const error = new Error('此帳號僅可瀏覽，不能同步 Google 行事曆。');
        error.code = 'read_only';
        return Promise.reject(error);
      }
      return invokeGoogleCalendar({ ...payload, company_id: activeCompanyId });
    },
    sendLineOrder: async payload => {
      const { data, error } = await cloud.functions.invoke('line-order', { body: payload });
      if (error) {
        let message = error.message || 'LINE 傳送失敗';
        try {
          const detail = await error.context?.json();
          if (detail?.error) message = detail.error;
        } catch {
          // 保留原始錯誤訊息。
        }
        throw new Error(message);
      }
      if (data?.error) throw new Error(data.error);
      return data;
    },
    get companyId() { return activeCompanyId; },
    get role() { return activeRole; },
    get readOnly() { return activeReadOnly; }
  };

  window.relocationCloud = {
    sync: loadAndMergeRelocationCloud,
    saveCase: saveRelocationCloudCase,
    deleteCase: deleteRelocationCloudCase,
    get companyId() { return activeCompanyId; },
    get readOnly() { return activeReadOnly; }
  };
})();
