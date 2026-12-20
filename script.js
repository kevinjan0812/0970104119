const draftKey = 'funeral-case-draft-v1';
const recordsKey = 'funeral-case-records-v1';
const $ = selector => document.querySelector(selector);
const form = $('#caseForm');

function readRecords() {
  try {
    const records = JSON.parse(localStorage.getItem(recordsKey) || '[]');
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

function compareCaseNumbers(a, b) {
  return String(a?.fields?.case_no || '').localeCompare(
    String(b?.fields?.case_no || ''), 'zh-Hant', { numeric: true }
  );
}

function recordForRow(row) {
  const records = readRecords();
  const caseNo = String(row.dataset.caseNo || '').trim();
  if (caseNo) return records.find(record => String(record?.fields?.case_no || '').trim() === caseNo);
  const rows = [...document.querySelectorAll('.case-list-view .case-list-row')];
  return records.sort(compareCaseNumbers)[rows.indexOf(row)];
}

let hasUnsavedCaseChanges = false;
function markCaseDirty() {
  hasUnsavedCaseChanges = true;
  setCaseStatus('輸入中');
}
function clearCaseDirty() {
  hasUnsavedCaseChanges = false;
}
function markCaseSaved() {
  clearCaseDirty();
  setCaseStatus('已儲存');
}
function confirmDiscardUnsavedCase() {
  if (!hasUnsavedCaseChanges) return true;
  const shouldLeave = window.confirm('此案件尚未儲存，確定要離開嗎？');
  if (shouldLeave) clearCaseDirty();
  return shouldLeave;
}
window.__hasUnsavedCaseChanges = () => hasUnsavedCaseChanges;

window.addEventListener('beforeunload', event => {
  if (!hasUnsavedCaseChanges) return;
  event.preventDefault();
  event.returnValue = '';
});

document.addEventListener('click', event => {
  if (!hasUnsavedCaseChanges) return;
  const formSection = document.querySelector('.section');
  if (!formSection || window.getComputedStyle(formSection).display === 'none') return;
  const target = event.target instanceof Element ? event.target : null;
  const navigationTarget = target?.closest([
    '.sidebar .nav button',
    '.case-archive-navigation button',
    '.case-archive-navigation summary[data-month]',
    '.case-list-view .case-list-row button:not(.delete-case):not(.export-word-case)',
    '.case-search-results [data-search-index]',
    '.case-archive-row .case-archive-actions button:not(.delete-case):not(.export-word-case)'
  ].join(','));
  if (!navigationTarget || confirmDiscardUnsavedCase()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
const vendorItems=['接體','冰箱','靈堂','棚架','花山','椅套','擇日','棺木','骨罐','協助驗屍','洗穿化殮','壽衣','司儀','禮生','樂隊','扶棺人員','靈車','供品','素菜','交通車','紙紮','庫錢','投影設備'];
function input(n,type='text',value=''){return `<input type="${type}" ${n?`name="${n}"`:''} value="${value}">`}
function remove(){return '<button type="button" class="btn remove" style="padding:6px 9px">刪除</button>'}
const lunarCalendarConverter=typeof LunarSolarConverter==='function'?new LunarSolarConverter():null;
function sexagenaryYear(year) {
  return '甲乙丙丁戊己庚辛壬癸'[(year - 4) % 10] + '子丑寅卯辰巳午未申酉戌亥'[(year - 4) % 12];
}
function solarDateParts(value){
  if(value instanceof Date){
    if(Number.isNaN(value.getTime()))return null;
    return {year:value.getFullYear(),month:value.getMonth()+1,day:value.getDate()};
  }
  const normalized=String(value||'').trim().replaceAll('/','-').split(/[ T]/)[0];
  const packed=normalized.match(/^(\d{3}|\d{4})(\d{2})(\d{2})$/);
  const source=packed?`${packed[1]}-${packed[2]}-${packed[3]}`:normalized;
  const match=source.match(/^(\d{3}|\d{4})-(\d{2})-(\d{2})$/);
  if(!match)return null;
  const year=Number(match[1])+(match[1].length===3?1911:0);
  const month=Number(match[2]);
  const day=Number(match[3]);
  const date=new Date(year,month-1,day);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)return null;
  return {year,month,day};
}
function lunarInfoForSolarDate(value){
  const parts=solarDateParts(value);
  if(!parts||!lunarCalendarConverter||parts.year<1900||parts.year>2100)return null;
  const solar=new Solar();
  solar.solarYear=parts.year;
  solar.solarMonth=parts.month;
  solar.solarDay=parts.day;
  const lunar=lunarCalendarConverter.SolarToLunar(solar);
  if(!lunar||!lunar.lunarYear||!lunar.lunarMonth||!lunar.lunarDay)return null;
  const cycle=sexagenaryYear(lunar.lunarYear);
  const leap=Boolean(lunar.isleap);
  const text=`${cycle}年農${leap?'閏':''}${lunar.lunarMonth}/${lunar.lunarDay}`;
  return {year:lunar.lunarYear,lunarYear:lunar.lunarYear,cycle,month:lunar.lunarMonth,day:lunar.lunarDay,leap,text};
}
function lunarText(value){
  return lunarInfoForSolarDate(value)?.text||'';
}
function rocValueForDate(date) {
  return `${String(date.getFullYear() - 1911).padStart(3, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
}

function solarFromLunarInput(value, referenceYear) {
  const text = String(value || '').replace(/\s/g, '');
  const byCycle = text.match(/^([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])年?(?:農)?(閏?)(\d{1,2})[\/_月](\d{1,2})$/);
  const match = byCycle || text.match(/^(\d{4})年?(?:農)?(閏?)(\d{1,2})[\/_月](\d{1,2})$/);
  if (!match) return null;
  const year = byCycle ? null : Number(match[1]);
  const leap = Boolean(match[2]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (month < 1 || month > 12 || day < 1 || day > 30) return null;

  // 干支每六十年重複，家屬擇日資料以接近原國曆年份的日期為優先。
  const candidates = byCycle
    ? Array.from({ length: 201 }, (_, i) => 1900 + i).filter(y => sexagenaryYear(y) === match[1])
    : [year - 1, year, year + 1];
  if (byCycle && referenceYear) candidates.sort((a, b) => Math.abs(a - referenceYear) - Math.abs(b - referenceYear));
  for (const start of candidates) {
    if (start < 1900 || start > 2100) continue;
    for (let offset = 0; offset <= 430; offset++) {
      const date = new Date(start, 0, 1 + offset);
      const info = lunarInfoForSolarDate(date);
      if (!info || info.month !== month || info.day !== day || info.leap !== leap) continue;
      if (byCycle ? info.cycle !== match[1] : info.lunarYear !== year) continue;
      return { value: rocValueForDate(date), info };
    }
  }
  return null;
}

function prefersMobileDateKeyboard(){
  const coarsePointer=typeof window.matchMedia==='function'&&window.matchMedia('(pointer: coarse)').matches;
  const mobileAgent=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||'');
  const narrowViewport=window.innerWidth<=820;
  return coarsePointer||mobileAgent||narrowViewport;
}
function configure24HourTimeInput(timeInput, onValueChange = () => {}) {
  if (!timeInput) return;
  timeInput.type = 'text';
  timeInput.maxLength = 5;
  timeInput.placeholder = 'HHMM';
  timeInput.title = '請輸入 24 小時制時間，例如 1300 或 13:00';
  const refresh = () => {
    const compact = String(timeInput.value || '').trim().replace(':', '');
    const valid = !compact || /^(?:[01]\d|2[0-3])[0-5]\d$/.test(compact);
    timeInput.setCustomValidity(valid ? '' : '請輸入四位數 24 小時制時間，例如 1300 或 13:00');
    onValueChange(timeInput.value);
  };
  timeInput.addEventListener('input', refresh);
  timeInput.addEventListener('change', refresh);
  timeInput.addEventListener('blur', () => {
    const compact = String(timeInput.value || '').trim().replace(':', '');
    if (/^(?:[01]\d|2[0-3])[0-5]\d$/.test(compact)) {
      timeInput.value = `${compact.slice(0, 2)}:${compact.slice(2)}`;
    }
    refresh();
  });
  refresh();
}
function refreshBasicTimeBranches(root = document) {
  root.querySelectorAll('[name="birth_time_branch"], [name="death_time_branch"]')
    .forEach(input => input.dispatchEvent(new Event('input', { bubbles: true })));
}
function getScheduleLocationShortcutValue() {
  const selected = document.querySelector('[name="schedule_location_source"]:checked')?.value;
  if (selected === 'home') return document.querySelector('[name="address"]')?.value || '';
  if (selected === 'altar') return document.querySelector('[name="altar_location"]')?.value || '';
  return '';
}
function refreshAutoGrowingTextarea(textarea) {
  if (!textarea) return;
  textarea.style.height = '0px';
  textarea.style.height = `${Math.max(48, textarea.scrollHeight)}px`;
}
function configureAutoGrowingTextarea(textarea) {
  if (!textarea) return;
  textarea.addEventListener('input', () => refreshAutoGrowingTextarea(textarea));
  textarea.addEventListener('keydown', event => {
    if (!(event.altKey && event.key === 'Enter')) return;
    event.preventDefault();
    textarea.setRangeText('\n', textarea.selectionStart, textarea.selectionEnd, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  requestAnimationFrame(() => refreshAutoGrowingTextarea(textarea));
}
function refreshServiceHistoryHeight() {
  refreshAutoGrowingTextarea(document.querySelector('#service-history-pane textarea[name="notes"]'));
}
document.addEventListener('click', event => {
  if (!event.target.closest('[data-tab="service-history-pane"]')) return;
  requestAnimationFrame(refreshServiceHistoryHeight);
});
window.addEventListener('resize', () => {
  if (!document.getElementById('service-history-pane')?.classList.contains('active')) return;
  requestAnimationFrame(refreshServiceHistoryHeight);
});
function addRow(table, values = {}) {
  const tableBody = document.querySelector(`#${table} tbody`);
  if (!tableBody) return;
  const tr = document.createElement('tr');
  if (table === 'contacts') {
    tr.innerHTML = `<td>${input('contact_name','text',values.name||'')}</td><td>${input('contact_relation','text',values.relation||'')}</td><td>${input('contact_phone','tel',values.phone||'')}</td><td>${remove()}</td>`;
  }
  if (table === 'schedules') {
    const scheduleHeader = document.createElement('tr');
    scheduleHeader.className = 'schedule-entry-header';
    scheduleHeader.innerHTML = '<th>項目</th><th>日期</th><th>時間</th><th>人數</th><th>地點</th><th class="schedule-header-action-cell" rowspan="2"></th>';
    scheduleHeader.lastElementChild.innerHTML = remove();
    const scheduleDeleteButton = scheduleHeader.querySelector('.remove');
    scheduleDeleteButton.classList.add('schedule-header-remove');
    scheduleDeleteButton.setAttribute('aria-label', '刪除此筆功德法事');
    scheduleDeleteButton.title = '刪除此筆功德法事';
    const scheduleNoteValue = values.note ?? getScheduleLocationShortcutValue();
    tr.className = 'schedule-main-row';
    // 重新儲存舊案件時，保留已從表單移除的備註與串接紀錄。
    tr._scheduleMetadata = {
      remark: values.remark || '',
      autoOrderSelected: values.autoOrderSelected === true || values.auto_order_selected === true,
      googleCalendarEventId: values.googleCalendarEventId || values.google_calendar_event_id || '',
      googleCalendarSyncId: values.googleCalendarSyncId || values.google_calendar_sync_id || '',
      googleCalendarSyncedSignature: values.googleCalendarSyncedSignature || values.google_calendar_synced_signature || ''
    };
    const scheduleTimeMatch = String(values.time || '').trim().match(/^([01]?\d|2[0-3]):?([0-5]\d)$/);
    const scheduleTimeValue = scheduleTimeMatch
      ? `${scheduleTimeMatch[1].padStart(2, '0')}:${scheduleTimeMatch[2]}`
      : '';
    tr.innerHTML = `<td class="schedule-item-cell">${input('schedule_item','text',values.item||'')}</td><td>${input('schedule_date','text',values.date||'')}</td><td><input name="schedule_time" value="${scheduleTimeValue}" aria-label="功德法事時間"></td><td><input name="schedule_people" type="number" min="0" step="1" inputmode="numeric" placeholder="0" aria-label="功德法事人數" value="${values.people||''}"></td><td>${input('schedule_note','text',scheduleNoteValue)}</td>`;
    tr._scheduleHeaderRow = scheduleHeader;
    configure24HourTimeInput(tr.querySelector('[name="schedule_time"]'));
    const schedulePeople = tr.querySelector('[name="schedule_people"]');
    schedulePeople.addEventListener('keydown', event => {
      if (['e', 'E', '+', '-', '.'].includes(event.key)) event.preventDefault();
    });
    schedulePeople.addEventListener('input', () => {
      if (schedulePeople.value === '') return;
      const people = Number(schedulePeople.value);
      schedulePeople.value = Number.isFinite(people)
        ? String(Math.max(0, Math.trunc(people)))
        : '';
    });
  }
  if (table === 'vendorsTable') {
    // 新增廠商列必須保持空白；預設項目只由 fillDefaults 初次建立時明確帶入。
    const vendorItem = String(values.item || '');
    tr.innerHTML = `
      <td><input name="vendor_item" type="text" value="${vendorItem}" aria-label="廠商項目"></td>
      <td>${input('vendor_name','text',values.vendor||'')}</td>
      <td>${input('vendor_note','text',values.note||'')}</td>
      <td><input type="checkbox" name="vendor_notified" ${values.notified?'checked':''}></td>
      <td><input type="checkbox" name="vendor_confirmed" ${values.confirmed?'checked':''}></td>
      <td>${remove()}</td>
    `;
    tr.dataset.vendorLineGroup = values.lineGroupId || '';
    tr.dataset.vendorLineOrdered = values.lineOrdered ? 'true' : 'false';
  }
  if (table === 'schedules') tableBody.append(tr._scheduleHeaderRow);
  tableBody.append(tr);
  window.refreshContentSizedFields?.(tr);
  const removeButton = table === 'schedules'
    ? tr._scheduleHeaderRow?.querySelector('.remove')
    : tr.querySelector('.remove');
  removeButton.onclick = () => {
    tr._scheduleHeaderRow?.remove();
    tr.remove();
    window.save();
  };
}
function fillDefaults({ seedVendors = true } = {}){
  if (!$('#contacts tbody')?.rows.length) addRow('contacts');
  if (!$('#schedules tbody')?.rows.length) addRow('schedules');
  if (!seedVendors) return;
  const existingVendorItems = new Set(
    [...document.querySelectorAll('#vendorsTable [name="vendor_item"]')]
      .map(input => String(input.value || '').trim())
      .filter(Boolean)
  );
  vendorItems.forEach(item => {
    if (!existingVendorItems.has(item)) addRow('vendorsTable', { item });
  });
}
function rows(table,fields){
  const body=$('#'+table+' tbody');
  if(!body)return [];
  if(table==='schedules')return [...body.querySelectorAll('tr.schedule-main-row')].map(r=>({
    item:r.querySelector('[name="schedule_item"]')?.value||'',
    date:r.querySelector('[name="schedule_date"]')?.value||'',
    time:r.querySelector('[name="schedule_time"]')?.value||'',
    people:r.querySelector('[name="schedule_people"]')?.value||'',
    note:r.querySelector('[name="schedule_note"]')?.value||'',
    ...r._scheduleMetadata
  }));
  return [...body.rows].map(r=>Object.fromEntries(fields.map((f,i)=>{
    const control=r.cells[i]?.querySelector('input,select,textarea');
    return [f,control?.type==='checkbox'?control.checked:control?.value||''];
  })));
}
function applyStoredChoiceValue(targetForm, name, value) {
  const choiceControls = [...targetForm.elements].filter(control =>
    control.name === name && control.type === 'checkbox'
  );
  if (!choiceControls.length) return false;

  const selectedValues = Array.isArray(value)
    ? value
    : value == null || value === ''
      ? []
      : [value];
  choiceControls.forEach(control => {
    control.checked = choiceControls.length > 1 || Array.isArray(value)
      ? selectedValues.includes(control.value)
      : Boolean(value);
  });
  return true;
}
const OPTIONAL_TEXT_CHOICE_LABELS = {
  altar_location: '設靈地點',
  spirit_location: '返主安靈地點',
  towels: '毛巾樣式',
  small_towels: '小方巾樣式',
  bath_towels: '外家浴巾',
  maternal_gifts: '外家禮盒',
  coffin_style: '骨罐樣式',
  urn_style: '棺木樣式',
  obituary_style: '訃聞樣式及張數',
  extra_printing: '加印記錄',
  double_towel: '雙連巾',
  canopy: '棚架搭設',
  decoration_style: '佈置樣式',
  ceremony_offerings: '奠禮供品',
  small_lamps: '小燈數量',
  tour_bus: '遊覽車',
  tower_car: '晉塔禮車',
  coffin_items: '壓棺用品'
};
const OPTIONAL_TEXT_CHOICE_NAMES = Object.keys(OPTIONAL_TEXT_CHOICE_LABELS);
function optionalTextChoiceControls(name) {
  return {
    custom: form.elements[`${name}_custom`],
    none: form.elements[`${name}_none`],
    text: form.elements[name]
  };
}
function refreshOptionalTextChoiceAvailability(name) {
  const { custom, text } = optionalTextChoiceControls(name);
  if (!custom || !text) return;
  text.readOnly = !custom.checked;
  text.setAttribute('aria-disabled', custom.checked ? 'false' : 'true');
}
function syncOptionalTextChoiceStates(fields = {}) {
  OPTIONAL_TEXT_CHOICE_NAMES.forEach(name => {
    const { custom, none, text } = optionalTextChoiceControls(name);
    if (!custom || !none || !text) return;
    const hasStoredChoice = Object.prototype.hasOwnProperty.call(fields, `${name}_custom`)
      || Object.prototype.hasOwnProperty.call(fields, `${name}_none`);
    if (!hasStoredChoice) {
      const legacyValue = String(fields[name] ?? text.value ?? '').trim();
      custom.checked = Boolean(legacyValue) && legacyValue !== '無';
      none.checked = legacyValue === '無';
    }
    refreshOptionalTextChoiceAvailability(name);
  });
}
(() => {
  OPTIONAL_TEXT_CHOICE_NAMES.forEach(name => {
    const text = form.elements[name];
    const field = text?.closest('.field');
    if (!text || !field) return;
    const fieldLabel = OPTIONAL_TEXT_CHOICE_LABELS[name]
      || field.querySelector(':scope > label')?.textContent?.trim()
      || name;
    let row = text.closest('.choice-row');
    if (!row) {
      row = document.createElement('div');
      row.className = 'choice-row';
      text.replaceWith(row);
      row.append(text);
    }
    row.classList.add('optional-text-choice-row');

    let custom = form.elements[`${name}_custom`];
    if (!custom) {
      custom = document.createElement('input');
      custom.type = 'checkbox';
      custom.name = `${name}_custom`;
      custom.setAttribute('aria-label', `啟用${fieldLabel}`);
      row.insertBefore(custom, text.closest('.option-text-value-control') || text);
    }
    if (!custom.closest('label')) {
      const customLabel = document.createElement('label');
      row.insertBefore(customLabel, custom);
      customLabel.append(custom);
    }

    if (!text.closest('.option-text-value-control')) {
      const control = document.createElement('span');
      control.className = 'option-text-value-control';
      row.insertBefore(control, text);
      control.append(text);
      text.placeholder ||= '內容';
    }

    let none = form.elements[`${name}_none`];
    if (!none) {
      none = document.createElement('input');
      none.type = 'checkbox';
      none.name = `${name}_none`;
      const noneLabel = document.createElement('label');
      noneLabel.append(none, document.createTextNode('無'));
      row.append(noneLabel);
    }

    custom.addEventListener('change', () => {
      if (custom.checked) {
        none.checked = false;
        text.focus();
      }
      refreshOptionalTextChoiceAvailability(name);
    });
    none.addEventListener('change', () => {
      if (none.checked) custom.checked = false;
      refreshOptionalTextChoiceAvailability(name);
    });
    text.addEventListener('input', () => {
      if (String(text.value || '').trim()) {
        custom.checked = true;
        none.checked = false;
        refreshOptionalTextChoiceAvailability(name);
      }
    });
    refreshOptionalTextChoiceAvailability(name);
  });
})();
// 保留舊案件匯出仍會用到、目前表單已不再編輯的資料。
let legacyRituals = [];
let legacyFields = {};
function restoreLegacyData(record) {
  legacyRituals = Array.isArray(record.rituals) ? record.rituals : [];
  legacyFields = {};
  for (const key of ['phone', 'staff_male', 'staff_male_enabled', 'staff_eldest_grandson', 'staff_eldest_enabled']) {
    if (Object.prototype.hasOwnProperty.call(record.fields || {}, key)) legacyFields[key] = record.fields[key];
  }
}

function collect() {
  const vendors = [...($('#vendorsTable tbody')?.rows || [])].map(row => ({
    item: row.querySelector('[name="vendor_item"]')?.value || '',
    vendor: row.querySelector('[name="vendor_name"]')?.value || '',
    note: row.querySelector('[name="vendor_note"]')?.value || '',
    notified: Boolean(row.querySelector('[name="vendor_notified"]')?.checked),
    confirmed: Boolean(row.querySelector('[name="vendor_confirmed"]')?.checked),
    lineGroupId: row.dataset.vendorLineGroup || '',
    lineOrdered: row.dataset.vendorLineOrdered === 'true'
  }));
  const data = {
    fields: { ...legacyFields },
    contacts: rows('contacts', ['name','relation','phone']),
    schedules: rows('schedules'),
    vendors,
    rituals: legacyRituals
  };
  [...form.elements].forEach(e => {
    if (!e.name || e.closest('tbody')) return;
    if (e.type === 'checkbox') {
      const controls = form.elements[e.name];
      if (controls instanceof RadioNodeList) {
        if (Object.prototype.hasOwnProperty.call(data.fields, e.name)) return;
        data.fields[e.name] = [...controls].filter(input => input.checked).map(input => input.value);
      } else {
        data.fields[e.name] = e.checked;
      }
    } else {
      data.fields[e.name] = e.value;
    }
  });
  const paperItems = [...(document.querySelectorAll('#paperItemsTable input[name="paper_item"]') || [])]
    .map(input => String(input.value || '').trim())
    .filter(Boolean);
  data.paperItems = paperItems;
  data.fields.paper_offerings = paperItems.join('\n');
  const paperMoney = typeof window.__collectPaperMoney === 'function'
    ? window.__collectPaperMoney()
    : [];
  data.paperMoney = paperMoney;
  data.fields.paper_money = paperMoney
    .map(item => [item.date, item.quantity, item.location].join('|'))
    .join('\n');
  data.dateSelections = [...document.querySelectorAll('#dateSelectionTable > tbody > tr')].map(row => {
    const fieldValue = name => row.querySelector(`[name="${name}"]`)?.value || '';
    return {
      title: fieldValue('selection_honorific'),
      name: fieldValue('selection_person_name'),
      lunarBirth: fieldValue('selection_lunar_birth'),
      solarBirth: fieldValue('selection_solar_birth')
    };
  }).filter(item => Object.values(item).some(value => String(value).trim()));
  data.scheduleOrders = [...document.querySelectorAll('#schedules tbody tr.schedule-main-row')].map(row => row.dataset.lineOrdered === 'true');
  return data;
}
function loadDraft(data) {
  HTMLFormElement.prototype.reset.call(form);
  restoreLegacyData(data);
  ['contacts', 'schedules', 'vendorsTable']
    .forEach(table => $(`#${table} tbody`).innerHTML = '');
  Object.entries(data.fields || {}).forEach(([name, storedValue]) => {
    if (applyStoredChoiceValue(form, name, storedValue)) return;
    const control = form.elements[name];
    if (!control) return;
    const value = Array.isArray(storedValue) ? storedValue.join(',') : storedValue;
    if (name === 'paper_offerings' && control instanceof HTMLInputElement && control.type !== 'hidden') {
      control.dataset.paperItemsValue = Array.isArray(storedValue)
        ? storedValue.join('\n')
        : String(storedValue ?? '');
    }
    if (control.type === 'date' && value && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      setTimeout(() => {
        const current = form.elements[name];
        if (!current) return;
        current.value = value;
        current.dispatchEvent(new Event('input', { bubbles: true }));
      }, 0);
    } else {
      control.value = value;
    }
  });
  syncOptionalTextChoiceStates(data.fields || {});
  (data.contacts || []).forEach(values => addRow('contacts', values));
  (data.schedules || []).forEach(values => addRow('schedules', values));
  (data.vendors || []).forEach(values => addRow('vendorsTable', values));
  fillDefaults({ seedVendors: false });
  refreshAutoGrowingTextarea(form.elements.notes);
  setTimeout(() => {
    markCaseSaved();
    window.__refreshVenueLunarLabels?.();
  }, 0);
}
function flash(t='已儲存案件草稿'){let s=$('#status');s.textContent=t;s.classList.add('show');setTimeout(()=>s.classList.remove('show'),2400)}
function setCaseStatus(status){
  const element=$('#caseStatus');
  if(!element)return;
  const saved=status==='已儲存'||status==='已同步雲端';
  element.textContent=status;
  element.classList.toggle('is-saved',saved);
  element.classList.toggle('is-dirty',!saved);
  element.setAttribute('aria-label',`案件狀態：${status}`);
}
function syncEditCaseTitle(){const title=document.querySelector('.top h1');if(!title)return;const name=String(form.elements.case_name?.value||'').trim();if(window.__editingCaseNo||title.textContent.trim().startsWith('編輯案件'))title.textContent=name?`編輯案件｜${name}`:'編輯案件'}
function selectCaseTab(tab) {
  const pane = document.getElementById(tab.dataset.tab);
  if (!pane) return;
  caseTabs.querySelectorAll('button[data-tab]').forEach(button => button.classList.toggle('active', button === tab));
  caseTabs.parentElement.querySelectorAll('.pane').forEach(item => item.classList.toggle('active', item === pane));
}
const caseTabs = document.querySelector('.tabs');
caseTabs?.addEventListener('click', event => {
  const tab = event.target instanceof Element
    ? event.target.closest('button[data-tab]')
    : null;
  if (!tab || tab.classList.contains('active')) return;
  // Reposition before the active pane changes height so short panes do not
  // make the browser clamp the old scroll position after the layout changes.
  window.scrollTo({ top: 0, left: window.scrollX, behavior: 'auto' });
  selectCaseTab(tab);
});
document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addRow(b.dataset.add));
for (const eventName of ['input', 'change']) {
  form.addEventListener(eventName, event => {
    markCaseDirty();
    if (event.target.name === 'case_name') syncEditCaseTitle();
  });
}
form.addEventListener('click',event=>{const target=event.target instanceof Element?event.target:null;if(target?.closest('[data-add],.add,.remove'))markCaseDirty()},true);
$('#reset').onclick = () => {
  if (!confirm('確定清除此案件的本機草稿？')) return;
  localStorage.removeItem(draftKey);
  HTMLFormElement.prototype.reset.call(form);
  syncOptionalTextChoiceStates({});
  window.__loadPaperItems?.([]);
  window.__loadPaperMoney?.([]);
  restoreLegacyData({});
  ['contacts', 'schedules', 'vendorsTable'].forEach(id => $('#' + id + ' tbody').replaceChildren());
  fillDefaults();
  window.refreshBasicLunarDates?.();
  window.__refreshVenueLunarLabels?.();
  window.__syncDateCaseSummary?.();
  syncEditCaseTitle();
  clearCaseDirty();
  setCaseStatus('輸入中');
  flash('已清除草稿');
};
const savedDraft = JSON.parse(localStorage.getItem(draftKey) || 'null');
if (savedDraft) loadDraft(savedDraft);
else {
  fillDefaults();
  clearCaseDirty();
  setCaseStatus('輸入中');
}

(() => {
  const scheduleBlock = document.querySelector('#schedules')?.closest('.block');
  const title = scheduleBlock?.querySelector('.fieldset-title');
  if (!scheduleBlock || !title) return;

  title.classList.add('schedule-heading');

  const shortcuts = document.createElement('div');
  shortcuts.className = 'choice-row schedule-location-shortcuts';
  shortcuts.setAttribute('aria-label', '功德法事地點快速帶入');
  shortcuts.innerHTML = '<label><input type="checkbox" name="schedule_location_source" value="home">自宅</label><label><input type="checkbox" name="schedule_location_source" value="altar">設靈地點</label>';
  title.append(shortcuts);

  shortcuts.addEventListener('change', event => {
    const selected = event.target.closest('input[name="schedule_location_source"]');
    if (!selected || !selected.checked) return;
    shortcuts.querySelectorAll('input[name="schedule_location_source"]').forEach(input => {
      if (input !== selected) input.checked = false;
    });
    const location = getScheduleLocationShortcutValue();
    document.querySelectorAll('#schedules [name="schedule_note"]').forEach(input => {
      input.value = location;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
})();

// 依實際標題高度固定分頁列。
(() => {
  const top = document.querySelector('.main > .top');
  if (!top) return;

  const outerHeight = element => {
    const style = window.getComputedStyle(element);
    if (style.display === 'none') return 0;
    return (
      element.getBoundingClientRect().height +
      (Number.parseFloat(style.marginTop) || 0) +
      (Number.parseFloat(style.marginBottom) || 0)
    );
  };

  const refreshCaseStickyHeader = () => {
    const root = document.documentElement;
    root.style.setProperty('--case-sticky-top-height', `${outerHeight(top)}px`);
  };

  const observer = new ResizeObserver(refreshCaseStickyHeader);
  observer.observe(top);
  window.addEventListener('resize', refreshCaseStickyHeader, { passive: true });
  window.addEventListener('load', refreshCaseStickyHeader, { once: true });
  requestAnimationFrame(refreshCaseStickyHeader);
})();

// 依實務流程調整欄位位置、名稱與選項。
  (() => {
    const fieldFor = name => document.querySelector(`[name="${name}"]`)?.closest('.field');
    const rename = (name, text) => { const label = fieldFor(name)?.querySelector(':scope > label'); if (label) label.textContent = text; };
    const makeSelect = (name, options, placeholder = '請選擇') => {
      const old = document.querySelector(`[name="${name}"]`);
      if (!old || old.tagName === 'SELECT') return;
      const select = document.createElement('select');
      select.name = name;
      select.innerHTML = `<option value="">${placeholder}</option>` + options.map(option => `<option value="${option}">${option}</option>`).join('');
      if (old.value) {
        if (!options.includes(old.value)) select.insertAdjacentHTML('beforeend', `<option value="${old.value}">${old.value}</option>`);
        select.value = old.value;
      }
      old.replaceWith(select);
    };

    makeSelect('burial_type', ['火化', '土葬', '樹葬', '海葬', '植存', '其他']);
    makeSelect('tablet_handling', ['化香火袋隨罐', '化香火籃返主', '化香火罐返主', '整坐牌位返主', '不留']);
    rename('burial_location', '安葬地點');
    rename('spirit_location', '返主安靈地點');
    rename('bath_towels', '外家浴巾');

    rename('towels', '\u6bdb\u5dfe\u6a23\u5f0f');
    rename('small_towels', '\u5c0f\u65b9\u5dfe\u6a23\u5f0f');
    const bathField = fieldFor('bath_towels');
    const giftField = fieldFor('maternal_gifts');
    if (bathField && giftField) giftField.after(bathField);

    const religionField = fieldFor('religion');
    const caseNumberField = fieldFor('case_no');
    const caseNameField = fieldFor('case_name');
    if (religionField && caseNumberField && caseNameField) {
      caseNameField.classList.remove('wide');
      caseNumberField.after(religionField);
    }
  })();

document.querySelector('#basic [name="inspection_unit"]')?.closest('.field')?.classList.remove('wide');

(() => {
    const form = document.getElementById('caseForm');
    if (!form) return;

    const widthLimits = {
      case_no: [12, 20],
      case_name: [8, 32],
      case_type: [10, 26],
      religion: [10, 26],
      inspection_unit: [10, 26],
      source: [10, 26],
      ethnicity: [8, 18],
      tower_location: [10, 26],
      burial_location: [10, 26],
      contact_name: [8, 20],
      contact_relation: [6, 16],
      contact_phone: [12, 18]
    };
    const selectionLimits = [
      ['[data-case-summary="case_name"]', [8, 32]],
      ['input[name="selection_honorific"]', [6, 14]],
      ['input[name="selection_person_name"]', [6, 20]],
      ['input[name="selection_lunar_birth"]', [10, 18]],
      ['input[name="selection_solar_birth"]', [10, 14]]
    ];
    const selector = Object.keys(widthLimits)
      .map(name => `input[name="${name}"]`)
      .concat(selectionLimits.map(([fieldSelector]) => fieldSelector))
      .join(',');
    const textUnits = value => [...String(value || '')].reduce(
      (total, character) => total + (character.codePointAt(0) > 255 ? 2 : 1),
      0
    );

    window.resizeContentSizedInput = input => {
      if (!(input instanceof HTMLInputElement)) return;
      const limits = widthLimits[input.name]
        || selectionLimits.find(([fieldSelector]) => input.matches(fieldSelector))?.[1];
      if (!limits) return;
      const [minimum, maximum] = limits;
      const content = String(input.value || input.placeholder || '').trim();
      const width = Math.max(minimum, Math.min(maximum, textUnits(content) + 4));
      input.size = width;
      input.style.setProperty('--content-width', `${width}ch`);
    };

    window.refreshContentSizedFields = (root = form) => {
      if (!(root instanceof Element)) return;
      if (root.matches(selector)) window.resizeContentSizedInput(root);
      root.querySelectorAll(selector).forEach(window.resizeContentSizedInput);
    };

    form.addEventListener('input', event => window.resizeContentSizedInput(event.target));
    form.addEventListener('reset', () => requestAnimationFrame(() => window.refreshContentSizedFields(form)));
    const observer = new MutationObserver(() => window.refreshContentSizedFields(form));
    observer.observe(form, { childList: true, subtree: true });
    window.refreshContentSizedFields(form);
  })();

(() => {
    const basic = document.querySelector('#basic');
    const arrangement = document.querySelector('#arrangement');
    const arrangementGrid = arrangement?.querySelector(':scope > .form-grid');
    // 將治喪、安葬與返主地點資料一併移入基本資料。
    const fieldsToMove = ['pickup_location', 'altar_location', 'tower_location', 'burial_type', 'burial_location', 'tablet_handling', 'spirit_location'];
    const moved = fieldsToMove.map(name => document.querySelector(`[name="${name}"]`)?.closest('.field')).filter(Boolean);
    if (moved.length && basic) {
      const group = document.createElement('div');
      group.className = 'block';
      const groupGrid = document.createElement('div');
      groupGrid.className = 'form-grid';
      moved.forEach(field => {
        field.classList.remove('wide');
        field.style.gridColumn = field.querySelector('[name="burial_location"]') ? 'span 12' : 'span 6';
        groupGrid.append(field);
      });
      group.append(groupGrid);
      const contactsBlock = basic.querySelector(':scope > .block');
      contactsBlock ? basic.insertBefore(group, contactsBlock) : basic.append(group);
      arrangementGrid?.remove();
    }
  })();

(() => {
    const form = document.querySelector('#caseForm');
    const mainNav = document.querySelector('.sidebar .nav');
    const navButtons = [...(mainNav?.querySelectorAll(':scope > button') || [])];
    const newButton = document.getElementById('newCaseButton');
    const listButton = navButtons.find(button =>
      (button.textContent || '').includes('案件列表')
    );
    const formSection = document.querySelector('.section');
    const headerTitle = document.querySelector('.top h1');
    const listView = document.createElement('section');
    listView.className = 'case-list-view';
    listView.innerHTML = '<h2>案件列表</h2><div class="case-list-content"></div>';
    formSection?.before(listView);
    const closeAllAppViews = () => {
      formSection.style.display = 'none';
      listView.style.display = 'none';
      [
        '.case-overview-view',
        '.case-archive-view',
        '.case-search-view',
        '.cloud-staff-management',
        '.cloud-line-management'
      ].forEach(selector => document.querySelector(selector)?.classList.remove('active'));
      mainNav?.querySelectorAll(':scope > button').forEach(button => button.classList.remove('active'));
      document.querySelectorAll('.case-archive-navigation button')
        .forEach(button => button.classList.remove('archive-active'));
      document.querySelector('.top')?.style.removeProperty('display');
      document.querySelector('.top .actions')?.style.removeProperty('display');
    };
    window.__closeAllAppViews = closeAllAppViews;
    const setFormVisible = visible => {
      closeAllAppViews();
      formSection.style.display = visible ? '' : 'none';
      listView.style.display = visible ? 'none' : 'block';
      headerTitle.textContent = visible ? '新增案件' : '案件列表';
      newButton?.classList.toggle('active', visible);
      listButton?.classList.toggle('active', !visible);
    };
    const makeCell = value => {
      const cell = document.createElement('span');
      cell.textContent = value || '—';
      return cell;
    };
    const renderList = () => {
      const target = listView.querySelector('.case-list-content');
      const items = readRecords().sort(compareCaseNumbers);
      const header = document.createElement('div');
      header.className = 'case-list-column-header';
      header.append(...['案件編號', '案名', '來源', '方案類型', '地區'].map(makeCell));
      target.replaceChildren(header);
      if (!items.length) {
        target.insertAdjacentHTML('beforeend', '<p class="empty-list">目前尚未儲存任何案件。</p>');
      }
      items.forEach(item => {
        const fields = item.fields || {};
        const row = document.createElement('div');
        row.className = 'case-list-row';
        row.dataset.caseNo = String(fields.case_no || '');
        const grid = document.createElement('div');
        grid.className = 'case-list-data-grid';
        grid.append(...[fields.case_no, fields.case_name, fields.source, fields.case_type,
          String(fields.address || '').slice(0, 3)].map(makeCell));
        row.append(grid);
        row.insertAdjacentHTML('beforeend', `<div class="case-list-row-actions">
          <button type="button" class="btn">編輯</button>
          <button type="button" class="btn delete-case">刪除</button>
          <button type="button" class="btn export-word-case">匯出 Word</button>
        </div>`);
        target.append(row);
      });
    };
    window.addEventListener('funeral:cloud-synced', renderList);
    newButton?.addEventListener('click', () => {
      setFormVisible(true);
      formSection.querySelector('.tabs button[data-tab="basic"]')?.click();
      window.__editingCaseNo = '';
      window.__markArchiveCaseActive?.('');
      window.__refreshCurrentCaseWordExport?.();
      HTMLFormElement.prototype.reset.call(form);
      syncOptionalTextChoiceStates({});
      window.__loadPaperItems?.([]);
      window.__loadPaperMoney?.([]);
      restoreLegacyData({});
      ['contacts','schedules','vendorsTable','dateSelectionTable'].forEach(id => {
        const body = document.querySelector(`#${id} tbody`);
        if (body) body.replaceChildren();
      });
      fillDefaults();
      form.elements.case_no.value = '';
      window.refreshBasicLunarDates?.();
      window.__refreshVenueLunarLabels?.();
      window.__syncDateCaseSummary?.();
      clearCaseDirty();
      setCaseStatus('輸入中');
      window.scrollTo({top:0,behavior:'smooth'});
    });
    listButton?.addEventListener('click', () => { renderList(); setFormVisible(false); window.scrollTo({top:0,behavior:'smooth'}); });
  })();

(() => {
    // 禮儀用品依作業順序排列。
    const itemsGrid = document.querySelector('#arrangement .block .form-grid');
    const field = name => document.querySelector(`#arrangement [name="${name}"]`)?.closest('.field');
    const columnStarts = {
      condolence_money: 1,
      towels: 4,
      small_towels: 7,
      nailing: 1,
      maternal: 4,
      bath_towels: 7,
      maternal_gifts: 10,
    };
    Object.entries(columnStarts).forEach(([name, start]) => {
      const item = field(name);
      if (item) item.style.gridColumn = `${start} / span 3`;
    });
    ['condolence_money', 'towels', 'small_towels', 'nailing', 'maternal', 'bath_towels', 'maternal_gifts', 'coffin_style', 'urn_style', 'date_selection', 'obituary_style', 'extra_printing']
      .forEach(name => { const item = field(name); if (item && itemsGrid) itemsGrid.append(item); });
  })();

(() => {
    const old = document.querySelector('#arrangement [name="date_selection"]');
    if (old && old.tagName !== 'SELECT') {
      const select = document.createElement('select');
      select.name = 'date_selection';
      select.innerHTML = '<option value="">請選擇</option><option>火化與晉塔</option><option>僅火化</option><option>僅晉塔</option>';
      if (old.value) {
        if (![...select.options].some(option => option.value === old.value)) select.insertAdjacentHTML('beforeend', `<option>${old.value}</option>`);
        select.value = old.value;
      }
      old.replaceWith(select);
    }
  })();

(() => {
    // 修正棺木／骨罐欄位標示。
    const setLabel = (name, text) => {
      const label = document.querySelector(`[name="${name}"]`)?.closest('.field')?.querySelector(':scope > label');
      if (label) label.textContent = text;
    };
    setLabel('coffin_style', '骨罐樣式');
    setLabel('urn_style', '棺木樣式');

    // 將禮儀執行安排移至禮儀安排分頁最下方。
    const arrangement = document.querySelector('#arrangement');
    const ceremony = document.querySelector('#ceremony');
    const fields = ['mourning_dress', 'band', 'band_people', 'hearse', 'double_towel', 'food_note']
      .map(name => document.querySelector(`#ceremony [name="${name}"]`)?.closest('.field'))
      .filter(Boolean);
    if (arrangement && fields.length) {
      const block = document.createElement('div');
      block.className = 'block';
      const grid = document.createElement('div');
      grid.className = 'form-grid';
      fields.forEach(field => grid.append(field));
      block.append(grid);
      arrangement.append(block);
    }
    // 移除已空的原安排網格，保留功德法事供品與排程。
    const firstCeremonyGrid = ceremony?.querySelector(':scope > .form-grid');
    if (firstCeremonyGrid && !firstCeremonyGrid.children.length) firstCeremonyGrid.remove();
  })();

(() => {
    const arrangement = document.querySelector('#arrangement');
    const venue = document.querySelector('#venue');
    if (!arrangement || !venue) return;

    const fieldFor = (root, name) => root.querySelector(`[name="${name}"]`)?.closest('.field');

    // 樂隊人數併入樂隊的選項框，避免成為獨立欄位。
    const bandField = fieldFor(arrangement, 'band');
    const peopleField = fieldFor(arrangement, 'band_people');
    if (bandField && peopleField) {
      bandField.classList.add('band-choice');
      const peopleInput = peopleField.querySelector('[name="band_people"]');
      if (peopleInput && !bandField.querySelector('.people-inline')) {
        const inline = document.createElement('span');
        inline.className = 'people-inline';
        const label = document.createElement('span');
        label.className = 'people-caption';
        label.textContent = '人數';
        const control = document.createElement('span');
        control.className = 'people-count-control';
        const unit = document.createElement('span');
        unit.className = 'people-unit';
        unit.textContent = '人';
        peopleInput.placeholder = '0';
        control.append(peopleInput, unit);
        inline.append(label, control);
        bandField.querySelector('.choice-row')?.append(inline);
      }
      peopleField.remove();
    }

    // 會場中的執行項目改放到禮儀安排最下方；百日、對年等後續追蹤仍留在會場分頁。
    const names = [
      'body_care', 'shroud', 'outside_board', 'canopy', 'ceremony_location',
      'decoration_style', 'photo_style', 'ceremony_offerings', 'maosha', 'large_lamp',
      'small_lamps', 'tour_bus', 'tower_car',
      'coffin_items', 'procession'
    ];
    const fields = names.map(name => fieldFor(venue, name)).filter(Boolean);
    if (fields.length) {
      const block = document.createElement('div');
      block.className = 'block venue-choice';
      const grid = document.createElement('div');
      grid.className = 'form-grid';
      fields.forEach(field => grid.append(field));
      block.append(grid);
      arrangement.append(block);
    }
  })();

(() => {
    const ceremony = document.querySelector('#ceremony');
    const venue = document.querySelector('#venue');
    // 紙紮庫錢歸入功德法事。
    const paperField = venue?.querySelector('[name="paper_offerings"]')?.closest('.field');
    if (ceremony && paperField) {
      let grid = ceremony.querySelector(':scope > .form-grid');
      if (!grid) {
        grid = document.createElement('div');
        grid.className = 'form-grid';
        ceremony.insertBefore(grid, ceremony.firstChild);
      }
      grid.prepend(paperField);
    }

    const offeringLabel = ceremony?.querySelector('[name="offering_meat"]')?.closest('.field')?.querySelector(':scope > label');
    offeringLabel?.classList.add('offering-label');
  })();

(() => {
    const replaceAncestorTablet = () => {
      const old = document.querySelector('#venue [name="ancestor_tablet"]');
      const field = old?.closest('.field');
      if (!old || !field || field.querySelector('.choice-row')) return;
      const value = old.value;
      const row = document.createElement('div');
      row.className = 'choice-row';
      row.innerHTML = '<label><input type="checkbox" name="ancestor_tablet" value="有">有</label><label><input type="checkbox" name="ancestor_tablet" value="無">無</label>';
      field.replaceChild(row, old);
      const selected = row.querySelector(`[value="${CSS.escape(value)}"]`);
      if (selected) selected.checked = true;
    };

    const replaceAncestorTower = () => {
      const old = document.querySelector('#venue [name="ancestor_tower"]');
      if (!old || old.tagName === 'SELECT') return;
      const select = document.createElement('select');
      select.name = 'ancestor_tower';
      select.innerHTML = '<option value="">請選擇</option><option>東</option><option>南</option><option>西</option>';
      if (old.value) {
        if (![...select.options].some(option => option.value === old.value)) select.insertAdjacentHTML('beforeend', `<option>${old.value}</option>`);
        select.value = old.value;
      }
      old.replaceWith(select);
    };

    replaceAncestorTablet();
    replaceAncestorTower();
  })();

(() => {
    const arrangement = document.querySelector('#arrangement');
    const venue = document.querySelector('#venue');
    if (!arrangement || !venue) return;
    const fieldFor = (root, name) => root.querySelector(`[name="${name}"]`)?.closest('.field');

    // 館外接板獨立為有／無，原「儀式進行」只保留儀式選項。
    const ritualField = fieldFor(arrangement, 'outside_board');
    const selectedOutsideBoardValues = ritualField
      ? [...ritualField.querySelectorAll('input[name="outside_board"]')].filter(input => input.checked).map(input => input.value)
      : [];
    if (ritualField) {
      ritualField.querySelectorAll('input[name="outside_board"]').forEach(input => input.closest('label')?.remove());
      const title = ritualField.querySelector(':scope > label');
      if (title) title.textContent = '儀式進行';
    }
    const bodyCareField = fieldFor(arrangement, 'body_care');
    if (bodyCareField && !arrangement.querySelector('.outside-board-field')) {
      const outside = document.createElement('div');
      outside.className = 'field outside-board-field venue-choice';
      outside.innerHTML = '<label>館外接板</label><div class="choice-row"><label><input type="checkbox" name="outside_board" value="有">有</label><label><input type="checkbox" name="outside_board" value="無">無</label></div>';
      outside.querySelectorAll('input').forEach(input => {
        input.checked = selectedOutsideBoardValues.includes(input.value);
      });
      bodyCareField.insertAdjacentElement('afterend', outside);
    }

    // 相片樣式與佈置樣式互換位置。
    const decoration = fieldFor(arrangement, 'decoration_style');
    const photo = fieldFor(arrangement, 'photo_style');
    if (decoration && photo && decoration.parentElement === photo.parentElement) decoration.parentElement.insertBefore(photo, decoration);

    const toCheckboxOptions = name => {
      const old = arrangement.querySelector(`[name="${name}"]`);
      const field = old?.closest('.field');
      if (!old || !field || field.querySelector('.choice-row')) return;
      const values = String(old.value || '').split(',').map(value => value.trim()).filter(Boolean);
      const row = document.createElement('div');
      row.className = 'choice-row';
      row.innerHTML = `<label><input type="checkbox" name="${name}" value="有">有</label><label><input type="checkbox" name="${name}" value="無">無</label>`;
      field.replaceChild(row, old);
      row.querySelectorAll('input').forEach(input => input.checked = values.includes(input.value));
    };
    toCheckboxOptions('maosha');
    toCheckboxOptions('large_lamp');

    // 陣頭改為可持續新增的清單；內容同時寫回隱藏欄位，以便儲存案件。
    const procession = arrangement.querySelector('[name="procession"]');
    const processionField = procession?.closest('.field');
    if (procession && processionField && !document.querySelector('#processionTable')) {
      const saved = procession.value;
      const hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = 'procession';
      const tableWrap = document.createElement('div');
      tableWrap.className = 'table-wrap';
      tableWrap.innerHTML = '<table class="data-table" id="processionTable"><thead><tr><th>陣頭</th><th></th></tr></thead><tbody></tbody></table>';
      const add = document.createElement('button');
      add.type = 'button'; add.className = 'add'; add.textContent = '＋ 新增陣頭';
      procession.replaceWith(hidden, tableWrap, add);
      const tbody = tableWrap.querySelector('tbody');
      const sync = () => { hidden.value = [...tbody.querySelectorAll('input[name="procession_item"]')].map(input => input.value).filter(Boolean).join('\n'); };
      const addRow = value => {
        const row = document.createElement('tr');
        row.innerHTML = `<td><input name="procession_item" value="${String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></td><td><button type="button" class="btn remove" style="padding:6px 9px">刪除</button></td>`;
        row.querySelector('input').addEventListener('input', sync);
        row.querySelector('.remove').addEventListener('click', () => { row.remove(); sync(); });
        tbody.append(row);
      };
      (saved ? saved.split('\n') : ['']).forEach(addRow);
      add.addEventListener('click', () => { addRow(''); });
      sync();
    }
  })();

(() => {
    const arrangement = document.querySelector('#arrangement');
    const venue = document.querySelector('#venue');
    if (!arrangement || !venue) return;
    const fieldFor = (root, name) => root.querySelector(`[name="${name}"]`)?.closest('.field');

    // 相片樣式採可複選的固定選項。
    const photoInput = arrangement.querySelector('[name="photo_style"]');
    const photoField = photoInput?.closest('.field');
    if (photoInput && photoField && !photoField.querySelector('.choice-row')) {
      const current = String(photoInput.value || '').split(',').map(value => value.trim()).filter(Boolean);
      const row = document.createElement('div');
      row.className = 'choice-row';
      row.innerHTML = '<label><input type="checkbox" name="photo_style" value="15吋">15 吋</label><label><input type="checkbox" name="photo_style" value="大圖">大圖</label><label><input type="checkbox" name="photo_style" value="無">無</label>';
      photoField.replaceChild(row, photoInput);
      row.querySelectorAll('input').forEach(input => input.checked = current.includes(input.value));
    }

    const lamps = fieldFor(arrangement, 'small_lamps');
    const lampsInput = lamps?.querySelector('[name="small_lamps"]');
    if (lampsInput) {
      lampsInput.type = 'text';
      lampsInput.removeAttribute('min');
      lampsInput.removeAttribute('step');
      lampsInput.pattern = '\\d*';
      lampsInput.placeholder = '0';
    }

    // 後續關懷：祖先牌位保留有／無外框，祖塔改回可自由填寫。
    const tabletField = fieldFor(venue, 'ancestor_tablet');
    tabletField?.classList.add('aftercare-choice');
    if (tabletField && !venue.querySelector('[name="ancestor_tablet_address"]')) {
      const addressField = document.createElement('div');
      addressField.className = 'field ancestor-tablet-address-field';
      addressField.innerHTML = '<label>牌位地址</label><input name="ancestor_tablet_address">';
      tabletField.after(addressField);
    }
    const ancestorTower = venue.querySelector('[name="ancestor_tower"]');
    if (ancestorTower?.tagName === 'SELECT') {
      const input = document.createElement('input');
      input.name = 'ancestor_tower';
      input.value = ancestorTower.value;
      ancestorTower.replaceWith(input);
    }

    const notesField = fieldFor(venue, 'notes');
    const notesLabel = notesField?.querySelector(':scope > label');
    if (notesLabel) notesLabel.textContent = '服務履歷';

    const notes = notesField?.querySelector('textarea[name="notes"]');
    if (notes) {
      configureAutoGrowingTextarea(notes);
    }

    // 服務履歷獨立成分頁，欄位本身仍保留在案件表單內，沿用既有儲存與載入。
    const tabs = document.querySelector('.section > .tabs');
    const venueTab = tabs?.querySelector('[data-tab="venue"]');
    const caseForm = document.getElementById('caseForm');
    if (tabs && venueTab && caseForm && notesField && !document.getElementById('service-history-pane')) {
      const historyTab = document.createElement('button');
      historyTab.type = 'button';
      historyTab.dataset.tab = 'service-history-pane';
      historyTab.textContent = '服務履歷';
      venueTab.after(historyTab);

      const historyPane = document.createElement('div');
      historyPane.id = 'service-history-pane';
      historyPane.className = 'pane service-history-pane';
      const historyGrid = document.createElement('div');
      historyGrid.className = 'form-grid';
      historyGrid.append(notesField);
      historyPane.append(historyGrid);
      document.getElementById('venue')?.after(historyPane);
    }
  })();

(() => {
    const field = document.querySelector('#ceremony [name="paper_offerings"]')?.closest('.field');
    const original = field?.querySelector('[name="paper_offerings"]');
    if (!field || !original || document.querySelector('#paperItemsTable')) return;

    const title = field.querySelector(':scope > label');
    if (title) title.textContent = '紙紮項目';
    const existing = original.dataset.paperItemsValue ?? original.value;
    const hidden = document.createElement('input');
    hidden.type = 'hidden';
    hidden.name = 'paper_offerings';
    const tableWrap = document.createElement('div');
    tableWrap.className = 'table-wrap';
    tableWrap.innerHTML = '<table class="data-table" id="paperItemsTable"><thead><tr><th>紙紮項目</th><th></th></tr></thead><tbody></tbody></table>';
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add';
    add.textContent = '＋ 新增紙紮項目';
    original.replaceWith(hidden, tableWrap, add);

    const tbody = tableWrap.querySelector('tbody');
    const currentItems = () => [...tbody.querySelectorAll('input[name="paper_item"]')]
      .map(input => String(input.value || '').trim())
      .filter(Boolean);
    const sync = () => { hidden.value = currentItems().join('\n'); };
    const addRow = value => {
      const row = document.createElement('tr');
      row.innerHTML = `<td><input name="paper_item" value="${String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></td><td><button type="button" class="btn remove" style="padding:6px 9px">刪除</button></td>`;
      row.querySelector('input').addEventListener('input', sync);
      row.querySelector('.remove').addEventListener('click', () => { row.remove(); sync(); });
      tbody.append(row);
    };
    const loadRows = value => {
      const values = Array.isArray(value)
        ? value.map(item => String(item ?? ''))
        : String(value ?? '').split(/\r?\n/);
      tbody.innerHTML = '';
      (values.some(item => item !== '') ? values.filter(item => item !== '') : ['']).forEach(addRow);
      sync();
    };
    window.__loadPaperItems = loadRows;
    loadRows(existing);
    add.addEventListener('click', () => { addRow(''); });
  })();

(() => {
    const old = document.querySelector('#arrangement [name="condolence_money"]');
    const field = old?.closest('.field');
    if (!old || !field || field.querySelector('.choice-row')) return;
    const values = String(old.value || '').split(',').map(value => value.trim()).filter(Boolean);
    const row = document.createElement('div');
    row.className = 'choice-row';
    row.innerHTML = '<label><input type="checkbox" name="condolence_money" value="有">有</label><label><input type="checkbox" name="condolence_money" value="無">無</label>';
    field.replaceChild(row, old);
    row.querySelectorAll('input').forEach(input => input.checked = values.includes(input.value));
  })();

document.querySelector('#basic [name="religion"]')?.closest('.field')?.classList.add('religion-compact');

(() => {
    const ceremony = document.querySelector('#ceremony');
    if (!ceremony) return;
    const paperField = ceremony.querySelector('#paperItemsTable')?.closest('.field');
    if (!paperField) return;
    paperField.classList.remove('wide');
    paperField.classList.add('paper-compact');

    // 建立可新增的庫錢數量欄位，內容同步寫入隱藏欄位供案件儲存。
    if (!document.querySelector('#paperMoneyTable')) {
      const moneyField = document.createElement('div');
      moneyField.className = 'field paper-compact paper-money-row';
      moneyField.innerHTML = '<label>庫錢</label><input type="hidden" name="paper_money"><div class="table-wrap"><table class="data-table" id="paperMoneyTable"><thead><tr><th>日期</th><th>數量</th><th>地點</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="add">＋ 新增庫錢</button>';
      paperField.insertAdjacentElement('afterend', moneyField);
    }
    const table = document.querySelector('#paperMoneyTable');
    const field = table.closest('.field');
    const hidden = field.querySelector('[name="paper_money"]');
    const tbody = table.querySelector('tbody');
    const collectRows = () => [...tbody.rows].map(row => {
        const date = row.querySelector('[name="paper_money_date"]')?.value || '';
        const quantity = row.querySelector('[name="paper_money_item"]')?.value || '';
        const location = row.querySelector('[name="paper_money_location"]')?.value || '';
        return { date, quantity, location };
      }).filter(item => item.date || item.quantity || item.location);
    const sync = () => {
      hidden.value = collectRows()
        .map(item => [item.date, item.quantity, item.location].join('|'))
        .join('\n');
    };
    const addRow = values => {
      const row = document.createElement('tr');
      row.innerHTML = '<td><input type="text" name="paper_money_date" placeholder="YYY/MM/DD" inputmode="numeric" pattern="\\d{3}[/-]\\d{1,2}[/-]\\d{1,2}"></td><td><input type="number" min="0" inputmode="numeric" name="paper_money_item"></td><td><input name="paper_money_location"></td><td><button type="button" class="btn remove" style="padding:6px 9px">刪除</button></td>';
      row.querySelector('[name="paper_money_date"]').value = values?.date || '';
      row.querySelector('[name="paper_money_item"]').value = values?.quantity || '';
      row.querySelector('[name="paper_money_location"]').value = values?.location || '';
      row.querySelectorAll('input').forEach(input => input.addEventListener('input', sync));
      row.querySelectorAll('input').forEach(input => input.addEventListener('change', sync));
      row.querySelector('.remove').addEventListener('click', () => { row.remove(); sync(); });
      tbody.append(row);
    };

    const normalizeRows = value => {
      if (Array.isArray(value)) {
        return value.map(item => typeof item === 'object' && item
          ? {
              date: String(item.date || ''),
              quantity: String(item.quantity || ''),
              location: String(item.location || '')
            }
          : { date: '', quantity: String(item || ''), location: '' });
      }
      return String(value || '').split(/\r?\n/).filter(Boolean).map(line => {
        const parts = line.split('|');
        return parts.length >= 3
          ? { date: parts[0] || '', quantity: parts[1] || '', location: parts.slice(2).join('|') }
          : { date: '', quantity: line, location: '' };
      });
    };
    const loadRows = value => {
      const values = normalizeRows(value);
      tbody.innerHTML = '';
      (values.length ? values : [{}]).forEach(addRow);
      sync();
    };

    loadRows(savedDraft?.paperMoney ?? savedDraft?.fields?.paper_money);
    field.querySelector('.add').addEventListener('click', () => addRow({}));
    window.__loadPaperMoney = loadRows;
    window.__collectPaperMoney = collectRows;
  })();

(() => {
    const people = document.querySelector('#arrangement [name="band_people"]');
    if (people) {
      people.max = '99';
      people.setAttribute('aria-label', '樂隊人數');
    }
  })();

(() => {
    const arrangement = document.querySelector('#arrangement');
    if (!arrangement) return;
    const fieldFor = name => arrangement.querySelector(`[name="${name}"]`)?.closest('.field');
    const dress = fieldFor('mourning_dress');
    const band = fieldFor('band');
    const hearse = fieldFor('hearse');
    const doubleTowel = fieldFor('double_towel');
    const food = fieldFor('food_note');
    const grid = dress?.closest('.form-grid');
    if (!grid || !band || !hearse || !doubleTowel) return;

    grid.classList.add('service-layout-grid');
    dress.classList.add('service-dress');
    band.classList.add('service-band');
    doubleTowel.classList.add('service-double-towel');
    hearse.classList.add('service-hearse');
    food?.classList.add('service-food');
    [dress, band, doubleTowel, hearse, food].filter(Boolean).forEach(field => grid.append(field));
  })();

// 手機版從左側開啟導覽，收合時不占用表單寬度。
(() => {
  const sidebar = document.querySelector('.sidebar');
  const main = document.querySelector('.main');
  const brand = sidebar?.querySelector('.brand');
  const nav = sidebar?.querySelector('.nav');
  if (!brand || !main || !nav || sidebar.querySelector('.mobile-nav-toggle')) return;

  const mobile = window.matchMedia('(max-width: 850px), (orientation: landscape) and (max-width: 1024px) and (max-height: 600px)');
  const backdrop = document.createElement('div');
  backdrop.className = 'mobile-nav-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  sidebar.before(backdrop);
  const header = document.createElement('div');
  header.className = 'mobile-nav-header';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'mobile-nav-toggle';
  nav.id ||= 'caseNavigation';
  toggle.setAttribute('aria-controls', nav.id);
  brand.before(header);
  header.append(brand, toggle);

  const setOpen = open => {
    const expanded = mobile.matches && open;
    sidebar.classList.toggle('mobile-collapsed', mobile.matches && !expanded);
    document.documentElement.classList.toggle('mobile-nav-open', expanded);
    main.inert = expanded;
    toggle.setAttribute('aria-expanded', String(expanded || !mobile.matches));
    toggle.setAttribute('aria-label', expanded ? '收合選單' : '展開選單');
    toggle.textContent = expanded ? '×' : '☰';
  };

  toggle.addEventListener('click', () => setOpen(sidebar.classList.contains('mobile-collapsed')));
  const dismiss = () => {
    setOpen(false);
    toggle.focus({ preventScroll: true });
  };
  backdrop.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobile.matches && !sidebar.classList.contains('mobile-collapsed')) dismiss();
  });
  // 案件按鈕會攔截冒泡，先解除背景鎖定，讓搜尋欄等目標可以取得焦點。
  sidebar.addEventListener('click', event => {
    if (mobile.matches && event.target.closest('button:not(.mobile-nav-toggle)')) setOpen(false);
  }, true);
  mobile.addEventListener('change', () => setOpen(false));
  setOpen(false);
})();

(() => {
  const tabs = document.querySelector('.tabs');
  const tabSection = tabs?.parentElement;
  if (!tabs || !tabSection) return;

  const uploadTab = document.createElement('button');
  uploadTab.type = 'button';
  uploadTab.dataset.tab = 'upload-files-pane';
  uploadTab.textContent = '檔案上傳';

  const uploadPane = document.createElement('section');
  uploadPane.id = 'upload-files-pane';
  uploadPane.className = 'pane';
  uploadPane.innerHTML = `
    <div class="upload-card">
      <h2 class="section-title">檔案上傳</h2>
      <p class="hint">請選擇要附在本案件的圖片、文件或 PDF；單一檔案上限 6 MB，按下「儲存案件」後會上傳到雲端。</p>
      <label class="upload-picker" for="case-attachment-input">選擇檔案</label>
      <input id="case-attachment-input" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,.pdf,.doc,.docx,.xls,.xlsx">
      <p class="upload-save-status" role="status" aria-live="polite"></p>
      <ul id="case-attachment-list"><li class="empty">尚未選擇檔案</li></ul>
    </div>
  `;

  tabs.append(uploadTab);
  tabSection.append(uploadPane);

  const input = uploadPane.querySelector('#case-attachment-input');
  const list = uploadPane.querySelector('#case-attachment-list');
  const uploadStatus = uploadPane.querySelector('.upload-save-status');
  const bucketName = 'case-attachments';
  const maxFileSize = 6 * 1024 * 1024;
  let attachments = [];
  let removedPaths = new Set();

  const setUploadStatus = (message = '', isError = false) => {
    uploadStatus.textContent = message;
    uploadStatus.classList.toggle('error', isError);
  };

  const attachmentName = attachment => attachment.name || attachment.file?.name || '未命名檔案';
  const attachmentType = attachment => attachment.type || attachment.file?.type || 'application/octet-stream';
  const storedAttachment = attachment => ({
    name: attachmentName(attachment),
    size: Number(attachment.size || attachment.file?.size || 0),
    type: attachmentType(attachment),
    path: String(attachment.path || ''),
    uploadedAt: attachment.uploadedAt || new Date().toISOString()
  });
  const safePathPart = value => String(value || '')
    .normalize('NFKC')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'file';

  const syncInput = () => {
    try {
      const transfer = new DataTransfer();
      attachments.filter(item => item.file).forEach(item => transfer.items.add(item.file));
      input.files = transfer.files;
    } catch {
      input.value = '';
    }
  };

  const renderAttachments = () => {
    list.replaceChildren();
    if (!attachments.length) {
      const empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = '尚未選擇檔案';
      list.append(empty);
      return;
    }

    attachments.forEach((attachment, index) => {
      const item = document.createElement('li');
      item.className = 'attachment-row';

      const name = document.createElement('span');
      name.className = 'attachment-name';
      name.textContent = attachmentName(attachment);
      name.title = attachmentName(attachment);
      const meta = document.createElement('small');
      meta.className = 'attachment-meta';
      meta.textContent = attachment.file ? '等待儲存上傳' : '已儲存';
      name.append(meta);

      const review = document.createElement('button');
      review.type = 'button';
      review.className = 'attachment-action';
      review.textContent = '檢閱';
      review.addEventListener('click', async () => {
        const type = attachmentType(attachment);
        const previewable = type.startsWith('image/') || type === 'application/pdf';
        if (attachment.url) {
          if (previewable) window.open(attachment.url, '_blank', 'noopener');
          else {
            const link = document.createElement('a');
            link.href = attachment.url;
            link.download = attachmentName(attachment);
            link.click();
          }
          return;
        }
        const client = window.funeralCloud?.client;
        if (!client || !attachment.path) {
          setUploadStatus('附件尚未連上雲端，請重新登入後再試。', true);
          return;
        }
        const previewWindow = previewable ? window.open('about:blank', '_blank') : null;
        review.disabled = true;
        try {
          const { data, error } = await client.storage
            .from(bucketName)
            .createSignedUrl(attachment.path, 120, { download: !previewable });
          if (error) throw error;
          if (previewWindow) previewWindow.location.href = data.signedUrl;
          else {
            const link = document.createElement('a');
            link.href = data.signedUrl;
            link.download = attachmentName(attachment);
            link.target = '_blank';
            link.click();
          }
        } catch (error) {
          previewWindow?.close();
          setUploadStatus(`附件開啟失敗：${error?.message || '未知錯誤'}`, true);
        } finally {
          review.disabled = false;
        }
      });

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'attachment-action attachment-delete';
      removeButton.textContent = '刪除';
      removeButton.setAttribute('aria-label', `刪除檔案 ${attachmentName(attachment)}`);
      removeButton.addEventListener('click', () => {
        if (attachment.url) URL.revokeObjectURL(attachment.url);
        if (attachment.path) removedPaths.add(attachment.path);
        attachments.splice(index, 1);
        syncInput();
        renderAttachments();
        markCaseDirty();
        setUploadStatus('附件已移除；按下「儲存案件」後完成更新。');
      });

      item.append(name, review, removeButton);
      list.append(item);
    });
  };

  const clearAttachments = () => {
    attachments.forEach(item => { if (item.url) URL.revokeObjectURL(item.url); });
    attachments = [];
    removedPaths = new Set();
    input.value = '';
    setUploadStatus('');
    renderAttachments();
  };

  const loadAttachments = savedAttachments => {
    attachments.forEach(item => { if (item.url) URL.revokeObjectURL(item.url); });
    attachments = (Array.isArray(savedAttachments) ? savedAttachments : [])
      .filter(item => item && item.path && item.name)
      .map(item => storedAttachment(item));
    removedPaths = new Set();
    input.value = '';
    setUploadStatus('');
    renderAttachments();
  };

  const prepareAttachmentsForSave = async caseNo => {
    const pending = attachments.filter(item => item.file);
    if (!pending.length) return attachments.map(storedAttachment);

    const client = window.funeralCloud?.client;
    const companyId = window.funeralCloud?.companyId;
    if (!client || !companyId) throw new Error('雲端尚未連線，附件尚未儲存。請重新登入後再試。');
    if (window.funeralCloud?.readOnly) throw new Error('此帳號僅可瀏覽，不能上傳附件。');

    setUploadStatus(`正在上傳 ${pending.length} 個附件…`);
    uploadPane.classList.add('is-uploading');
    const uploadedPaths = [];
    const nextAttachments = [];
    try {
      for (const attachment of attachments) {
        if (!attachment.file) {
          nextAttachments.push(storedAttachment(attachment));
          continue;
        }
        const path = `${companyId}/${safePathPart(caseNo)}/${crypto.randomUUID()}-${safePathPart(attachment.file.name)}`;
        const { error } = await client.storage.from(bucketName).upload(path, attachment.file, {
          contentType: attachment.file.type || 'application/octet-stream',
          cacheControl: '3600',
          upsert: false
        });
        if (error) throw error;
        uploadedPaths.push(path);
        nextAttachments.push({
          name: attachment.file.name,
          size: attachment.file.size,
          type: attachment.file.type || 'application/octet-stream',
          path,
          uploadedAt: new Date().toISOString()
        });
      }
      attachments.forEach(item => { if (item.url) URL.revokeObjectURL(item.url); });
      attachments = nextAttachments;
      syncInput();
      renderAttachments();
      setUploadStatus(`已上傳 ${pending.length} 個附件。`);
      return attachments.map(storedAttachment);
    } catch (error) {
      if (uploadedPaths.length) {
        await client.storage.from(bucketName).remove(uploadedPaths).catch(() => {});
      }
      setUploadStatus(`附件上傳失敗：${error?.message || '未知錯誤'}`, true);
      throw error;
    } finally {
      uploadPane.classList.remove('is-uploading');
    }
  };

  const commitRemovedAttachments = async () => {
    if (!removedPaths.size) return '';
    const client = window.funeralCloud?.client;
    if (!client) return '雲端尚未連線，舊附件暫時無法刪除。';
    const paths = [...removedPaths];
    const { error } = await client.storage.from(bucketName).remove(paths);
    if (error) return error.message || '舊附件刪除失敗';
    removedPaths.clear();
    return '';
  };

  window.__loadCaseAttachments = loadAttachments;
  window.__prepareCaseAttachmentsForSave = prepareAttachmentsForSave;
  window.__commitRemovedCaseAttachments = commitRemovedAttachments;

  input.addEventListener('change', () => {
    [...input.files].forEach(file => {
      if (file.size > maxFileSize) {
        setUploadStatus(`「${file.name}」超過 6 MB，請縮小檔案後再上傳。`, true);
        return;
      }
      const duplicate = attachments.some(item =>
        attachmentName(item) === file.name &&
        Number(item.size || item.file?.size || 0) === file.size
      );
      if (!duplicate) attachments.push({
        file,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        url: URL.createObjectURL(file)
      });
    });
    syncInput();
    renderAttachments();
    markCaseDirty();
    if (attachments.some(item => item.file)) setUploadStatus('附件等待儲存上傳。');
  });

  document.getElementById('caseForm')?.addEventListener('reset', () => {
    window.setTimeout(clearAttachments, 0);
  });
  loadAttachments(savedDraft?.attachments);
})();

(() => {
  const nav = document.querySelector('.sidebar .nav');
  const formSection = document.querySelector('.section');
  if (!nav || !formSection) return;
  const overviewButton = document.createElement('button');
  overviewButton.type = 'button';
  overviewButton.id = 'dueCasesButton';
  overviewButton.textContent = '⌂　即將到期';
  nav.prepend(overviewButton);

  const overview = document.createElement('section');
  overview.className = 'case-overview-view';
  overview.innerHTML = `
    <div class="overview-cards"></div>
    <div class="overview-list">
      <h2>即將到期</h2>
      <div class="overview-list-content"></div>
    </div>
  `;
  formSection.before(overview);
})();

(() => {
  const arrangement = document.getElementById('arrangement');
  const largeLamp = arrangement?.querySelector('[name="large_lamp"]')?.closest('.field');
  if (!arrangement || !largeLamp || arrangement.querySelector('.new-filial-staff-field')) return;

  const field = document.createElement('div');
  field.className = 'field new-filial-staff-field';
  field.innerHTML = `
    <label>孝杖</label>
    <div class="choice-row">
      <label class="filial-staff-option">
        <input name="filial_son_enabled" type="checkbox">
        孝男
        <input class="filial-staff-short-input" name="filial_son_value" type="text" maxlength="2" placeholder="0" aria-label="孝男欄位">
      </label>
      <label class="filial-staff-option">
        <input name="eldest_grandson_enabled" type="checkbox">
        長孫
        <input class="filial-staff-short-input" name="eldest_grandson_value" type="text" maxlength="2" placeholder="0" aria-label="長孫欄位">
      </label>
      <label class="filial-staff-option">
        <input name="filial_staff_none" type="checkbox">
        無
      </label>
    </div>
  `;
  largeLamp.insertAdjacentElement('afterend', field);

  if (savedDraft?.fields) {
    ['filial_son_enabled', 'eldest_grandson_enabled', 'filial_staff_none'].forEach(name => {
      field.querySelector(`[name="${name}"]`).checked = Boolean(savedDraft.fields[name]);
    });
    ['filial_son_value', 'eldest_grandson_value'].forEach(name => {
      field.querySelector(`[name="${name}"]`).value = savedDraft.fields[name] || '';
    });
  }
})();

(() => {
  const caseForm = document.getElementById('caseForm');
  const formSaveButton = document.getElementById('saveTop');
  let savingCase = false;
  if (!caseForm || !formSaveButton) return;

  const showSaveStatus = (message, isError = false) => {
    const status = document.getElementById('status');
    if (!status) return;
    status.textContent = message;
    status.style.background = isError ? '#9f2d2d' : '#163f3b';
    status.classList.add('show');
    window.setTimeout(() => status.classList.remove('show'), 2600);
  };

  const showSaveButtonFeedback = (button, state) => {
    if (!button) return;
    if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent.trim();
    if (button.__saveFeedbackTimer) window.clearTimeout(button.__saveFeedbackTimer);
    button.classList.remove('is-saving', 'is-saved', 'is-save-error');
    if (state === 'saving') {
      button.classList.add('is-saving');
      button.textContent = '儲存中…';
      return;
    }
    button.classList.add(state === 'saved' ? 'is-saved' : 'is-save-error');
    button.textContent = state === 'saved' ? '已儲存 ✓' : '請檢查欄位';
    button.__saveFeedbackTimer = window.setTimeout(() => {
      button.classList.remove('is-saving', 'is-saved', 'is-save-error');
      button.textContent = button.dataset.defaultLabel || '儲存案件';
    }, 3000);
  };

  const validateRequiredCaseFields = () => {
    const requiredFields = [
      [caseForm.elements.case_name, '案名'],
      [caseForm.elements.case_no, '案件編號']
    ];
    const missingFields = requiredFields.filter(([control]) =>
      !String(control?.value || '').trim()
    );
    if (!missingFields.length) return true;

    document.querySelector('.tabs button[data-tab="basic"]')?.click();
    const [firstMissing] = missingFields[0];
    firstMissing?.focus();
    firstMissing?.reportValidity();
    showSaveStatus(`請先填寫${missingFields.map(([, label]) => label).join('與')}`, true);
    return false;
  };

  const saveCase = async (triggerButton = formSaveButton) => {
    if (savingCase) return false;
    showSaveButtonFeedback(triggerButton, 'saving');
    if (typeof window.validateAllCaseDates === 'function' && !window.validateAllCaseDates()) {
      showSaveStatus('日期格式必須是 YYY/MM/DD', true);
      showSaveButtonFeedback(triggerButton, 'error');
      return false;
    }
    // 畫面只將案名與案件編號標示為必填，所以不應讓其他非必填欄位的
    // 瀏覽器驗證狀態阻擋整筆案件儲存。日期仍由上方的專用驗證處理。
    if (!validateRequiredCaseFields()) {
      showSaveButtonFeedback(triggerButton, 'error');
      return false;
    }

    savingCase = true;
    if (triggerButton) triggerButton.disabled = true;
    try {
      const data = collect();
      data.fields.case_no = String(data.fields.case_no || '').trim();
      data.fields.case_name = String(data.fields.case_name || '').trim();
      data.attachments = typeof window.__prepareCaseAttachmentsForSave === 'function'
        ? await window.__prepareCaseAttachmentsForSave(data.fields.case_no)
        : [];
      data.saved_at = new Date().toISOString();

      localStorage.setItem(draftKey, JSON.stringify(data));

      const records = readRecords();
      const editingCaseNo = String(window.__editingCaseNo || '').trim();
      const existingIndex = records.findIndex(record =>
        String(record?.fields?.case_no || '').trim() === (editingCaseNo || data.fields.case_no)
      );
      if (existingIndex >= 0) records[existingIndex] = data;
      else records.push(data);
      localStorage.setItem(recordsKey, JSON.stringify(records));
      document.dispatchEvent(new CustomEvent('funeral:case-saved'));
      const attachmentDeleteWarning = typeof window.__commitRemovedCaseAttachments === 'function'
        ? await window.__commitRemovedCaseAttachments()
        : '';
      if (editingCaseNo) {
        window.__editingCaseNo = data.fields.case_no;
        window.__markArchiveCaseActive?.(data.fields.case_no);
        window.__refreshCurrentCaseWordExport?.();
        syncEditCaseTitle();
      }

      markCaseSaved();
      showSaveStatus(attachmentDeleteWarning
        ? `案件已儲存；舊附件清理失敗：${attachmentDeleteWarning}`
        : `案件 ${data.fields.case_no} 已儲存`);
      showSaveButtonFeedback(triggerButton, 'saved');
      return true;
    } catch (error) {
      console.error('儲存案件失敗', error);
      showSaveStatus(`儲存失敗：${error?.message || '未知錯誤'}`, true);
      showSaveButtonFeedback(triggerButton, 'error');
      return false;
    } finally {
      savingCase = false;
      if (triggerButton) triggerButton.disabled = false;
    }
  };

  window.save = saveCase;
  formSaveButton?.addEventListener('click', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    saveCase(formSaveButton);
  });

  caseForm.addEventListener('submit', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    saveCase(event.submitter || formSaveButton);
  }, true);
})();

(() => {
  const caseForm = document.getElementById('caseForm');
  if (!caseForm) return;

  const dateNamePattern = /(date|day|anniversary)/i;
  const nonDateNames = new Set(['date_selection']);
  const isDateInput = input =>
    input instanceof HTMLInputElement &&
    input.type !== 'time' &&
    !nonDateNames.has(input.name || '') &&
    !/^selection_lunar_/.test(input.name || '') &&
    (
      input.type === 'date' ||
      input.placeholder === 'YYY/MM/DD' ||
      input.placeholder === 'YYYY/MM/DD' ||
      dateNamePattern.test(input.name || '')
    );

  const formatDateCharacters = input => {
    if (input.type === 'date') {
      const current = input.value;
      input.type = 'text';
      if (current) input.value = current.replaceAll('-', '/');
    }
    let rawValue = String(input.value || '');
    const legacy = rawValue.replace(/\D/g, '').match(/^(\d{4})(\d{2})(\d{2})$/);
    if (legacy && Number(legacy[1]) >= 1912) {
      rawValue = `${String(Number(legacy[1]) - 1911).padStart(3, '0')}${legacy[2]}${legacy[3]}`;
    }
    const yearDigits = 3;
    const digits = rawValue.replace(/\D/g, '').slice(0, yearDigits + 4);
    let formattedValue = digits;
    if (digits.length > yearDigits && digits.length <= yearDigits + 2) {
      formattedValue = `${digits.slice(0, yearDigits)}/${digits.slice(yearDigits)}`;
    } else if (digits.length > yearDigits + 2) {
      formattedValue = `${digits.slice(0, yearDigits)}/${digits.slice(yearDigits, yearDigits + 2)}/${digits.slice(yearDigits + 2)}`;
    }
    if (input.value !== formattedValue) {
      input.value = formattedValue;
      if (document.activeElement === input) {
        input.setSelectionRange(formattedValue.length, formattedValue.length);
      }
    }
  };

  const isRealDate = value => {
    const raw = String(value || '').trim();
    const packed = raw.match(/^(\d{3})(\d{2})(\d{2})$/);
    const match = packed || raw.match(/^(\d{3})[\/-](\d{2})[\/-](\d{2})$/);
    if (!match) return false;
    const enteredYear = Number(match[1]);
    const year = enteredYear + 1911;
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    return enteredYear >= 1 &&
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day;
  };

  const isYearOnlyDate = (input, value) => {
    if (input.name !== 'selection_solar_birth') return false;
    const raw = String(value || '').trim();
    const match = raw.match(/^(\d{3})(?:[\/-]00[\/-]00|0000)$/);
    return Boolean(match && Number(match[1]) >= 1);
  };

  const validateDate = input => {
    const value = input.value.trim();
    const valid = !value || isRealDate(value) || isYearOnlyDate(input, value);
    input.setCustomValidity(valid ? '' : '請輸入有效日期，格式必須是 YYY/MM/DD，例如 115/07/23');
    input.classList.toggle('date-invalid', !valid);
    return valid;
  };

  const prepareDate = input => {
    if (!isDateInput(input)) return;
    input.classList.add('exact-date-input');
    input.placeholder = input.name === 'funeral_date'
      ? '輸入國曆日期，如0690812'
      : 'YYY/MM/DD';
    input.inputMode = prefersMobileDateKeyboard() ? 'numeric' : 'text';
    input.maxLength = 9;
    input.minLength = 7;
    input.pattern = '(?:\\d{3}[\\/-]\\d{2}[\\/-]\\d{2}|\\d{7})';
    formatDateCharacters(input);
    validateDate(input);
  };

  // 讓遷葬等獨立表單也能沿用完全相同的民國日期輸入與檢核規則。
  window.__prepareExactDateInput = prepareDate;
  window.__formatExactDateInput = formatDateCharacters;
  window.__validateExactDateInput = validateDate;

  window.prepareAllCaseDates = () => {
    caseForm.querySelectorAll('input').forEach(prepareDate);
  };

  window.validateAllCaseDates = () => {
    let valid = true;
    let firstInvalid = null;
    caseForm.querySelectorAll('input').forEach(input => {
      if (!isDateInput(input)) return;
      formatDateCharacters(input);
      if (!validateDate(input)) {
        valid = false;
        if (!firstInvalid) firstInvalid = input;
      }
    });
    if (firstInvalid) {
      const pane = firstInvalid.closest('.pane');
      if (pane && !pane.classList.contains('active')) {
        const tab = document.querySelector(`.tabs button[data-tab="${pane.id}"]`);
        tab?.click();
      }
      firstInvalid.reportValidity();
      firstInvalid.focus();
    }
    return valid;
  };

  caseForm.addEventListener('input', event => {
    if (event.isComposing) return;
    if (!isDateInput(event.target)) return;
    formatDateCharacters(event.target);
    validateDate(event.target);
    window.refreshBasicLunarDates?.();
  }, true);

  caseForm.addEventListener('blur', event => {
    if (isDateInput(event.target)) validateDate(event.target);
  }, true);

  const observer = new MutationObserver(() => window.prepareAllCaseDates());
  observer.observe(caseForm, { childList: true, subtree: true });
  window.prepareAllCaseDates();
})();

// 案件狀態只在新增／編輯案件時顯示，其他主畫面不占用標題空間。
(() => {
  const title = document.querySelector('.top h1');
  const status = document.getElementById('caseStatus');
  if (!title || !status) return;
  const refreshVisibility = () => {
    status.hidden = !/^(新增案件|編輯案件|新增遷葬案件|編輯遷葬案件)/.test(title.textContent.trim());
  };
  new MutationObserver(refreshVisibility).observe(title, {
    childList: true,
    characterData: true,
    subtree: true
  });
  refreshVisibility();
})();

(() => {
  const populateFormDirectly = record => {
    const form = document.getElementById('caseForm');
    if (!form || !record) throw new Error('找不到案件表單或案件資料');
    const archiveSelection = document.querySelector('.case-archive-navigation button.archive-active');
    window.__editingCaseNo = String(record?.fields?.case_no || '').trim();
    window.__markArchiveCaseActive?.(window.__editingCaseNo);
    window.__refreshCurrentCaseWordExport?.();
    HTMLFormElement.prototype.reset.call(form);

    restoreLegacyData(record);
    ['contacts', 'schedules', 'vendorsTable'].forEach(id => {
      const body = document.querySelector(`#${id} tbody`);
      if (body) body.innerHTML = '';
    });

    Object.entries(record.fields || {}).forEach(([name, value]) => {
      if (applyStoredChoiceValue(form, name, value)) return;
      const control = form.elements[name];
      if (control) control.value = value ?? '';
    });
    syncOptionalTextChoiceStates(record.fields || {});
    window.__loadPaperItems?.(
      Array.isArray(record.paperItems) ? record.paperItems : record.fields?.paper_offerings
    );
    window.__loadPaperMoney?.(
      Array.isArray(record.paperMoney) ? record.paperMoney : record.fields?.paper_money
    );
    refreshBasicTimeBranches(form);

    const appendRows = (tableId, items) => {
      if (!document.querySelector(`#${tableId} tbody`)) return;
      (Array.isArray(items) ? items : []).forEach(item => addRow(tableId, item));
    };
    appendRows('contacts', record.contacts);
    appendRows('schedules', record.schedules);
    appendRows('vendorsTable', record.vendors);
    window.setTimeout(() => window.__loadCaseAttachments?.(record.attachments), 0);
    // Editing an existing case must preserve deleted vendor rows.
    // Default vendor items are only seeded when a brand-new case is created.
    fillDefaults({ seedVendors: false });
    refreshAutoGrowingTextarea(form.elements.notes);

    const dateSelectionBody = document.querySelector('#dateSelectionTable tbody');
    if (dateSelectionBody) {
      dateSelectionBody.innerHTML = '';
      (Array.isArray(record.dateSelections) ? record.dateSelections : [])
        .filter(item => item && [item.title, item.name, item.lunarBirth, item.solarBirth]
          .some(value => String(value || '').trim()))
        .forEach(item => window.__addDateSelection?.(item));
    }
    [...document.querySelectorAll('#schedules tbody tr.schedule-main-row')].forEach((row, index) => {
      row.dataset.lineOrdered = record.scheduleOrders?.[index] ? 'true' : 'false';
    });

    window.__closeAllAppViews();
    const section = document.querySelector('.section');
    if (section) section.style.display = '';

    syncEditCaseTitle();

    selectCaseTab(caseTabs.querySelector('[data-tab="basic"]'));

    document.querySelectorAll('.sidebar .nav button').forEach(button => {
      button.classList.toggle('active', !archiveSelection && button.id === 'newCaseButton');
    });
    archiveSelection?.classList.add('archive-active');

    window.prepareAllCaseDates?.();
    window.refreshBasicLunarDates?.();
    window.__syncDateCaseSummary?.();
    const customSortToggle = document.getElementById('customSortToggle');
    if (customSortToggle) customSortToggle.hidden = false;
    window.setTimeout(() => {
      window.__syncDateCaseSummary?.();
      window.__refreshVenueLunarLabels?.();
      markCaseSaved();
    }, 0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  window.__openCaseForEdit = populateFormDirectly;

  const showError = error => {
    console.error('編輯案件失敗', error);
    const status = document.getElementById('status');
    if (!status) return;
    status.textContent = `開啟案件失敗：${error?.message || '未知錯誤'}`;
    status.style.background = '#9f2d2d';
    status.classList.add('show');
    window.setTimeout(() => status.classList.remove('show'), 3500);
  };

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('.case-list-view .case-list-row button:not(.delete-case):not(.export-word-case)');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();

    try {
      const row = button.closest('.case-list-row');
      const record = row ? recordForRow(row) : null;
      if (!record) throw new Error('找不到這筆已儲存案件');
      populateFormDirectly(record);
    } catch (error) {
      showError(error);
    }
  }, true);

})();

(() => {
  const showMessage = (text, isError = false) => {
    const status = document.getElementById('status');
    if (!status) return;
    status.textContent = text;
    status.style.background = isError ? '#9f2d2d' : '#163f3b';
    status.classList.add('show');
    window.setTimeout(() => status.classList.remove('show'), 2600);
  };

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('.case-list-view .delete-case');
    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const row = button.closest('.case-list-row');
    const record = row ? recordForRow(row) : null;
    if (!record) {
      showMessage('刪除失敗：找不到案件資料', true);
      return;
    }

    const caseNo = record.fields?.case_no || '';
    const caseName = record.fields?.case_name || '未命名案件';
    if (!window.confirm(`確定要刪除案件「${caseNo} ${caseName}」嗎？`)) return;

    try {
      const records = readRecords();
      const index = records.findIndex(item =>
          String(item?.fields?.case_no || '') === String(record?.fields?.case_no || '') &&
          String(item?.fields?.case_name || '') === String(record?.fields?.case_name || '')
      );
      if (index < 0) throw new Error('找不到要刪除的案件');

      records.splice(index, 1);
      localStorage.setItem(recordsKey, JSON.stringify(records));
      document.dispatchEvent(new CustomEvent('funeral:case-deleted', {
        detail: { caseNo: String(caseNo).trim() }
      }));
      row.remove();

      const content = document.querySelector('.case-list-view .case-list-content');
      if (content && !content.querySelector('.case-list-row')) {
        content.innerHTML = '<p class="empty-list">目前尚未儲存任何案件。</p>';
      }
      showMessage('案件已刪除');
    } catch (error) {
      console.error('刪除案件失敗', error);
      showMessage(`刪除失敗：${error?.message || '未知錯誤'}`, true);
    }
  }, true);

})();

(() => {
  const religionField = document.querySelector('#basic [name="religion"]')?.closest('.field');
  if (religionField && !document.querySelector('#basic [name="case_type"]')) {
    const caseTypeField = document.createElement('div');
    caseTypeField.className = 'field case-type-equal-field';
    caseTypeField.innerHTML = `
      <label>方案類型</label>
      <input name="case_type" placeholder="例如：一般型">
    `;
    religionField.before(caseTypeField);
  }

  const caseTypeField = document.querySelector('#basic [name="case_type"]')?.closest('.field');
  const inspectionField = document.querySelector('#basic [name="inspection_unit"]')?.closest('.field');
  [caseTypeField, religionField, inspectionField].forEach(field => {
    field?.classList.add('case-type-equal-field');
  });

  const pickupField = document.querySelector('#basic [name="pickup_location"]')?.closest('.field');
  const altarField = document.querySelector('#basic [name="altar_location"]')?.closest('.field');
  if (pickupField && altarField && !pickupField.closest('.location-flow')) {
    const parent = pickupField.parentElement;
    if (parent && altarField.parentElement === parent) {
      const flow = document.createElement('div');
      flow.className = 'location-flow';
      parent.insertBefore(flow, pickupField);
      flow.append(pickupField, altarField);
    }
  }

  const ancestorChoice = document.querySelector(
    '#venue .aftercare-choice [name="ancestor_tablet"]'
  )?.closest('.choice-row') ||
  document.querySelector(
    '#venue .aftercare-choice .choice-row'
  );

  if (ancestorChoice && !ancestorChoice.querySelector('[name="ancestor_direction"]')) {
    const directionLabel = document.createElement('span');
    directionLabel.className = 'ancestor-direction-label';
    directionLabel.textContent = '方位';

    const direction = document.createElement('select');
    direction.name = 'ancestor_direction';
    direction.className = 'ancestor-direction-select';
    direction.setAttribute('aria-label', '祖先牌位方位');
    direction.innerHTML = `
      <option value="">選擇</option>
      <option value="東">東</option>
      <option value="西">西</option>
      <option value="南">南</option>
      <option value="北">北</option>
    `;
    ancestorChoice.append(directionLabel, direction);
  }
})();

(() => {
  const dateNames = new Set(['hundred_days', 'anniversary']);

  const updateLunarLabel = input => {
    if (!input || !dateNames.has(input.name)) return;
    const field = input.closest('.field');
    const label = field?.querySelector(':scope > label');
    if (!label) return;

    const base = label.dataset.baseLabel ||
      label.textContent.replace(/（(?:農曆：|[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]年農)[^）]+）/g, '').trim();
    label.dataset.baseLabel = base;

    const value = input.value.trim();
    const completeDate = /^\d{3}\/\d{2}\/\d{2}$/.test(value);
    const nextLabel = completeDate
      ? `${base}（${lunarText(value.replaceAll('/', '-'))}）`
      : base;
    if (label.textContent !== nextLabel) label.textContent = nextLabel;

  };

  const updateAll = () => {
    dateNames.forEach(name => {
      updateLunarLabel(document.querySelector(`#venue [name="${name}"]`));
    });
  };

  window.__refreshVenueLunarLabels = updateAll;

  document.getElementById('caseForm')?.addEventListener('input', event => {
    if (dateNames.has(event.target?.name)) {
      window.setTimeout(() => updateLunarLabel(event.target), 0);
    }
  }, true);

  document.getElementById('caseForm')?.addEventListener('change', event => {
    if (dateNames.has(event.target?.name)) {
      window.setTimeout(() => updateLunarLabel(event.target), 0);
    }
  }, true);

  const observer = new MutationObserver(updateAll);
  const venue = document.getElementById('venue');
  if (venue) observer.observe(venue, { childList: true, subtree: true });
  updateAll();
})();

(() => {
  const navigation = document.querySelector('.sidebar .nav');
  if (!navigation) return;

  const activateOnly = selected => {
    navigation.querySelectorAll('button').forEach(button => {
      button.classList.toggle('active', button === selected);
    });
  };

  navigation.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (!selected || !navigation.contains(selected)) return;

    activateOnly(selected);
    window.setTimeout(() => activateOnly(selected), 0);
    window.requestAnimationFrame(() => activateOnly(selected));
  }, true);
})();

(() => {
  const navigation = document.querySelector('.sidebar .nav');
  const main = document.querySelector('main.main');
  const listButton = [...(navigation?.querySelectorAll('button') || [])]
    .find(button => button.textContent.includes('案件列表'));
  if (!navigation || !main || !listButton) return;

  const searchButton = document.createElement('button');
  searchButton.type = 'button';
  searchButton.className = 'case-search-nav';
  searchButton.innerHTML = '⌕　案件搜尋';
  listButton.after(searchButton);

  const searchView = document.createElement('section');
  searchView.className = 'case-search-view';
  searchView.innerHTML = `
    <h1>案件搜尋</h1>
    <div class="case-search-panel">
      <label for="caseSearchInput"><strong>搜尋案件</strong></label>
      <input id="caseSearchInput" class="case-search-input"
        placeholder="輸入案件編號、案名、日期、聯絡人或電話">
      <div class="case-search-results">
        <p class="empty-list">請輸入關鍵字搜尋案件。</p>
      </div>
    </div>
  `;
  main.append(searchView);

  const input = searchView.querySelector('#caseSearchInput');
  const results = searchView.querySelector('.case-search-results');
  let matches = [];

  const searchableText = record => {
    const fields = Object.values(record?.fields || {});
    const contacts = (record?.contacts || []).flatMap(contact => Object.values(contact || {}));
    return [...fields, ...contacts].join(' ').toLowerCase();
  };

  const renderResults = () => {
    const keyword = input.value.trim().toLowerCase();
    if (!keyword) {
      matches = [];
      results.innerHTML = '<p class="empty-list">請輸入關鍵字搜尋案件。</p>';
      return;
    }

    matches = readRecords().filter(record => searchableText(record).includes(keyword));
    if (!matches.length) {
      results.innerHTML = '<p class="empty-list">找不到符合條件的案件。</p>';
      return;
    }

    results.innerHTML = '';
    matches.forEach((record, index) => {
      const row = document.createElement('div');
      row.className = 'case-search-result';
      const number = record.fields?.case_no || '';
      const name = record.fields?.case_name || '未命名案件';
      const date = record.fields?.funeral_date || '未填寫出殯日期';
      row.innerHTML = `
        <div>
          <strong>${number}　${name}</strong>
          <span>出殯日期：${date}</span>
        </div>
        <button type="button" class="btn" data-search-index="${index}">開啟案件</button>
      `;
      results.append(row);
    });
  };

  searchButton.addEventListener('click', () => {
    window.__closeAllAppViews();
    searchView.classList.add('active');
    document.querySelector('.top')?.style.setProperty('display', 'none');
    searchButton.classList.add('active');
    input.focus();
    renderResults();
  });

  input.addEventListener('input', renderResults);

  results.addEventListener('click', event => {
    const button = event.target.closest('[data-search-index]');
    if (!button) return;
    const record = matches[Number(button.dataset.searchIndex)];
    if (!record) return;

    window.__openCaseForEdit(record);
  });
})();

(() => {
  const wordValue = value => {
    if (Array.isArray(value)) return value.filter(Boolean).join('、');
    if (value === true) return '是';
    if (value === false || value == null) return '';
    return String(value);
  };

  const selectedChoiceValues = selected => (Array.isArray(selected) ? selected : [selected])
    .filter(value => value !== false && value != null && value !== '')
    .map(String);

  const hasSelectedChoice = (selected, value) => selectedChoiceValues(selected).includes(value);

  const selectedChoiceLabels = (selected, choices) => {
    const selectedValues = new Set(selectedChoiceValues(selected));
    return choices
      .filter(([value]) => selectedValues.has(value))
      .map(([value, label]) => label || value)
      .join('、');
  };

  const buildWordTemplateData = record => {
    const fields = record?.fields || {};
    const data = {};
    Object.entries(fields).forEach(([name, value]) => {
      data[name] = wordValue(value);
    });

    const value = name => wordValue(fields[name]);
    const contacts = Array.isArray(record?.contacts) ? record.contacts : [];
    const schedules = Array.isArray(record?.schedules) ? record.schedules : [];
    const vendors = (Array.isArray(record?.vendors) ? record.vendors : [])
      .filter(item => item?.item || item?.vendor || item?.note);
    const rituals = (Array.isArray(record?.rituals) ? record.rituals : [])
      .filter(item => item?.item || item?.vendor || item?.people || item?.note);

    data.case_no_summary = `案件編號：${value('case_no')}`;
    data.case_header_summary = `${data.case_no_summary}\u3000\u3000\u65b9\u6848\u985e\u578b\uff1a${value('case_type')}`;
    data.case_name_summary = `\u6848\u540d\uff1a${value('case_name')}`;
    data.address_phone = [
      value('address'),
      value('phone') ? `電話：${value('phone')}` : ''
    ].filter(Boolean).join('　');
    data.vendor_header = [
      `亡者姓名：${value('case_name')}`,
      `出殯日期：${value('funeral_date')}`,
      `出殯地點：${value('ceremony_location') || value('altar_location')}`
    ].join('　');

    for (let index = 0; index < 3; index += 1) {
      const slot = index + 1;
      const contact = contacts[index] || {};
      data[`contact_${slot}_name`] = wordValue(contact.name);
      data[`contact_${slot}_relation`] = wordValue(contact.relation);
      data[`contact_${slot}_phone`] = wordValue(contact.phone);
    }

    const selectedOptionalTextValue = name => {
      const legacyValue = value(name).trim();
      const customSelected = Object.prototype.hasOwnProperty.call(fields, `${name}_custom`)
        ? Boolean(fields[`${name}_custom`])
        : Boolean(legacyValue) && legacyValue !== '無';
      const noneSelected = Object.prototype.hasOwnProperty.call(fields, `${name}_none`)
        ? Boolean(fields[`${name}_none`])
        : legacyValue === '無';
      return [customSelected ? legacyValue : '', noneSelected ? '無' : '']
        .filter(Boolean)
        .join('、');
    };
    OPTIONAL_TEXT_CHOICE_NAMES.forEach(name => {
      data[name] = selectedOptionalTextValue(name);
    });

    // 畫面上的骨罐、棺木標籤沿用既有資料欄位的反向命名；
    // 匯出時使用語意明確的專用欄位，確保 Word 顯示值不會互換。
    data.urn_style_export = selectedOptionalTextValue('coffin_style');
    data.coffin_style_export = selectedOptionalTextValue('urn_style');
    const yesNoChoices = [['有', '有'], ['無', '無']];
    data.condolence_money = selectedChoiceLabels(fields.condolence_money, yesNoChoices);
    data.nailing_summary = selectedChoiceLabels(fields.nailing, yesNoChoices);
    data.maternal_summary = selectedChoiceLabels(fields.maternal, yesNoChoices);
    data.farewell_rite_summary = selectedChoiceLabels(fields.farewell_rite, yesNoChoices);
    data.coffin_rite_summary = selectedChoiceLabels(fields.coffin_rite, yesNoChoices);
    data.coffin_tap_summary = selectedChoiceLabels(fields.coffin_tap, yesNoChoices);
    data.mourning_traditional = selectedChoiceLabels(fields.mourning_dress, [['傳統', '傳統']]);
    data.mourning_black = selectedChoiceLabels(fields.mourning_dress, [['黑袍', '黑袍'], ['無', '無']]);
    data.mourning_dress_summary = selectedChoiceLabels(fields.mourning_dress, [
      ['傳統', '傳統'], ['黑袍', '黑袍'], ['無', '無']
    ]);
    const bandPeople = value('band_people');
    const bandTraditional = selectedChoiceLabels(fields.band, [['國樂', '國樂']]);
    const bandWestern = selectedChoiceLabels(fields.band, [['西樂', '西樂'], ['無', '無']]);
    data.band_traditional = bandTraditional
      ? [bandTraditional, bandPeople ? `${bandPeople}人` : ''].filter(Boolean).join('　')
      : '';
    data.band_western = bandWestern
      ? [bandWestern, hasSelectedChoice(fields.band, '西樂') && bandPeople ? `${bandPeople}人` : ''].filter(Boolean).join('　')
      : '';
    const bandSummaryChoice = selectedChoiceLabels(fields.band, [
      ['國樂', '國樂'], ['西樂', '西樂'], ['無', '無']
    ]);
    data.band_summary = bandSummaryChoice
      ? [bandSummaryChoice, !hasSelectedChoice(fields.band, '無') && bandPeople ? `${bandPeople}人` : ''].filter(Boolean).join('　')
      : '';
    data.hearse_chinese = selectedChoiceLabels(fields.hearse, [['中式', '中式']]);
    data.hearse_western = selectedChoiceLabels(fields.hearse, [['西式', '西式'], ['無', '無']]);
    data.hearse_summary = selectedChoiceLabels(fields.hearse, [
      ['中式', '中式'], ['西式', '西式'], ['無', '無']
    ]);
    data.food_summary = [
      fields.food_restaurant ? '餐廳' : '',
      fields.food_box ? '餐盒' : '',
      fields.food_cash ? '紅包' : '',
      fields.food_none ? '無' : '',
      value('food_note')
    ].filter(Boolean).join('　');
    data.offering_summary = `功德法事（供品 ${fields.offering_meat ? '☑' : '□'}葷　${fields.offering_veg ? '☑' : '□'}素　${fields.offering_own ? '☑' : '□'}自備）`;
    data.body_care_summary = selectedChoiceLabels(fields.body_care, [
      ['一般', '一般'], ['遺體SPA', '遺體 SPA'], ['無', '無']
    ]);
    data.shroud_summary = selectedChoiceLabels(fields.shroud, [
      ['自備', '自備'], ['公司', '公司'], ['無', '無']
    ]);
    const ceremonyChoices = [
      fields.family_ceremony ? '家奠' : '',
      fields.public_ceremony ? '公奠' : '',
      fields.open_incense ? '自由拈香' : '',
      fields.flower_blessing ? '獻花祝福' : '',
      fields.memorial_service ? '安息禮拜' : ''
    ].filter(Boolean);
    const outsideBoardChoice = selectedChoiceLabels(fields.outside_board, yesNoChoices);
    data.outside_board_only_summary = outsideBoardChoice
      ? `館外接板：${outsideBoardChoice}`
      : '館外接板：';
    data.ceremony_process_summary = ceremonyChoices.length
      ? `儀式進行：${ceremonyChoices.join('、')}`
      : '儀式進行：';
    data.outside_board_summary = [
      data.outside_board_only_summary,
      data.ceremony_process_summary
    ].filter(Boolean).join('　');
    data.photo_style = selectedChoiceLabels(fields.photo_style, [['15吋', '15 吋'], ['大圖', '大圖'], ['無', '無']]);
    data.maosha = selectedChoiceLabels(fields.maosha, yesNoChoices);
    data.large_lamp = selectedChoiceLabels(fields.large_lamp, yesNoChoices);
    const filialSonValue = value('filial_son_value') || value('staff_male');
    const eldestGrandsonValue = value('eldest_grandson_value') || value('staff_eldest_grandson');
    data.staff_summary = [
      fields.filial_son_enabled || fields.staff_male_enabled
        ? `孝男${filialSonValue ? `：${filialSonValue}` : ''}`
        : '',
      fields.eldest_grandson_enabled || fields.staff_eldest_enabled
        ? `長孫${eldestGrandsonValue ? `：${eldestGrandsonValue}` : ''}`
        : '',
      fields.filial_staff_none ? '無' : ''
    ].filter(Boolean).join('\n');
    const dateWithLunar = (solarDate, manualLunar = '') => {
      const solar = wordValue(solarDate).trim();
      const lunar = wordValue(manualLunar).trim() || (solar ? lunarText(solar.replaceAll('/', '-')) : '');
      return solar && lunar ? `${solar}（${lunar}）` : solar || lunar;
    };
    data.birth_date_export = dateWithLunar(fields.birth_date_extra || fields.birth_date, fields.birth_lunar_extra);
    data.death_date_export = dateWithLunar(fields.death_date);
    data.procession_summary = value('procession');
    data.service_history_summary = value('notes')
      ? `服務履歷：\n${value('notes')}`
      : '服務履歷：';

    for (let index = 0; index < 8; index += 1) {
      const slot = String(index + 1).padStart(2, '0');
      const schedule = schedules[index] || {};
      data[`schedule_${slot}_item`] = wordValue(schedule.item);
      data[`schedule_${slot}_detail`] = [
        wordValue(schedule.date),
        wordValue(schedule.time),
        schedule.people ? `${wordValue(schedule.people)}人` : '',
        wordValue(schedule.note)
      ].filter(Boolean).join('　');
      data[`schedule_${slot}_remark`] = wordValue(schedule.remark);
    }

    const normalizeVendorItem = item => String(item || '').replace(/\s+/g, '');
    const usedVendorIndexes = new Set();
    const takeVendor = aliases => {
      const normalizedAliases = aliases.map(normalizeVendorItem);
      const index = vendors.findIndex((vendor, vendorIndex) =>
        !usedVendorIndexes.has(vendorIndex) &&
        normalizedAliases.includes(normalizeVendorItem(vendor.item))
      );
      if (index < 0) return {};
      usedVendorIndexes.add(index);
      return vendors[index];
    };
    const leftVendorSlots = [
      ['接體', '接體車'], ['冰箱'], ['靈堂', '豎靈台'], ['棚架'], ['花山'], ['椅套'],
      ['擇日', '擇日師'], ['棺木'], ['骨罐'], ['協助驗屍'], ['洗穿化殮'], ['壽衣']
    ];
    const rightVendorSlots = [
      ['司儀'], ['禮生'], ['樂隊'], ['扶棺人員'], ['靈車'], ['供品'],
      ['素菜'], ['交通車'], ['紙紮'], ['庫錢'], ['投影設備'], []
    ];
    const fillVendorSlot = (side, index, vendor) => {
      const slot = String(index + 1).padStart(2, '0');
      data[`vendor_${side}_${slot}_name`] = wordValue(vendor.vendor);
      data[`vendor_${side}_${slot}_note`] = wordValue(vendor.note);
    };
    leftVendorSlots.forEach((aliases, index) => fillVendorSlot('left', index, takeVendor(aliases)));
    rightVendorSlots.forEach((aliases, index) => fillVendorSlot('right', index, aliases.length ? takeVendor(aliases) : {}));

    const extraVendors = vendors.filter((vendor, index) => !usedVendorIndexes.has(index));
    const fillExtraVendor = (side, index, vendor = {}) => {
      const slot = String(index + 1).padStart(2, '0');
      data[`vendor_extra_${side}_${slot}_item`] = wordValue(vendor.item);
      data[`vendor_extra_${side}_${slot}_name`] = wordValue(vendor.vendor);
      data[`vendor_extra_${side}_${slot}_note`] = wordValue(vendor.note);
    };
    for (let index = 0; index < 5; index += 1) {
      fillExtraVendor('left', index, extraVendors[index]);
      fillExtraVendor('right', index, extraVendors[index + 5]);
    }

    for (let index = 0; index < 9; index += 1) {
      const slot = String(index + 1).padStart(2, '0');
      const ritual = rituals[index] || {};
      data[`ritual_${slot}_item`] = wordValue(ritual.item);
      data[`ritual_${slot}_vendor`] = wordValue(ritual.vendor);
      data[`ritual_${slot}_people`] = wordValue(ritual.people);
      data[`ritual_${slot}_note`] = wordValue(ritual.note);
    }

    data.birth_summary = `生：${value('birth_date')}`;
    data.death_summary = `歿：${value('death_date')}`;
    data.home_summary = `自宅：${value('address')}`;
    data.hundred_days_summary = `百日：${value('hundred_days')}`;
    data.anniversary_summary = `對年：${value('anniversary')}`;
    data.ancestor_tablet_summary = `祖先牌位：${value('ancestor_tablet')}`;
    data.ancestor_tower_summary = `祖塔：${value('ancestor_tower')}`;
    data.tower_slot_summary = `塔位：${value('tower_slot')}`;

    return data;
  };

  const downloadRecordWord = record => {
    if (window.funeralCloud?.readOnly) {
      document.body.dataset.wordExportStatus = 'forbidden';
      window.alert('此帳號僅可瀏覽，不能匯出 Word。');
      return;
    }
    const Docxtemplater = window.docxtemplater || window.Docxtemplater;
    document.body.dataset.wordExportStatus = 'starting';
    delete document.body.dataset.wordExportBytes;
    delete document.body.dataset.wordExportName;
    if (!window.PizZip || !Docxtemplater || !window.CASE_WORD_TEMPLATE_BASE64) {
      document.body.dataset.wordExportStatus = 'missing-dependency';
      window.alert('Word 匯出元件尚未載入完成，請確認網路連線後重新整理頁面。');
      return;
    }
    try {
      const binary = window.atob(window.CASE_WORD_TEMPLATE_BASE64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const zip = new window.PizZip(bytes);
      const documentTemplate = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        delimiters: { start: '{{', end: '}}' }
      });
      documentTemplate.render(buildWordTemplateData(record));
      const blob = typeof documentTemplate.toBlob === 'function'
        ? documentTemplate.toBlob()
        : documentTemplate.getZip().generate({
            type: 'blob',
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          });
      const caseName = String(record?.fields?.case_name || '案件').trim() || '案件';
      const safeName = `${caseName}－協調事項`.replace(/[\\/:*?"<>|]/g, '_');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName}.docx`;
      document.body.append(link);
      link.click();
      link.remove();
      document.body.dataset.wordExportStatus = 'success';
      document.body.dataset.wordExportBytes = String(blob.size);
      document.body.dataset.wordExportName = link.download;
      window.flash?.('Word 檔已下載');
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (error) {
      console.error('Word export failed', error);
      document.body.dataset.wordExportStatus = 'error';
      window.alert(`Word 匯出失敗：${error?.message || '範本欄位格式錯誤'}`);
    }
  };
  window.__downloadCaseWord = downloadRecordWord;

  const topActions = document.querySelector('.top .actions');
  if (topActions) {
    const currentCaseWordExport = document.createElement('button');
    currentCaseWordExport.type = 'button';
    currentCaseWordExport.id = 'currentCaseWordExport';
    currentCaseWordExport.className = 'btn export-word-case';
    currentCaseWordExport.textContent = '匯出 Word';

    const refreshCurrentCaseWordExport = () => {
      currentCaseWordExport.hidden = !String(window.__editingCaseNo || '').trim();
    };
    window.__refreshCurrentCaseWordExport = refreshCurrentCaseWordExport;

    currentCaseWordExport.addEventListener('click', () => {
      const caseNo = String(window.__editingCaseNo || '').trim();
      if (!caseNo) return;
      if (window.__hasUnsavedCaseChanges?.()) {
        window.alert('目前有尚未儲存的修改，請先按「儲存案件」再匯出 Word。');
        return;
      }
      const record = readRecords().find(item =>
        String(item?.fields?.case_no || '').trim() === caseNo
      );
      if (!record) {
        window.alert('找不到目前案件的已儲存資料，請先按「儲存案件」再試。');
        return;
      }
      downloadRecordWord(record);
    });

    topActions.append(currentCaseWordExport);
    refreshCurrentCaseWordExport();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('.case-list-view .export-word-case');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const row = button.closest('.case-list-row');
    const record = row ? recordForRow(row) : null;
    if (!record) {
      window.alert('找不到要匯出的案件資料。');
      return;
    }
    downloadRecordWord(record);
  }, true);

})();

(() => {
  const field = name => document.querySelector(`#basic [name="${name}"]`)?.closest('.field');

  const birthDate = field('birth_date');
  const deathDate = field('death_date');
  const ethnicity = field('ethnicity');
  if (birthDate && deathDate && ethnicity) {
    birthDate.classList.add('basic-half-field');
    deathDate.classList.add('basic-half-field');
    birthDate.classList.add('basic-birth-date-field');
    deathDate.classList.add('basic-death-date-field');
    deathDate.style.setProperty('grid-column', '1 / -1', 'important');
    deathDate.style.setProperty('width', 'max-content');
    deathDate.style.setProperty('max-width', '100%');
    ethnicity.classList.add('basic-ethnicity-field');
    ethnicity.after(birthDate);
    birthDate.after(deathDate);
  }

  const burialType = field('burial_type');
  const towerLocation = field('tower_location');
  const burialLocation = field('burial_location');
  if (burialType && towerLocation && burialLocation) {
    [burialType, towerLocation, burialLocation].forEach(item => {
      item.classList.remove('wide', 'full');
      item.classList.add('burial-three-column-field');
    });
    const burialRow = document.createElement('div');
    burialRow.className = 'burial-three-column-row';
    burialType.before(burialRow);
    burialRow.append(burialType, towerLocation, burialLocation);
  }

})();

(() => {
  const dateSelection = document.querySelector('#arrangement [name="date_selection"]');
  if (dateSelection && dateSelection.tagName === 'SELECT') {
    const hasNoneOption = [...dateSelection.options].some(option => option.value === '無');
    if (!hasNoneOption) {
      const noneOption = document.createElement('option');
      noneOption.value = '無';
      noneOption.textContent = '無';
      dateSelection.appendChild(noneOption);
    }
  }

  const obituaryInput = document.querySelector('#arrangement [name="obituary_style"]');
  if (obituaryInput) {
    const obituaryField = obituaryInput.closest('.field');
    const obituaryLabel = obituaryField?.querySelector(':scope > label');
    if (obituaryLabel) obituaryLabel.textContent = '訃聞樣式及張數';
    obituaryInput.placeholder = '例如：粉追思/30張';
  }
})();

(() => {
  const arrangement = document.getElementById('arrangement');
  if (!arrangement || arrangement.dataset.sectionGroupsReady === 'true') return;

  const directBlocks = [...arrangement.querySelectorAll(':scope > .block')];
  const suppliesBlock = directBlocks.find(block => block.querySelector('[name="condolence_money"]'));
  const venueBlock = directBlocks.find(block => block.querySelector('[name="body_care"]'));
  if (!suppliesBlock || !venueBlock) return;

  const fieldFor = name => arrangement.querySelector(`[name="${name}"]`)?.closest('.field');
  const createGroup = (className, fields) => {
    const uniqueFields = [...new Set(fields.filter(Boolean))];
    if (!uniqueFields.length) return null;
    const block = document.createElement('div');
    block.className = `block arrangement-section-group ${className}`;
    const grid = document.createElement('div');
    grid.className = 'form-grid';
    uniqueFields.forEach(field => grid.append(field));
    block.append(grid);
    return block;
  };

  // 骨罐、棺木、擇日與訃聞資料獨立為一區。
  const coffinGroup = createGroup('arrangement-coffin-group', [
    fieldFor('coffin_style'),
    fieldFor('urn_style'),
    fieldFor('date_selection'),
    fieldFor('obituary_style'),
    fieldFor('extra_printing'),
  ]);

  // 辭生、祭棺及敲棺頭保留為下一個獨立工作區。
  const riteGroup = createGroup('arrangement-rite-group', [
    fieldFor('farewell_rite'),
    fieldFor('coffin_rite'),
    fieldFor('coffin_tap'),
  ]);
  suppliesBlock.after(...[coffinGroup, riteGroup].filter(Boolean));
  suppliesBlock.querySelectorAll(':scope > .form-grid:empty').forEach(grid => grid.remove());

  // 沐浴更衣、館外接板與壽衣獨立為一區。
  const careGroup = createGroup('arrangement-care-group', [
    fieldFor('body_care'),
    fieldFor('outside_board'),
    fieldFor('shroud'),
  ]);
  if (careGroup) venueBlock.before(careGroup);

  // 大燈、孝杖、小燈、車輛、壓棺用品與陣頭獨立為一區。
  const logisticsGroup = createGroup('arrangement-logistics-group', [
    fieldFor('large_lamp'),
    arrangement.querySelector('.new-filial-staff-field'),
    fieldFor('small_lamps'),
    fieldFor('tour_bus'),
    fieldFor('tower_car'),
    fieldFor('coffin_items'),
    fieldFor('procession'),
  ]);
  if (logisticsGroup) venueBlock.after(logisticsGroup);

  arrangement.dataset.sectionGroupsReady = 'true';
})();

document.querySelector('[name="ceremony_offerings"]')
    ?.setAttribute('placeholder', '例如：葷三牲X1、豬頭五牲X1');

(() => {
  const nav = document.querySelector('.sidebar .nav');
  const overviewButton = document.getElementById('dueCasesButton');
  if (!nav || !overviewButton || document.querySelector('.case-archive-navigation')) return;

  const archive = document.createElement('div');
  archive.className = 'case-archive-navigation';
  overviewButton.after(archive);
  const archiveView = document.createElement('section');
  archiveView.className = 'case-archive-view';
  document.querySelector('.section')?.before(archiveView);

  const dateParts = value => {
    const match = String(value || '').trim().match(/^(\d{3}|\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!match) return { year: '未排日期', month: '' };
    const year = Number(match[1]) + (match[1].length === 3 ? 1911 : 0);
    return { year: String(year), month: match[2].padStart(2, '0') };
  };

  const closeArchiveView = () => {
    archiveView.classList.remove('active');
    archive.querySelectorAll('button').forEach(button => button.classList.remove('archive-active'));
    archive.querySelectorAll('.case-archive-month-summary')
      .forEach(summary => summary.classList.remove('archive-active'));
    document.querySelector('.top .actions')?.style.removeProperty('display');
  };

  const markArchiveCaseActive = caseNo => {
    const selectedCaseNo = String(caseNo || '').trim();
    archive.querySelectorAll('.case-archive-case-button').forEach(button => {
      const selected = Boolean(selectedCaseNo) && button.dataset.caseNo === selectedCaseNo;
      button.classList.toggle('case-selected', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  };
  window.__markArchiveCaseActive = markArchiveCaseActive;

  const showMonthPage = (year, month) => {
    const filtered = readRecords()
      .filter(record => {
        const parts = dateParts(record.fields?.death_date);
        return parts.year === year && parts.month === month;
      })
      .sort(compareCaseNumbers);
    const title = `${year}年${Number(month)}月案件`;
    const headerTitle = document.querySelector('.top h1');
    const topActions = document.querySelector('.top .actions');
    window.__closeAllAppViews();
    if (headerTitle) headerTitle.textContent = title;
    if (topActions) topActions.style.display = 'none';
    archiveView.classList.add('active');
    archiveView.innerHTML = `
      <h2>${title}</h2>
      <div class="case-archive-table-wrap">
        <div class="case-archive-header">
          <span>案件編號</span><span>案名</span><span>來源</span>
          <span>方案類型</span><span>地區</span>
        </div>
        <div class="case-archive-content"></div>
      </div>
    `;
    const content = archiveView.querySelector('.case-archive-content');

    if (!filtered.length) {
      content.innerHTML = '<p class="empty-list">此月份目前沒有案件。</p>';
    }

    filtered.forEach(record => {
      const fields = record.fields || {};
      const row = document.createElement('div');
      row.className = 'case-archive-row';
      const grid = document.createElement('div');
      grid.className = 'case-archive-data-grid';
      [
        fields.case_no,
        fields.case_name,
        fields.source,
        fields.case_type,
        String(fields.address || '').slice(0, 3)
      ].forEach(value => {
        const cell = document.createElement('span');
        cell.textContent = value || '—';
        grid.append(cell);
      });
      row.append(grid);

      const actions = document.createElement('div');
      actions.className = 'case-archive-actions';
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'btn';
      editButton.textContent = '編輯';
      editButton.addEventListener('click', () => {
        if (typeof window.__openCaseForEdit !== 'function') {
          window.alert('編輯功能尚未完成載入，請重新整理頁面。');
          return;
        }
        window.__openCaseForEdit(record);
      });
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'btn delete-case';
      deleteButton.textContent = '刪除';
      deleteButton.addEventListener('click', () => {
        if (window.funeralCloud?.readOnly) {
          window.alert('此帳號僅可瀏覽，不能刪除案件。');
          return;
        }
        const caseNo = String(record?.fields?.case_no || '').trim();
        const caseName = record?.fields?.case_name || '未命名案件';
        if (!window.confirm(`確定要刪除案件「${caseNo} ${caseName}」嗎？`)) return;
        const allRecords = readRecords();
        const index = allRecords.findIndex(item =>
          String(item?.fields?.case_no || '').trim() === caseNo
        );
        if (index < 0) {
          window.alert('刪除失敗：找不到案件資料。');
          return;
        }
        allRecords.splice(index, 1);
        localStorage.setItem(recordsKey, JSON.stringify(allRecords));
        document.dispatchEvent(new CustomEvent('funeral:case-deleted', {
          detail: { caseNo }
        }));
        showMonthPage(year, month);
        window.flash?.('案件已刪除。');
      });

      const wordButton = document.createElement('button');
      wordButton.type = 'button';
      wordButton.className = 'btn export-word-case';
      wordButton.textContent = '匯出 Word';
      wordButton.addEventListener('click', () => {
        if (typeof window.__downloadCaseWord !== 'function') {
          window.alert('Word 匯出功能尚未完成載入，請重新整理頁面。');
          return;
        }
        window.__downloadCaseWord(record);
      });

      actions.append(editButton, deleteButton, wordButton);
      row.append(actions);
      content.append(row);
    });

    archive.querySelectorAll('button').forEach(button => button.classList.remove('archive-active'));
    archive.querySelectorAll('.case-archive-month-summary')
      .forEach(summary => summary.classList.remove('archive-active'));
    archive.querySelector(`.case-archive-month-summary[data-year="${CSS.escape(year)}"][data-month="${CSS.escape(month)}"]`)
      ?.classList.add('archive-active');
  };

  const renderArchive = () => {
    const previouslyOpenYear = archive.querySelector(':scope > details[open]')?.dataset.year || '';
    const hadRenderedMonths = Boolean(archive.querySelector('.case-archive-month-group'));
    const previouslyOpenMonths = new Set(
      [...archive.querySelectorAll('.case-archive-month-group[open]')]
        .map(monthDetails => `${monthDetails.dataset.year}-${monthDetails.dataset.month}`)
    );
    const groups = new Map();
    readRecords().forEach(record => {
      const { year, month } = dateParts(record.fields?.death_date);
      if (year === '未排日期') return;
      if (!groups.has(year)) groups.set(year, new Map());
      const months = groups.get(year);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(record);
    });

    archive.innerHTML = '';
    if (!groups.size) {
      archive.innerHTML = '<div class="case-archive-empty">尚無案件目錄</div>';
      return;
    }

    const years = [...groups.keys()].sort((a, b) => a.localeCompare(b));
    const isMobile = window.matchMedia('(max-width: 850px)').matches;
    const currentYear = String(new Date().getFullYear());
    const mobileOpenYear = groups.has(previouslyOpenYear)
      ? previouslyOpenYear
      : groups.has(currentYear)
        ? currentYear
        : years[years.length - 1];

    years.forEach((year, yearIndex) => {
      const details = document.createElement('details');
      details.dataset.year = year;
      details.open = isMobile ? year === mobileOpenYear : yearIndex === 0;
      details.addEventListener('toggle', () => {
        if (!details.open || !window.matchMedia('(max-width: 850px)').matches) return;
        archive.querySelectorAll(':scope > details[open]').forEach(openDetails => {
          if (openDetails !== details) openDetails.open = false;
        });
      });
      const summary = document.createElement('summary');
      summary.textContent = year === '未排日期' ? '未排日期' : `${year}年`;
      details.append(summary);

      [...groups.get(year).entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([month, monthRecords]) => {
          monthRecords.sort((a, b) =>
            String(a?.fields?.case_no || '').localeCompare(
              String(b?.fields?.case_no || ''),
              'zh-Hant',
              { numeric: true }
            )
          );
          const monthGroup = document.createElement('details');
          monthGroup.className = 'case-archive-month-group';
          monthGroup.dataset.year = year;
          monthGroup.dataset.month = month;
          monthGroup.open = hadRenderedMonths
            ? previouslyOpenMonths.has(`${year}-${month}`)
            : false;

          const monthSummary = document.createElement('summary');
          monthSummary.className = 'case-archive-month-summary';
          monthSummary.dataset.year = year;
          monthSummary.dataset.month = month;
          monthSummary.textContent = year === '未排日期'
            ? `未排日期（${monthRecords.length}）`
            : `${Number(month)}月（${monthRecords.length}）`;
          monthSummary.addEventListener('click', event => {
            event.stopPropagation();
            if (!monthGroup.open) showMonthPage(year, month);
          });
          monthGroup.append(monthSummary);

          const caseList = document.createElement('div');
          caseList.className = 'case-archive-month-cases';
          monthRecords.forEach(record => {
            const fields = record.fields || {};
            const caseButton = document.createElement('button');
            caseButton.type = 'button';
            caseButton.className = 'case-archive-case-button';
            caseButton.dataset.caseNo = String(fields.case_no || '').trim();
            caseButton.title = `${fields.case_no || '未填案號'} ${fields.case_name || '未命名案件'}`;

            const caseNo = document.createElement('span');
            caseNo.className = 'case-archive-case-no';
            caseNo.textContent = fields.case_no || '未填案號';
            const caseName = document.createElement('span');
            caseName.className = 'case-archive-case-name';
            caseName.textContent = fields.case_name || '未命名案件';
            caseButton.append(caseNo, caseName);

            caseButton.addEventListener('click', event => {
              event.stopPropagation();
              if (typeof window.__openCaseForEdit !== 'function') {
                window.alert('編輯功能尚未完成載入，請重新整理頁面。');
                return;
              }
              markArchiveCaseActive(caseButton.dataset.caseNo);
              window.__openCaseForEdit(record);
            });
            caseList.append(caseButton);
          });
          monthGroup.append(caseList);
          details.append(monthGroup);
        });
      archive.append(details);
    });
    markArchiveCaseActive(window.__editingCaseNo);
  };

  overviewButton.addEventListener('click', () => {
    closeArchiveView();
    renderArchive();
  });
  nav.querySelectorAll(':scope > button').forEach(button => {
    if (button !== overviewButton) {
      button.addEventListener('click', () => {
        closeArchiveView();
        renderArchive();
      });
    }
  });
  document.addEventListener('funeral:case-saved', renderArchive);
  document.addEventListener('funeral:case-deleted', renderArchive);
  window.addEventListener('funeral:cloud-synced', () => {
    const activeMonth = archive.querySelector('.case-archive-month-summary.archive-active');
    const activeYear = activeMonth?.dataset.year || '';
    const activeMonthNumber = activeMonth?.dataset.month || '';
    const monthPageVisible = archiveView.classList.contains('active');
    renderArchive();
    if (monthPageVisible && activeYear && activeMonthNumber) {
      showMonthPage(activeYear, activeMonthNumber);
    }
  });
  renderArchive();
})();

(() => {
  const nav = document.querySelector('.sidebar .nav');
  const overviewButton = document.getElementById('dueCasesButton');
  const listButton = [...(nav?.querySelectorAll(':scope > button') || [])]
    .find(button => button.textContent.includes('案件列表'));
  const archive = document.querySelector('.case-archive-navigation');
  if (archive && listButton) listButton.after(archive);
  window.setTimeout(() => overviewButton?.click(), 120);
})();

(() => {
  const form = document.getElementById('caseForm');
  if (!form) return;

  // 基本資料：來源與族群同列，出生／死亡日期同列且等寬。
  const basicGrid = document.querySelector('#basic .form-grid');
  const basicField = name => document.querySelector(`#basic [name="${name}"]`)?.closest('.field');
  const sourceField = basicField('source');
  const ethnicityField = basicField('ethnicity');
  const birthDateField = basicField('birth_date');
  const deathDateField = basicField('death_date');
  if (basicGrid) {
    const basicOrder = ['case_no', 'case_name', 'gender', 'case_type', 'religion', 'inspection_unit', 'funeral_date', 'source', 'ethnicity', 'birth_date', 'death_date', 'address'];
    basicOrder.forEach(name => { const field = basicField(name); if (field) basicGrid.append(field); });
  }
  if (sourceField) {
    sourceField.classList.remove('wide');
    sourceField.classList.add('basic-source');
  }
  if (ethnicityField) {
    ethnicityField.classList.remove('wide');
    ethnicityField.classList.add('basic-ethnicity');
  }
  if (birthDateField && deathDateField) {
    birthDateField.classList.add('basic-date');
    deathDateField.classList.add('basic-date');
  }
  const earthlyBranches = '子丑寅卯辰巳午未申酉戌亥';
  const branchForTime = value => {
    const raw = String(value || '').trim();
    const normalized = /^\d{4}$/.test(raw) ? `${raw.slice(0, 2)}:${raw.slice(2)}` : raw;
    const match = normalized.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (!match) return '';
    const hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    if (hour > 23 || minute > 59) return '';
    return earthlyBranches[hour === 23 ? 0 : Math.floor((hour + 1) / 2)] || '';
  };
  const addTimeBranch = (field, name) => {
    if (!field || field.querySelector('.date-time-branch')) return;
    const dateInput = field.querySelector('input');
    if (!dateInput) return;
    const inline = document.createElement('div');
    inline.className = 'date-inline';
    const wrap = document.createElement('div');
    wrap.className = 'date-time-branch';
    const timeInput = document.createElement('input');
    timeInput.name = name;
    const isBirthTime = name === 'birth_time_branch';
    const dateName = isBirthTime ? 'birth_date' : 'death_date';
    const dateLabel = isBirthTime ? '出生' : '過世';
    const branch = document.createElement('input');
    branch.className = 'date-branch date-branch-output';
    branch.readOnly = true;
    branch.tabIndex = -1;
    branch.setAttribute('aria-label', `${dateLabel}時辰地支`);
    configure24HourTimeInput(timeInput, value => {
      const branchValue = branchForTime(value);
      branch.value = branchValue || '';
    });
    const lunarInput = document.createElement('input');
    lunarInput.className = 'basic-lunar-output';
    lunarInput.readOnly = true;
    lunarInput.tabIndex = -1;
    lunarInput.dataset.lunarFor = dateName;
    lunarInput.setAttribute('aria-label', `${dateLabel}日期農曆`);
    inline.classList.add('has-lunar-date');
    if (isBirthTime) {
      const dateExtraInput = document.createElement('input');
      dateExtraInput.name = 'birth_date_extra';
      dateExtraInput.className = 'basic-date-extra-input';
      dateExtraInput.setAttribute('aria-label', '出生日期補充');
      const lunarExtraInput = document.createElement('input');
      lunarExtraInput.name = 'birth_lunar_extra';
      lunarExtraInput.className = 'basic-lunar-extra-input';
      lunarExtraInput.setAttribute('aria-label', '出生農曆補充');
      lunarExtraInput.placeholder = '只知道農曆專用';
      inline.append(dateInput, lunarInput, dateExtraInput, lunarExtraInput, wrap);
    } else {
      inline.append(dateInput, lunarInput, wrap);
    }
    wrap.append(timeInput, branch);
    field.append(inline);
  };
  addTimeBranch(birthDateField, 'birth_time_branch');
  addTimeBranch(deathDateField, 'death_time_branch');

  // 出生、過世與地址資料獨立成一個區塊，與其他基本資料清楚分隔。
  const basicPane = document.getElementById('basic');
  const addressField = basicField('address');
  if (basicPane && basicGrid && !basicPane.querySelector(':scope > .basic-vital-group')) {
    const vitalGrid = document.createElement('div');
    vitalGrid.className = 'form-grid basic-vital-group';
    [birthDateField, deathDateField, addressField].filter(Boolean).forEach(field => vitalGrid.append(field));
    basicGrid.after(vitalGrid);
  }

  // 自訂排序使用 Pointer Events，同一套操作同時支援滑鼠、觸控筆與手機觸控。
  const sortableItemForHandle = handle =>
    handle.closest('.row-drag-handle') ? handle.closest('tr') : handle.closest('.sortable-field-row');

  const prepareSortableItems = root => {
    (root || form).querySelectorAll('table:not(.life-mini-table) > tbody > tr').forEach(row => {
      if (row.matches('.schedule-entry-header') || row.querySelector(':scope > .row-drag-cell')) return;
      const cell = document.createElement('td');
      cell.className = 'row-drag-cell';
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'row-drag-handle';
      handle.textContent = '⠿';
      handle.title = '拖曳本行排序';
      handle.setAttribute('aria-label', '拖曳本行排序');
      cell.append(handle);
      row.append(cell);
    });

    (root || form).querySelectorAll('.form-grid > .field').forEach(field => {
      field.classList.add('sortable-field-row');
      if (field.querySelector(':scope > .field-row-drag-handle')) return;
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'field-row-drag-handle';
      handle.textContent = '⠿';
      handle.title = '拖曳此欄位排序';
      handle.setAttribute('aria-label', '拖曳此欄位排序');
      field.append(handle);
    });
  };

  form.querySelectorAll('.life-mini-table .row-drag-cell').forEach(cell => cell.remove());
  prepareSortableItems();
  new MutationObserver(records => {
    if (records.some(record => record.addedNodes.length)) prepareSortableItems();
  }).observe(form, { childList: true, subtree: true });

  let activePointerId = null;
  let draggedItem = null;
  let draggedHandle = null;

  const finishPointerSort = () => {
    draggedItem?.classList.remove('sorting-dragging');
    if (draggedHandle && activePointerId !== null) {
      try { draggedHandle.releasePointerCapture(activePointerId); } catch {}
    }
    activePointerId = null;
    draggedItem = null;
    draggedHandle = null;
  };

  form.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.row-drag-handle, .field-row-drag-handle');
    if (!form.classList.contains('custom-sort-mode') || !handle || event.button > 0) return;
    const item = sortableItemForHandle(handle);
    if (!item) return;
    event.preventDefault();
    activePointerId = event.pointerId;
    draggedItem = item;
    draggedHandle = handle;
    draggedItem.classList.add('sorting-dragging');
    try { handle.setPointerCapture(activePointerId); } catch {}
  });

  form.addEventListener('pointermove', event => {
    if (event.pointerId !== activePointerId || !draggedItem) return;
    event.preventDefault();
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    let target = hit?.closest('tbody tr, .sortable-field-row');
    if (target?.matches('.schedule-entry-header')) target = target.nextElementSibling;
    if (!target || target === draggedItem || target.parentElement !== draggedItem.parentElement) return;
    const bounds = target.getBoundingClientRect();
    if (draggedItem._scheduleHeaderRow && target._scheduleHeaderRow) {
      // 表頭的刪除按鈕與排程內容必須一起移動。
      const top = target._scheduleHeaderRow.getBoundingClientRect().top;
      const anchor = event.clientY < (top + bounds.bottom) / 2 ? target._scheduleHeaderRow : target.nextSibling;
      if (anchor !== draggedItem._scheduleHeaderRow) {
        target.parentElement.insertBefore(draggedItem._scheduleHeaderRow, anchor);
        target.parentElement.insertBefore(draggedItem, anchor);
      }
      return;
    }
    target.parentElement.insertBefore(
      draggedItem,
      event.clientY < bounds.top + bounds.height / 2 ? target : target.nextSibling
    );
  });

  form.addEventListener('pointerup', event => {
    if (event.pointerId === activePointerId) finishPointerSort();
  });
  form.addEventListener('pointercancel', event => {
    if (event.pointerId === activePointerId) finishPointerSort();
  });

  const actions = document.querySelector('.top .actions');
  if (actions) {
    const sortButton = document.createElement('button');
    sortButton.type = 'button';
    sortButton.id = 'customSortToggle';
    sortButton.className = 'btn';
    sortButton.textContent = '自訂排序';
    sortButton.addEventListener('click', () => {
      const sorting = !form.classList.contains('custom-sort-mode');
      prepareSortableItems();
      form.classList.toggle('custom-sort-mode', sorting);
      sortButton.classList.toggle('sorting', sorting);
      sortButton.textContent = sorting ? '儲存排序' : '自訂排序';
      if (!sorting) {
        finishPointerSort();
        if (form.reportValidity?.()) form.requestSubmit?.();
        window.flash?.('排序已儲存。');
      }
    });
    actions.append(sortButton);
    const navButtons = [...document.querySelectorAll('.sidebar .nav > button')];
    const listButton = navButtons.find(button => button.textContent.includes('案件列表'));
    listButton?.addEventListener('click', () => {
      sortButton.hidden = true;
    });
    navButtons.filter(button => button !== listButton).forEach(button => {
      button.addEventListener('click', () => {
        sortButton.hidden = false;
      });
    });
  }

  // 擇日資料表：可新增多列，與案件一同儲存及載入。
  const tabs = form.closest('.section')?.querySelector('.tabs');
  const arrangementTab = tabs?.querySelector('[data-tab="arrangement"]');
  if (tabs && arrangementTab && !document.getElementById('date-selection-sheet')) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.dataset.tab = 'date-selection-sheet';
    tab.textContent = '擇日資料表';
    arrangementTab.before(tab);
    const pane = document.createElement('div');
    pane.id = 'date-selection-sheet';
    pane.className = 'pane date-selection-pane';
    pane.innerHTML = `<div class="date-selection-content"><div class="date-selection-heading"><h2 class="section-title">擇日資料表</h2><button type="button" class="btn date-selection-export">匯出</button></div><div class="date-deceased-line"><span>亡者姓名：</span><input readonly data-case-summary="case_name"><span>享陽：</span><input readonly class="date-case-age" data-case-age><span>歲</span><span>地址：</span><input readonly data-case-summary="address"></div><div class="table-wrap"><table class="data-table" id="dateSelectionTable"><thead><tr><th>稱謂</th><th>姓名</th><th>出生日期</th><th></th></tr></thead><tbody></tbody></table></div><button type="button" class="add" id="addDateSelection">＋ 新增擇日資料</button></div>`;
    const familyTitle = document.createElement('h3');
    familyTitle.className = 'date-family-title';
    familyTitle.textContent = '家屬';
    pane.querySelector('.table-wrap')?.before(familyTitle);
    const summaryLine = pane.querySelector('.date-deceased-line');
    if (summaryLine) {
      const dateRow = document.createElement('div');
      dateRow.className = 'date-basic-summary-row';
      summaryLine.after(dateRow);
      const addBasicDate = (label, name) => {
        const field = document.createElement('div');
        field.className = 'date-basic-summary-field';
        const title = document.createElement('label');
        title.textContent = label;
        const prefix = name === 'birth_date' ? 'birth' : 'death';
        const values = document.createElement('div');
        values.className = 'date-basic-summary-values';
        const dateInput = document.createElement('input');
        dateInput.id = `date-selection-${name}`;
        dateInput.readOnly = true;
        dateInput.dataset.dateWithTime = prefix;
        dateInput.className = 'date-basic-summary';
        const lunarInput = document.createElement('input');
        lunarInput.readOnly = true;
        lunarInput.tabIndex = -1;
        lunarInput.dataset.summaryLunar = prefix;
        lunarInput.className = 'date-basic-summary-lunar';
        lunarInput.setAttribute('aria-label', `${label}農曆`);
        const timeInput = document.createElement('input');
        timeInput.readOnly = true;
        timeInput.tabIndex = -1;
        timeInput.dataset.summaryTime = prefix;
        timeInput.className = 'date-basic-summary-time';
        timeInput.setAttribute('aria-label', `${label}時間`);
        const branchInput = document.createElement('input');
        branchInput.readOnly = true;
        branchInput.tabIndex = -1;
        branchInput.dataset.summaryBranch = prefix;
        branchInput.className = 'date-basic-summary-branch';
        branchInput.setAttribute('aria-label', `${label}時辰地支`);
        title.htmlFor = dateInput.id;
        values.append(dateInput, lunarInput, timeInput, branchInput);
        field.append(title, values);
        dateRow.append(field);
      };
      addBasicDate('出生日期', 'birth_date');
      addBasicDate('過世日期', 'death_date');
    }
    document.getElementById('arrangement').before(pane);
    const gregorianYear = value => {
      const match = String(value || '').replaceAll('/', '-').match(/^(\d{3}|\d{4})-(\d{2})-(\d{2})$/);
      return match ? Number(match[1]) + (match[1].length === 3 ? 1911 : 0) : null;
    };
    const syncDateCaseSummary = () => {
      pane.querySelectorAll('[data-case-summary]').forEach(input => {
        input.value = form.elements[input.dataset.caseSummary]?.value || '';
      });
      pane.querySelectorAll('[data-date-with-time]').forEach(input => {
        const prefix = input.dataset.dateWithTime;
        const date = prefix === 'birth'
          ? form.elements.birth_date_extra?.value || form.elements.birth_date?.value || ''
          : form.elements.death_date?.value || '';
        const time = form.elements[`${prefix}_time_branch`]?.value || '';
        const branch = branchForTime(time);
        input.value = date;
        const field = input.closest('.date-basic-summary-field');
        const lunarOutput = field?.querySelector(`[data-summary-lunar="${prefix}"]`);
        const manualLunar = prefix === 'birth' ? form.elements.birth_lunar_extra?.value.trim() : '';
        if (lunarOutput) lunarOutput.value = manualLunar || lunarText(date);
        const timeOutput = field?.querySelector(`[data-summary-time="${prefix}"]`);
        const branchOutput = field?.querySelector(`[data-summary-branch="${prefix}"]`);
        if (timeOutput) timeOutput.value = time;
        if (branchOutput) branchOutput.value = branch;
      });
      const birth = String(form.elements.birth_date_extra?.value || form.elements.birth_date?.value || '').replaceAll('/', '-');
      const death = String(form.elements.death_date?.value || '').replaceAll('/', '-');
      const age = pane.querySelector('[data-case-age]');
      if (age) {
        const firstYear = gregorianYear(birth);
        const lastYear = gregorianYear(death);
        age.value = firstYear && lastYear ? Math.max(0, lastYear - firstYear + 1) : '';
      }
      window.refreshContentSizedFields?.(pane);
    };
    window.__syncDateCaseSummary = syncDateCaseSummary;
    ['case_name', 'address', 'birth_date', 'birth_date_extra', 'birth_lunar_extra', 'death_date', 'birth_time_branch', 'death_time_branch'].forEach(name => {
      form.elements[name]?.addEventListener('input', syncDateCaseSummary);
      form.elements[name]?.addEventListener('change', syncDateCaseSummary);
    });
    syncDateCaseSummary();
    const exportDateSelection = async () => {
      if (window.funeralCloud?.readOnly) {
        document.body.dataset.dateSelectionExportStatus = 'forbidden';
        window.alert('此帳號僅可瀏覽，不能匯出資料。');
        return;
      }
      document.body.dataset.dateSelectionExportStatus = 'starting';
      delete document.body.dataset.dateSelectionExportBytes;
      delete document.body.dataset.dateSelectionExportName;
      syncDateCaseSummary();
      const sourceTable = pane.querySelector('#dateSelectionTable');
      if (!sourceTable) {
        window.alert('找不到擇日資料表，無法匯出。');
        return;
      }
      const caseName = String(form.elements.case_name?.value || '').trim() || '擇日資料表';
      const fieldValue = name => String(form.elements[name]?.value || '').trim();
      const summaryValue = selector => String(pane.querySelector(selector)?.value || '').trim();
      const summaryDateParts = prefix => {
        const field = pane.querySelector(`[data-date-with-time="${prefix}"]`)?.closest('.date-basic-summary-field');
        return {
          solar: String(field?.querySelector(`[data-date-with-time="${prefix}"]`)?.value || '').trim(),
          lunar: String(field?.querySelector(`[data-summary-lunar="${prefix}"]`)?.value || '').trim(),
          time: String(field?.querySelector(`[data-summary-time="${prefix}"]`)?.value || '').trim(),
          branch: String(field?.querySelector(`[data-summary-branch="${prefix}"]`)?.value || '').trim()
        };
      };
      const exportLunarBirth = value => {
        const text = String(value || '').trim();
        return text.match(/(閏?\d{1,2}\/\d{1,2})$/)?.[1] || text;
      };
      const exportSolarBirth = value => {
        const text = String(value || '').trim();
        const match = text.match(/^(\d{1,4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
        if (!match) return text;
        const sourceYear = Number(match[1]);
        const rocYear = sourceYear > 1911 ? sourceYear - 1911 : sourceYear;
        return `${rocYear}/${String(Number(match[2])).padStart(2, '0')}/${String(Number(match[3])).padStart(2, '0')}`;
      };
      const fateFromLunar = value =>
        String(value || '').match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0] || '';
      const familyRows = [...sourceTable.tBodies[0].rows].map(row => ({
        honorific: String(row.querySelector('[name="selection_honorific"]')?.value || '').trim(),
        name: String(row.querySelector('[name="selection_person_name"]')?.value || '').trim(),
        lunarBirth: exportLunarBirth(row.querySelector('[name="selection_lunar_birth"]')?.value),
        solarBirth: exportSolarBirth(row.querySelector('[name="selection_solar_birth"]')?.value),
        fate: fateFromLunar(row.querySelector('[name="selection_lunar_birth"]')?.value)
      })).filter(row => Object.values(row).some(Boolean));

      const Docxtemplater = window.docxtemplater || window.Docxtemplater;
      if (window.PizZip && Docxtemplater && window.DATE_SELECTION_WORD_TEMPLATE_BASE64) {
        try {
          const birth = summaryDateParts('birth');
          const death = summaryDateParts('death');
          const templateData = {
            deceased_name: summaryValue('[data-case-summary="case_name"]') || caseName,
            age: summaryValue('[data-case-age]'),
            address: summaryValue('[data-case-summary="address"]') || fieldValue('address'),
            birth_solar: birth.solar || fieldValue('birth_date'),
            birth_lunar: birth.lunar,
            birth_time: birth.time,
            birth_branch: birth.branch || birth.time,
            death_solar: death.solar || fieldValue('death_date'),
            death_lunar: death.lunar,
            death_time: death.time,
            death_branch: death.branch || death.time
          };
          for (let index = 0; index < 30; index += 1) {
            // The Word template uses odd-numbered slots down the left column
            // and even-numbered slots down the right column. Fill all 15
            // left-side rows first, then continue at the top of the right side.
            const slotNumber = index < 15
              ? (index * 2) + 1
              : ((index - 15) * 2) + 2;
            const slot = String(slotNumber).padStart(2, '0');
            const family = familyRows[index] || {};
            templateData[`family_${slot}_honorific`] = family.honorific || '';
            templateData[`family_${slot}_name`] = family.name || '';
            templateData[`family_${slot}_lunar`] = family.lunarBirth || '';
            templateData[`family_${slot}_solar`] = family.solarBirth || '';
            templateData[`family_${slot}_fate`] = family.fate || '';
          }

          const binary = window.atob(window.DATE_SELECTION_WORD_TEMPLATE_BASE64);
          const bytes = new Uint8Array(binary.length);
          for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
          const documentTemplate = new Docxtemplater(new window.PizZip(bytes), {
            paragraphLoop: true,
            linebreaks: true,
            delimiters: { start: '{{', end: '}}' }
          });
          documentTemplate.render(templateData);
          const blob = typeof documentTemplate.toBlob === 'function'
            ? documentTemplate.toBlob()
            : documentTemplate.getZip().generate({
                type: 'blob',
                mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              });
          const safeName = `${caseName}－擇日用`.replace(/[\\/:*?"<>|]/g, '_');
          document.body.dataset.dateSelectionExportStatus = 'word-success';
          document.body.dataset.dateSelectionExportBytes = String(blob.size || 0);
          document.body.dataset.dateSelectionExportName = `${safeName}.docx`;
          const fileUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = fileUrl;
          link.download = `${safeName}.docx`;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(fileUrl), 3000);
          return;
        } catch (error) {
          document.body.dataset.dateSelectionExportStatus = 'word-error';
          console.error('擇日 Word 匯出失敗。', error);
          window.alert('Word 範本匯出失敗，請重新整理後再試一次。');
          return;
        }
      } else {
        document.body.dataset.dateSelectionExportStatus = 'missing-dependency';
        window.alert('Word 匯出元件尚未載入完成，請重新整理後再試一次。');
        return;
      }
    };
    pane.querySelector('.date-selection-export')?.addEventListener('click', exportDateSelection);
    const yearOnlyInfoFromSolar = value => {
      const raw = String(value || '').trim();
      const match = raw.match(/^(\d{3})(?:[\/-]00[\/-]00|0000)$/);
      const rocYear = Number(match?.[1]);
      if (!match || rocYear < 1) return null;
      const cycle = sexagenaryYear(rocYear + 1911);
      return {
        solar: `${String(rocYear).padStart(3, '0')}/00/00`,
        lunar: `${cycle}年農`
      };
    };
    const addDateSelection = values => {
      const row = document.createElement('tr');
      row.innerHTML = '<td><input name="selection_honorific" placeholder="稱謂"></td><td><input name="selection_person_name" placeholder="姓名"></td><td class="birth-cell"><table class="life-mini-table"><tbody><tr><th>農</th><td><input name="selection_lunar_birth"></td></tr><tr><th>國</th><td><input name="selection_solar_birth" placeholder="YYY/MM/DD"></td></tr></tbody></table></td><td><button type="button" class="btn remove" style="padding:6px 9px">刪除</button></td>';
      row.querySelector('[name="selection_honorific"]').value = values?.title || '';
      row.querySelector('[name="selection_person_name"]').value = values?.name || '';
      row.querySelector('[name="selection_lunar_birth"]').value = values?.lunarBirth || '';
      row.querySelector('[name="selection_solar_birth"]').value = values?.solarBirth || '';
      const solarInput = row.querySelector('[name="selection_solar_birth"]');
      const lunarInput = row.querySelector('[name="selection_lunar_birth"]');
      const updateFromSolar = () => {
        if (!solarInput.value.trim()) {
          lunarInput.value = '';
          return;
        }
        const yearOnly = yearOnlyInfoFromSolar(solarInput.value);
        if (yearOnly) {
          solarInput.value = yearOnly.solar;
          lunarInput.value = yearOnly.lunar;
          return;
        }
        const parts = solarDateParts(solarInput.value);
        if (!parts) return;
        const date = new Date(parts.year, parts.month - 1, parts.day);
        const lunar = lunarInfoForSolarDate(date);
        if (!lunar) return;
        solarInput.value = rocValueForDate(date);
        lunarInput.value = lunar.text;
      };
      const updateFromLunar = () => {
        if (!lunarInput.value.trim()) return;
        const referenceYear = solarDateParts(solarInput.value)?.year || new Date().getFullYear();
        const result = solarFromLunarInput(lunarInput.value, referenceYear);
        if (!result) return;
        solarInput.value = result.value;
        lunarInput.value = result.info.text;
      };
      solarInput.addEventListener('input', updateFromSolar);
      solarInput.addEventListener('change', updateFromSolar);
      lunarInput.addEventListener('change', updateFromLunar);
      lunarInput.addEventListener('blur', updateFromLunar);
      lunarInput.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        updateFromLunar();
      });
      if (solarInput.value) updateFromSolar();
      else if (lunarInput.value) updateFromLunar();
      row.querySelector('.remove').addEventListener('click', () => row.remove());
      const tableBody = document.querySelector('#dateSelectionTable tbody');
      if (!tableBody) return;
      tableBody.append(row);
    };
    document.getElementById('addDateSelection').addEventListener('click', () => addDateSelection());
    window.__addDateSelection = addDateSelection;
  }
})();

(() => {
  const overview = document.querySelector('.case-overview-view');
  const dueButton = document.getElementById('dueCasesButton');

  const parseDate = value => {
    const match = String(value || '').match(/(\d{3}|\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    if (!match) return null;
    const year = Number(match[1]) + (match[1].length === 3 ? 1911 : 0);
    const date = new Date(year, Number(match[2]) - 1, Number(match[3]), 12);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const relocationRecords = () => {
    try {
      const rows = JSON.parse(localStorage.getItem('relocation-case-records-v1') || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  };
  const showDueOverview = () => {
    if (!overview) return;
    const title = document.querySelector('.top h1');
    window.__closeAllAppViews();
    overview.classList.add('active');
    if (title) title.textContent = '即將到期';
    document.querySelector('.top .actions')?.style.setProperty('display', 'none');
    dueButton?.classList.add('active');

    const target = overview.querySelector('.overview-list-content');
    const cards = overview.querySelector('.overview-cards');
    if (!target || !cards) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const calendarDay = date => Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    ) / 86400000;
    const daysUntil = date => calendarDay(date) - calendarDay(today);
    const isWithin90Days = date => {
      const days = daysUntil(date);
      return days >= 0 && days <= 90;
    };
    const items = [];
    readRecords().forEach(record => {
      const fields = record?.fields || {};
      [['funeral_date', '出殯'], ['hundred_days', '百日'], ['anniversary', '對年']].forEach(([key, label]) => {
        const date = parseDate(fields[key]);
        if (date && isWithin90Days(date)) {
          items.push({
            date,
            label,
            caseNo: fields.case_no || '',
            detail: fields.case_name || '未命名案件',
            service: 'funeral'
          });
        }
      });
      (Array.isArray(record?.schedules) ? record.schedules : []).forEach(schedule => {
        const date = parseDate(schedule?.date);
        if (!date || !isWithin90Days(date)) return;
        const caseName = fields.case_name || '未命名案件';
        const scheduleItem = String(schedule?.item || '').trim() || '未命名法事';
        items.push({
          date,
          label: scheduleItem,
          dateLabel: '功德法事',
          caseNo: fields.case_no || '',
          detail: caseName,
          service: 'funeral'
        });
      });
    });
    relocationRecords().forEach(record => {
      const fields = record?.fields || {};
      [
        ['relocation_date', '遷葬'],
        ['relocation_tower_date', '晉塔'],
        ['relocation_plant_burial_date', '環保葬']
      ].forEach(([key, label]) => {
        const date = parseDate(fields[key]);
        if (!date || !isWithin90Days(date)) return;
        items.push({
          date,
          label,
          caseNo: fields.relocation_case_no || '',
          detail: fields.relocation_case_name || '未命名遷葬案件',
          service: 'relocation'
        });
      });
    });
    items.sort((a, b) => a.date - b.date);
    const tomorrow = items.filter(item => daysUntil(item.date) === 1).length;
    const nextThreeDays = items.filter(item => daysUntil(item.date) <= 3).length;
    const nextWeek = items.filter(item => daysUntil(item.date) <= 7).length;
    cards.innerHTML = [
      ['明天到期', tomorrow],
      ['3 天內到期', nextThreeDays],
      ['7 天內到期', nextWeek],
      ['90 天內到期', items.length]
    ]
      .map(([label, value]) => `<div class="card"><div class="metric">${label}</div><div class="number">${value}</div></div>`).join('');
    target.innerHTML = items.length ? '' : '<p class="empty-list">未來 90 天沒有禮儀或遷葬服務的到期事項。</p>';
    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'overview-row due-row';
      const typeClass = ['百日', '對年'].includes(item.label)
        ? ' due-type-memorial'
        : item.label === '出殯'
          ? ' due-type-funeral'
          : '';
      const serviceBadge = item.service === 'relocation'
        ? '<span class="due-service due-service-relocation">遷葬服務</span>'
        : '';
      row.innerHTML = `<strong>${item.caseNo || '未編號'}</strong><div>${serviceBadge}<span class="due-type${typeClass}">${item.label}</span>${item.detail}</div><span class="due-date">${item.dateLabel || item.label}：${item.date.getFullYear()}/${String(item.date.getMonth() + 1).padStart(2, '0')}/${String(item.date.getDate()).padStart(2, '0')}</span>`;
      target.append(row);
    });
  };
  dueButton?.addEventListener('click', () => window.setTimeout(showDueOverview, 0));
  window.addEventListener('funeral:cloud-synced', () => {
    if (overview?.classList.contains('active')) showDueOverview();
  });
  window.addEventListener('relocation:cloud-synced', () => {
    if (overview?.classList.contains('active')) showDueOverview();
  });
})();

(() => {
  const labels = { funeral_date: '出殯日期', birth_date: '出生日期', death_date: '過世日期' };
  const refreshLabel = input => {
    const base = labels[input.name];
    const field = input.closest('.field');
    const label = field?.querySelector(':scope > label');
    const info = lunarInfoForSolarDate(input.value);
    const lunarOutput = field?.querySelector(`[data-lunar-for="${input.name}"]`);
    if (lunarOutput) {
      lunarOutput.value = info?.text || '';
      if (label && base) label.textContent = base;
    } else if (label && base) {
      label.textContent = info ? `${base}（${info.text}）` : base;
    }
  };
  const birthDateExtra = document.querySelector('#basic input[name="birth_date_extra"]');
  const birthLunarExtra = document.querySelector('#basic input[name="birth_lunar_extra"]');
  const refreshBirthExtraLunar = () => {
    if (!birthDateExtra || !birthLunarExtra) return;
    const info = lunarInfoForSolarDate(birthDateExtra.value);
    const currentValue = birthLunarExtra.value.trim();
    const previousAutoValue = birthLunarExtra.dataset.autoLunarValue || '';
    let isAutoValue = birthLunarExtra.dataset.autoLunar === 'true';
    if (isAutoValue && currentValue && currentValue !== previousAutoValue) {
      isAutoValue = false;
      birthLunarExtra.dataset.autoLunar = 'false';
    }
    if (!info) {
      if (isAutoValue) birthLunarExtra.value = '';
      birthLunarExtra.dataset.autoLunarValue = '';
      return;
    }
    if (!currentValue || isAutoValue) {
      birthLunarExtra.value = info.text;
      birthLunarExtra.dataset.autoLunar = 'true';
      birthLunarExtra.dataset.autoLunarValue = info.text;
    }
  };
  const refreshAllLabels = () => {
    Object.keys(labels).forEach(name => {
      const input = document.querySelector(`#basic input[name="${name}"]`);
      if (input) refreshLabel(input);
    });
    refreshBirthExtraLunar();
  };
  birthLunarExtra?.addEventListener('input', () => {
    birthLunarExtra.dataset.autoLunar = 'false';
  });
  Object.keys(labels).forEach(name => {
    const input = document.querySelector(`#basic input[name="${name}"]`);
    if (!input) return;
    const convertLunarInput = () => {
      const value = input.value.trim();
      if (!value || solarDateParts(value)) { refreshLabel(input); return; }
      const result = solarFromLunarInput(value);
      if (!result) return;
      input.value = result.value;
      refreshLabel(input);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    input.addEventListener('blur', convertLunarInput);
    input.addEventListener('change', convertLunarInput);
  });
  window.refreshBasicLunarDates = refreshAllLabels;
  refreshAllLabels();
})();

// 所有可直接輸入內容的欄位都使用繁體中文文字輸入提示，避免倉頡輸入法
// 在日期、時間、電話、人數或數量欄位中從「中／倉」自動切成「英／倉」。
(() => {
  const textControlSelector = [
    'input:not([type])',
    'input[type="text"]',
    'input[type="search"]',
    'input[type="tel"]',
    'input[type="email"]',
    'input[type="url"]',
    'input[type="number"]',
    'textarea'
  ].join(',');
  const convertibleInputTypes = new Set(['search', 'tel', 'email', 'url', 'number']);

  const configureChineseTextControl = control => {
    if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement)) return;
    if (!control.matches(textControlSelector)) return;

    if (control instanceof HTMLInputElement && convertibleInputTypes.has(control.type)) {
      control.dataset.originalInputType = control.type;
      control.type = 'text';
    }

    control.lang = 'zh-Hant-TW';
    const requestedInputMode = control.classList.contains('relocation-time-digits') || control.classList.contains('relocation-kinship-count')
      ? 'numeric'
      : control.classList.contains('exact-date-input') && prefersMobileDateKeyboard()
        ? 'numeric'
        : 'text';
    if (control.getAttribute('inputmode') !== requestedInputMode) control.inputMode = requestedInputMode;
    control.autocapitalize = 'none';
    control.spellcheck = false;
  };

  const configureChineseTextControls = root => {
    if (root instanceof Element && root.matches(textControlSelector)) {
      configureChineseTextControl(root);
    }
    root.querySelectorAll?.(textControlSelector).forEach(configureChineseTextControl);
  };

  configureChineseTextControls(document);
  document.addEventListener('focusin', event => configureChineseTextControl(event.target));
  new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === 'attributes') {
        configureChineseTextControl(record.target);
        return;
      }
      record.addedNodes.forEach(node => {
        if (node instanceof Element) configureChineseTextControls(node);
      });
    });
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['type', 'inputmode']
  });

})();

// 左側功能依服務類型分層；遷葬服務先保留獨立的空白工作區，
// 不載入、儲存或顯示任何既有禮儀案件資料。
(() => {
  const nav = document.querySelector('.sidebar .nav');
  const main = document.querySelector('main.main');
  const formSection = document.querySelector('.section');
  if (!nav || !main || !formSection || nav.querySelector('.funeral-service-group')) return;

  const newCaseButton = document.getElementById('newCaseButton');
  const caseListButton = [...nav.querySelectorAll('button')]
    .find(button => (button.textContent || '').includes('案件列表'));
  if (!newCaseButton || !caseListButton) return;

  const makeServiceGroup = (className, title, open = false) => {
    const group = document.createElement('details');
    group.className = `service-nav-group ${className}`;
    group.open = open;
    const summary = document.createElement('summary');
    summary.textContent = title;
    const items = document.createElement('div');
    items.className = 'service-nav-items';
    group.append(summary, items);
    return { group, items };
  };

  const funeral = makeServiceGroup('funeral-service-group', '禮儀服務', true);
  nav.insertBefore(funeral.group, newCaseButton);
  funeral.items.append(newCaseButton, caseListButton);
  const archive = document.querySelector('.case-archive-navigation');
  if (archive) funeral.items.append(archive);

  const relocation = makeServiceGroup('relocation-service-group', '遷葬服務');
  const relocationNewButton = document.createElement('button');
  relocationNewButton.type = 'button';
  relocationNewButton.className = 'relocation-new-button';
  relocationNewButton.textContent = '＋　新增案件';
  const relocationListButton = document.createElement('button');
  relocationListButton.type = 'button';
  relocationListButton.className = 'relocation-list-button';
  relocationListButton.textContent = '▤　案件列表';
  const relocationArchive = document.createElement('div');
  relocationArchive.className = 'case-archive-navigation relocation-case-archive-navigation';
  relocation.items.append(relocationNewButton, relocationListButton, relocationArchive);
  funeral.group.after(relocation.group);

  const relocationNewView = document.createElement('section');
  relocationNewView.className = 'relocation-service-view relocation-new-view';
  relocationNewView.setAttribute('aria-label', '遷葬服務案件表單');
  relocationNewView.innerHTML = `
    <form id="relocationCaseForm" class="relocation-case-form">
      <div class="tabs relocation-form-tabs" role="tablist" aria-label="遷葬案件分頁">
        <button type="button" class="active" role="tab" aria-selected="true" data-relocation-form-tab="basic">基本資料</button>
        <button type="button" role="tab" aria-selected="false" data-relocation-form-tab="kinship">親屬系統表</button>
      </div>

      <div class="relocation-form-panel active" data-relocation-form-panel="basic" role="tabpanel">
      <section class="relocation-form-card relocation-workflow-card">
        <div class="relocation-workflow-heading">流程檢核</div>
        <div class="relocation-workflow-checks">
          ${['擇日', '送件', '骨灰罐刻字', '訂爐', '選位'].map(item => `
            <label><input type="checkbox" name="relocation_workflow" value="${item}">${item}</label>
          `).join('')}
        </div>
      </section>

      <section class="relocation-form-card">
        <div class="relocation-case-identity-row">
          <label>案號 <span class="required">*</span><input name="relocation_case_no" required placeholder="例如：202611005"></label>
          <label>案名 <span class="required">*</span><input name="relocation_case_name" required></label>
        </div>
        <div class="table-wrap relocation-contact-wrap">
          <table class="relocation-document-table relocation-contact-table">
            <thead><tr><th>聯絡人</th><th>關係</th><th>電話</th></tr></thead>
            <tbody>
              ${Array.from({ length: 3 }, (_, index) => `
                <tr data-contact-index="${index}">
                  <td><input data-contact-field="name" aria-label="聯絡人 ${index + 1}"></td>
                  <td><input data-contact-field="relation" aria-label="關係 ${index + 1}"></td>
                  <td><input data-contact-field="phone" aria-label="電話 ${index + 1}"></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="relocation-detail-grid">
          <fieldset class="relocation-choice-field">
            <legend>擇日狀況</legend>
            <div class="relocation-inline-choices">
              ${['起掘', '晉塔', '無'].map(item => `<label><input type="checkbox" name="relocation_date_status_primary" value="${item}">${item}</label>`).join('')}
            </div>
          </fieldset>
          <fieldset class="relocation-choice-field">
            <legend>晉塔法師</legend>
            <div class="relocation-inline-choices">
              ${['有', '無'].map(item => `<label><input type="checkbox" name="relocation_tower_master" value="${item}">${item}</label>`).join('')}
            </div>
          </fieldset>
          <label class="relocation-detail-wide">墓地位址<input name="relocation_cemetery_address"></label>
          <label class="relocation-detail-wide">遷葬日期時間<span class="relocation-date-time-inputs"><input type="date" name="relocation_date" aria-label="遷葬日期"><input type="text" class="relocation-time-digits" name="relocation_time" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="例如：0930" aria-label="遷葬時間"></span></label>
          <fieldset class="relocation-choice-field relocation-detail-wide">
            <legend>骨骸處理</legend>
            <div class="relocation-inline-choices">
              ${['金斗甕', '火化晉塔', '環保葬'].map(item => `<label><input type="checkbox" name="relocation_remains_handling" value="${item}">${item}</label>`).join('')}
            </div>
          </fieldset>
          <label class="relocation-detail-wide">骨罐樣式<input name="relocation_urn_style"></label>
          <label>晉塔地點<input name="relocation_tower_location"></label>
          <label>晉塔日期時間<span class="relocation-date-time-inputs"><input type="date" name="relocation_tower_date" aria-label="晉塔日期"><input type="text" class="relocation-time-digits" name="relocation_tower_time" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="例如：0930" aria-label="晉塔時間"></span></label>
          <label>環保葬地點<input name="relocation_plant_burial_location"></label>
          <label>環保葬日期時間<span class="relocation-date-time-inputs"><input type="date" name="relocation_plant_burial_date" aria-label="環保葬日期"><input type="text" class="relocation-time-digits" name="relocation_plant_burial_time" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="例如：0930" aria-label="環保葬時間"></span></label>
          <label class="relocation-detail-wide">服務履歷<textarea name="relocation_service_history"></textarea></label>
        </div>
      </section>

      <section class="relocation-form-card relocation-ancestor-card">
        <h2>先人</h2>
        <div class="table-wrap relocation-ancestor-wrap">
          <table class="relocation-document-table relocation-ancestor-table">
            <thead><tr><th>稱謂</th><th>姓名</th><th>出生日期</th><th>死亡日期</th><th aria-label="操作"></th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <button type="button" class="add relocation-ancestor-add">＋ 新增先人資料</button>
      </section>

      <section class="relocation-form-card relocation-family-card">
        <h2>家屬</h2>
        <div class="table-wrap relocation-family-wrap">
          <table class="relocation-document-table relocation-family-table">
            <colgroup><col><col><col><col><col></colgroup>
            <thead><tr><th>稱謂</th><th>姓名</th><th colspan="2">出生日期</th><th aria-label="操作"></th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <button type="button" class="add relocation-family-add">＋ 新增擇日資料</button>
      </section>

      <div class="relocation-form-actions">
        <button type="button" class="btn relocation-form-clear">清除</button>
        <button type="submit" class="btn primary relocation-form-save">儲存案件</button>
      </div>
      </div>

      <div class="relocation-form-panel" data-relocation-form-panel="kinship" role="tabpanel" hidden>
        <section class="relocation-form-card relocation-kinship-card">
          <div class="relocation-kinship-sheet-wrap">
            <div class="relocation-kinship-sheet">
              <h2>親屬系統表</h2>
              <div class="relocation-kinship-generations">
                ${Array.from({ length: 8 }, (_, generationIndex) => `
                  <div class="relocation-kinship-generation" data-kinship-generation="${generationIndex}">
                    <div class="relocation-kinship-row-labels"><span>關係或稱謂</span><span>姓名</span></div>
                    ${Array.from({ length: 7 }, (_, columnIndex) => {
                      const personIndex = generationIndex * 7 + columnIndex;
                      return `
                        <div class="relocation-kinship-person" data-kinship-person="${personIndex}">
                          <input data-kinship-field="relation" aria-label="第 ${generationIndex + 1} 代第 ${columnIndex + 1} 位關係或稱謂">
                          <input data-kinship-field="name" aria-label="第 ${generationIndex + 1} 代第 ${columnIndex + 1} 位姓名">
                          <button type="button" class="relocation-kinship-highlight" aria-label="標註第 ${generationIndex + 1} 代第 ${columnIndex + 1} 位姓名" aria-pressed="false" title="標註此姓名">★</button>
                        </div>
                      `;
                    }).join('')}
                  </div>
                `).join('')}
              </div>

              <div class="relocation-kinship-applicant">
                <input data-kinship-applicant aria-label="申請人姓名">
                <strong>【申請人】</strong>
              </div>

              <div class="relocation-kinship-statement">
                <p>以上申請起掘共 <input class="relocation-kinship-count" data-kinship-count inputmode="numeric" pattern="[0-9]*" maxlength="3" aria-label="申請起掘人數"> 位，確係為本人親屬，且填寫內容確實無訛，如有偽造、冒名或嗣後有第三人提出異議或主張時，概與貴管理所無涉，本人願負一切法律責任。</p>
                <label>具結人：<input data-kinship-declarant aria-label="具結人姓名"><span>（簽名或蓋章）</span></label>
              </div>
            </div>
          </div>
        </section>
      </div>
    </form>
  `;

  const relocationListView = document.createElement('section');
  relocationListView.className = 'relocation-service-view relocation-list-view';
  relocationListView.innerHTML = '<div class="relocation-list-content"></div>';
  formSection.before(relocationNewView, relocationListView);

  const relocationForm = relocationNewView.querySelector('#relocationCaseForm');
  let hasUnsavedRelocationChanges = false;
  const markRelocationDirty = () => {
    hasUnsavedRelocationChanges = true;
    setCaseStatus('輸入中');
  };
  const clearRelocationDirty = () => {
    hasUnsavedRelocationChanges = false;
  };
  const confirmDiscardUnsavedRelocation = () => {
    if (!hasUnsavedRelocationChanges) return true;
    const shouldLeave = window.confirm('此遷葬案件尚未同步雲端，確定要離開嗎？');
    if (shouldLeave) clearRelocationDirty();
    return shouldLeave;
  };
  window.addEventListener('beforeunload', event => {
    if (!hasUnsavedRelocationChanges) return;
    event.preventDefault();
    event.returnValue = '';
  });
  document.addEventListener('click', event => {
    if (!hasUnsavedRelocationChanges || !relocationNewView.classList.contains('active')) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('.relocation-form-tabs, .relocation-form-save, .relocation-word-export, .relocation-pdf-export')) return;
    const navigationTarget = target.closest([
      '.sidebar .nav button',
      '.sidebar .nav summary',
      '.case-archive-case-button',
      '.case-archive-month-summary'
    ].join(','));
    if (!navigationTarget || confirmDiscardUnsavedRelocation()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  const relocationFormTabs = [...relocationForm.querySelectorAll('[data-relocation-form-tab]')];
  const relocationFormPanels = [...relocationForm.querySelectorAll('[data-relocation-form-panel]')];
  const showRelocationFormTab = name => {
    relocationFormTabs.forEach(button => {
      const active = button.dataset.relocationFormTab === name;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    relocationFormPanels.forEach(panel => {
      const active = panel.dataset.relocationFormPanel === name;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
  };
  relocationFormTabs.forEach(button => {
    button.addEventListener('click', () => showRelocationFormTab(button.dataset.relocationFormTab));
  });
  const relocationDateInputSelector = [
    '[name="relocation_date"]',
    '[name="relocation_tower_date"]',
    '[name="relocation_plant_burial_date"]',
    '[data-family-field="solarBirth"]'
  ].join(',');
  const prepareRelocationDateInput = input => {
    if (!(input instanceof HTMLInputElement) || !input.matches(relocationDateInputSelector)) return;
    window.__prepareExactDateInput?.(input);
  };
  const prepareRelocationDates = root => {
    if (root instanceof HTMLInputElement) prepareRelocationDateInput(root);
    root.querySelectorAll?.(relocationDateInputSelector).forEach(prepareRelocationDateInput);
  };
  prepareRelocationDates(relocationForm);
  const relocationTimeInputs = [...relocationForm.querySelectorAll('.relocation-time-digits')];
  const validateRelocationTime = input => {
    const digits = String(input?.value || '').replace(/\D/g, '');
    const valid = !digits || (
      /^\d{4}$/.test(digits) &&
      Number(digits.slice(0, 2)) <= 23 &&
      Number(digits.slice(2)) <= 59
    );
    input?.setCustomValidity(valid ? '' : '請輸入四位數 24 小時制時間，例如 0930');
    return valid;
  };
  const showRelocationGuardMessage = message => {
    const status = document.getElementById('status');
    if (!status) return;
    status.textContent = message;
    status.style.background = '#9f2d2d';
    status.classList.add('show');
    window.setTimeout(() => {
      status.classList.remove('show');
      status.style.background = '';
    }, 3000);
  };
  const validateRelocationForm = () => {
    let firstInvalid = null;
    relocationForm.querySelectorAll(relocationDateInputSelector).forEach(input => {
      window.__formatExactDateInput?.(input);
      if (window.__validateExactDateInput?.(input) === false && !firstInvalid) firstInvalid = input;
    });
    relocationTimeInputs.forEach(input => {
      if (!validateRelocationTime(input) && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) {
      showRelocationFormTab('basic');
      firstInvalid.reportValidity();
      firstInvalid.focus();
      showRelocationGuardMessage('請檢查日期或時間格式');
      return false;
    }
    const missing = [
      [relocationForm.elements.relocation_case_no, '案號'],
      [relocationForm.elements.relocation_case_name, '案名']
    ].filter(([input]) => !String(input?.value || '').trim());
    if (missing.length) {
      showRelocationFormTab('basic');
      missing[0][0]?.focus();
      showRelocationGuardMessage(`請先填寫${missing.map(([, label]) => label).join('與')}`);
      return false;
    }
    if (!relocationForm.reportValidity()) {
      showRelocationFormTab('basic');
      showRelocationGuardMessage('請檢查必填欄位');
      return false;
    }
    return true;
  };
  const lunarFromRelocationSolar = value => {
    const match = String(value || '').trim().match(/^(\d{3}|\d{4})[/-](\d{2})[/-](\d{2})$/);
    if (!match) return '';
    const year = Number(match[1]) + (match[1].length === 3 ? 1911 : 0);
    return lunarText(`${year}-${match[2]}-${match[3]}`);
  };
  const relocationAncestorBody = relocationForm.querySelector('.relocation-ancestor-table tbody');
  const addRelocationAncestorRow = (person = {}) => {
    const row = document.createElement('tr');
    row.dataset.ancestorRow = 'true';
    row.innerHTML = `
      <td><input type="text" data-ancestor-field="title" aria-label="先人稱謂"></td>
      <td><input type="text" data-ancestor-field="name" aria-label="先人姓名"></td>
      <td><input type="text" data-ancestor-field="birth" aria-label="先人出生日期"></td>
      <td><input type="text" data-ancestor-field="death" aria-label="先人死亡日期"></td>
      <td><button type="button" class="btn remove relocation-ancestor-remove">刪除</button></td>
    `;
    ['title', 'name', 'birth', 'death'].forEach(field => {
      row.querySelector(`[data-ancestor-field="${field}"]`).value = person[field] || '';
    });
    row.querySelector('.relocation-ancestor-remove').addEventListener('click', () => {
      row.remove();
      markRelocationDirty();
    });
    relocationAncestorBody.append(row);
  };
  relocationForm.querySelector('.relocation-ancestor-add')
    ?.addEventListener('click', () => {
      addRelocationAncestorRow();
      markRelocationDirty();
    });
  const relocationFamilyBody = relocationForm.querySelector('.relocation-family-table tbody');
  const addRelocationFamilyRow = (person = {}) => {
    const row = document.createElement('tr');
    row.dataset.familyRow = 'true';
    row.innerHTML = `
      <td><input data-family-field="title" aria-label="家屬稱謂"></td>
      <td><input data-family-field="name" aria-label="家屬姓名"></td>
      <td class="birth-cell">
        <div class="relocation-family-date-field">
          <span>國</span><input data-family-field="solarBirth" placeholder="YYY/MM/DD" aria-label="家屬國曆出生日期">
        </div>
      </td>
      <td class="birth-cell">
        <div class="relocation-family-date-field">
          <span>農</span><input data-family-field="lunarBirth" aria-label="家屬農曆出生日期">
        </div>
      </td>
      <td><button type="button" class="btn remove relocation-family-remove">刪除</button></td>
    `;
    row.querySelector('[data-family-field="title"]').value = person.title || '';
    row.querySelector('[data-family-field="name"]').value = person.name || '';
    row.querySelector('[data-family-field="lunarBirth"]').value = person.lunarBirth || '';
    row.querySelector('[data-family-field="solarBirth"]').value = person.solarBirth || person.birthDate || '';
    const lunarInput = row.querySelector('[data-family-field="lunarBirth"]');
    const solarInput = row.querySelector('[data-family-field="solarBirth"]');
    const expectedLunar = lunarFromRelocationSolar(solarInput.value);
    const initialManual = typeof person.lunarManual === 'boolean'
      ? person.lunarManual
      : Boolean(lunarInput.value.trim() && lunarInput.value.trim() !== expectedLunar);
    row.dataset.lunarManual = String(initialManual);
    const refreshLunarAppearance = () => {
      const manual = row.dataset.lunarManual === 'true' && Boolean(lunarInput.value.trim());
      lunarInput.classList.toggle('manual-lunar-value', manual);
      lunarInput.title = manual ? '人工輸入的農曆日期，國曆變更時將保留此內容' : '依國曆日期自動換算';
    };
    const updateLunarFromSolar = () => {
      if (row.dataset.lunarManual === 'true') return;
      lunarInput.value = lunarFromRelocationSolar(solarInput.value);
      refreshLunarAppearance();
    };
    solarInput.addEventListener('input', () => window.setTimeout(updateLunarFromSolar, 0));
    solarInput.addEventListener('change', () => window.setTimeout(updateLunarFromSolar, 0));
    lunarInput.addEventListener('input', () => {
      row.dataset.lunarManual = String(Boolean(lunarInput.value.trim()));
      if (!lunarInput.value.trim()) updateLunarFromSolar();
      refreshLunarAppearance();
    });
    row.querySelector('.relocation-family-remove').addEventListener('click', () => {
      row.remove();
      markRelocationDirty();
    });
    relocationFamilyBody.append(row);
    prepareRelocationDates(row);
    if (!initialManual) updateLunarFromSolar();
    refreshLunarAppearance();
  };
  relocationForm.querySelector('.relocation-family-add')?.addEventListener('click', () => {
    addRelocationFamilyRow();
    markRelocationDirty();
  });
  const setKinshipHighlight = (person, highlighted) => {
    person.classList.toggle('is-highlighted', highlighted);
    const button = person.querySelector('.relocation-kinship-highlight');
    if (button) {
      button.setAttribute('aria-pressed', String(highlighted));
      button.title = highlighted ? '取消姓名標註' : '標註此姓名';
    }
  };
  relocationForm.querySelectorAll('.relocation-kinship-highlight').forEach(button => {
    button.addEventListener('click', () => {
      const person = button.closest('[data-kinship-person]');
      if (!person) return;
      setKinshipHighlight(person, !person.classList.contains('is-highlighted'));
      markRelocationDirty();
    });
  });
  relocationForm.addEventListener('input', event => {
    markRelocationDirty();
    const dateInput = event.target instanceof HTMLInputElement && event.target.matches(relocationDateInputSelector)
      ? event.target
      : null;
    if (dateInput) {
      if (!event.isComposing) window.__formatExactDateInput?.(dateInput);
      window.__validateExactDateInput?.(dateInput);
      return;
    }
    const input = event.target.closest?.('.relocation-time-digits, .relocation-kinship-count');
    if (!input) return;
    const maximumLength = input.classList.contains('relocation-kinship-count') ? 3 : 4;
    const digits = input.value.replace(/\D/g, '').slice(0, maximumLength);
    if (input.value !== digits) input.value = digits;
    if (input.classList.contains('relocation-time-digits')) validateRelocationTime(input);
  });
  relocationForm.addEventListener('change', markRelocationDirty);
  relocationForm.addEventListener('blur', event => {
    if (event.target instanceof HTMLInputElement && event.target.matches(relocationDateInputSelector)) {
      window.__validateExactDateInput?.(event.target);
    }
    if (event.target instanceof HTMLInputElement && event.target.classList.contains('relocation-time-digits')) {
      validateRelocationTime(event.target);
    }
  }, true);

  const relocationRecordsKey = 'relocation-case-records-v1';
  const readRelocationRecords = () => {
    const raw = localStorage.getItem(relocationRecordsKey);
    if (raw === null || raw === '') {
      return [];
    }
    try {
      const value = JSON.parse(raw);
      if (!Array.isArray(value)) throw new Error('資料格式不是案件清單');
      return value;
    } catch {
      document.body.dataset.relocationStorageStatus = 'corrupt';
      return [];
    }
  };
  const relocationValue = name => String(relocationForm.elements.namedItem(name)?.value || '').trim();
  const collectRelocationRecord = () => {
    const fields = {};
    relocationForm.querySelectorAll('[name]:not([type="checkbox"])').forEach(control => {
      fields[control.name] = String(control.value || '').trim();
    });
    const workflow = [...relocationForm.querySelectorAll('[name="relocation_workflow"]:checked')]
      .map(input => input.value);
    const choices = {};
    ['relocation_date_status_primary', 'relocation_remains_handling', 'relocation_tower_master'].forEach(name => {
      choices[name] = [...relocationForm.querySelectorAll(`[name="${name}"]:checked`)]
        .map(input => input.value);
    });
    const contacts = [...relocationForm.querySelectorAll('[data-contact-index]')].map(row => ({
      name: String(row.querySelector('[data-contact-field="name"]')?.value || '').trim(),
      relation: String(row.querySelector('[data-contact-field="relation"]')?.value || '').trim(),
      phone: String(row.querySelector('[data-contact-field="phone"]')?.value || '').trim()
    }));
    const ancestors = [...relocationAncestorBody.querySelectorAll('[data-ancestor-row]')].map(row => {
      const get = field => String(row.querySelector(`[data-ancestor-field="${field}"]`)?.value || '').trim();
      return { title: get('title'), name: get('name'), birth: get('birth'), death: get('death') };
    }).filter(person => Object.values(person).some(Boolean));
    const family = [...relocationFamilyBody.querySelectorAll('[data-family-row]')].map(row => {
      const get = field => String(row.querySelector(`[data-family-field="${field}"]`)?.value || '').trim();
      return {
        title: get('title'),
        name: get('name'),
        lunarBirth: get('lunarBirth'),
        solarBirth: get('solarBirth'),
        lunarManual: row.dataset.lunarManual === 'true'
      };
    }).filter(person => Object.values(person).some(Boolean));
    const kinship = {
      people: [...relocationForm.querySelectorAll('[data-kinship-person]')].map(person => ({
        relation: String(person.querySelector('[data-kinship-field="relation"]')?.value || '').trim(),
        name: String(person.querySelector('[data-kinship-field="name"]')?.value || '').trim(),
        highlighted: person.classList.contains('is-highlighted')
      })),
      applicant: String(relocationForm.querySelector('[data-kinship-applicant]')?.value || '').trim(),
      excavationCount: String(relocationForm.querySelector('[data-kinship-count]')?.value || '').trim(),
      declarant: String(relocationForm.querySelector('[data-kinship-declarant]')?.value || '').trim()
    };
    return { fields, workflow, choices, contacts, ancestors, family, kinship, updatedAt: new Date().toISOString() };
  };

  const formatRelocationDate = value => {
    const text = String(value || '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text.replaceAll('-', '/') : text;
  };
  const relocationChoiceSummary = (selected, options) => {
    const values = Array.isArray(selected) ? selected : [];
    return options.map(option => `${values.includes(option) ? '☑' : '☐'} ${option}`).join('　');
  };
  const normalizeRelocationChoices = (name, values) => {
    const selected = Array.isArray(values) ? values : [];
    return selected.map(value =>
      name === 'relocation_remains_handling' && value === '火化' ? '火化晉塔' : value
    );
  };
  const buildRelocationWordData = record => {
    const fields = record?.fields || {};
    const choices = record?.choices || {};
    const contacts = Array.isArray(record?.contacts) ? record.contacts : [];
    const legacyAncestor = {
      title: fields.relocation_ancestor_title || '',
      name: fields.relocation_ancestor_name || '',
      birth: fields.relocation_ancestor_birth_text || '',
      death: fields.relocation_ancestor_death_text || ''
    };
    const ancestors = Array.isArray(record?.ancestors) && record.ancestors.length
      ? record.ancestors
      : Object.values(legacyAncestor).some(Boolean) ? [legacyAncestor] : [];
    const primaryAncestor = ancestors[0] || {};
    const family = Array.isArray(record?.family) ? record.family : [];
    const data = {
      workflow: relocationChoiceSummary(record?.workflow, ['擇日', '送件', '骨灰罐刻字', '訂爐', '選位']),
      case_no: fields.relocation_case_no || '',
      case_name: fields.relocation_case_name || '',
      date_status: relocationChoiceSummary(choices.relocation_date_status_primary, ['起掘', '晉塔', '無']),
      tower_master: relocationChoiceSummary(choices.relocation_tower_master, ['有', '無']),
      cemetery_address: fields.relocation_cemetery_address || '',
      relocation_date: formatRelocationDate(fields.relocation_date),
      relocation_time: fields.relocation_time || '',
      remains_handling: relocationChoiceSummary(
        normalizeRelocationChoices('relocation_remains_handling', choices.relocation_remains_handling),
        ['金斗甕', '火化晉塔', '環保葬']
      ),
      urn_style: fields.relocation_urn_style || '',
      tower_location: fields.relocation_tower_location || '',
      tower_date: formatRelocationDate(fields.relocation_tower_date),
      tower_time: fields.relocation_tower_time || '',
      eco_location: fields.relocation_plant_burial_location || '',
      eco_date: formatRelocationDate(fields.relocation_plant_burial_date),
      eco_time: fields.relocation_plant_burial_time || '',
      service_history: fields.relocation_service_history || '',
      ancestor_title: primaryAncestor.title || '',
      ancestor_name: primaryAncestor.name || '',
      ancestor_birth: primaryAncestor.birth || '',
      ancestor_death: primaryAncestor.death || ''
    };
    for (let index = 0; index < 3; index += 1) {
      const slot = String(index + 1).padStart(2, '0');
      const contact = contacts[index] || {};
      data[`contact_${slot}_name`] = contact.name || '';
      data[`contact_${slot}_relation`] = contact.relation || '';
      data[`contact_${slot}_phone`] = contact.phone || '';
    }
    for (let index = 0; index < 12; index += 1) {
      const slot = String(index + 1).padStart(2, '0');
      const person = ancestors[index] || {};
      data[`ancestor_${slot}_title`] = person.title || '';
      data[`ancestor_${slot}_name`] = person.name || '';
      data[`ancestor_${slot}_birth`] = person.birth || '';
      data[`ancestor_${slot}_death`] = person.death || '';
    }
    for (let index = 0; index < 12; index += 1) {
      const slot = String(index + 1).padStart(2, '0');
      const person = family[index] || {};
      data[`family_${slot}_title`] = person.title || '';
      data[`family_${slot}_name`] = person.name || '';
      data[`family_${slot}_lunar`] = person.lunarBirth || '';
      data[`family_${slot}_solar`] = formatRelocationDate(person.solarBirth || person.birthDate || '');
      data[`family_${slot}_fate`] = person.fate || '';
    }
    return data;
  };

  const downloadRelocationWord = record => {
    if (window.funeralCloud?.readOnly) {
      window.alert('此帳號僅可瀏覽，不能匯出 Word。');
      return;
    }
    const Docxtemplater = window.docxtemplater || window.Docxtemplater;
    document.body.dataset.relocationWordExportStatus = 'starting';
    delete document.body.dataset.relocationWordExportBytes;
    delete document.body.dataset.relocationWordExportName;
    if (!window.PizZip || !Docxtemplater || !window.RELOCATION_WORD_TEMPLATE_BASE64) {
      document.body.dataset.relocationWordExportStatus = 'missing-dependency';
      window.alert('遷葬 Word 匯出元件尚未載入完成，請重新整理頁面後再試。');
      return;
    }
    try {
      const binary = window.atob(window.RELOCATION_WORD_TEMPLATE_BASE64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const template = new Docxtemplater(new window.PizZip(bytes), {
        paragraphLoop: true,
        linebreaks: true,
        delimiters: { start: '{{', end: '}}' }
      });
      template.render(buildRelocationWordData(record));
      const blob = typeof template.toBlob === 'function'
        ? template.toBlob()
        : template.getZip().generate({
            type: 'blob',
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          });
      const caseName = String(record?.fields?.relocation_case_name || '遷葬案件').trim() || '遷葬案件';
      const safeName = `${caseName}－遷葬服務履歷`.replace(/[\\/:*?"<>|]/g, '_');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName}.docx`;
      document.body.append(link);
      link.click();
      link.remove();
      document.body.dataset.relocationWordExportStatus = 'success';
      document.body.dataset.relocationWordExportBytes = String(blob.size);
      document.body.dataset.relocationWordExportName = link.download;
      window.flash?.('遷葬 Word 檔已下載');
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (error) {
      console.error('Relocation Word export failed', error);
      document.body.dataset.relocationWordExportStatus = 'error';
      window.alert(`遷葬 Word 匯出失敗：${error?.message || '範本欄位格式錯誤'}`);
    }
  };

  const escapeRelocationPdfText = value => String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
  const downloadRelocationKinshipPdf = () => {
    if (window.funeralCloud?.readOnly) {
      window.alert('此帳號僅可瀏覽，不能匯出 PDF。');
      return;
    }
    const sheet = relocationForm.querySelector('.relocation-kinship-sheet');
    if (!sheet) {
      window.alert('找不到親屬系統表內容，請重新整理頁面後再試。');
      return;
    }
    const printWindow = window.open('', '_blank', 'width=1200,height=850');
    if (!printWindow) {
      window.alert('瀏覽器封鎖了匯出視窗，請允許此網站開啟彈出視窗後再試。');
      return;
    }
    const clonedSheet = sheet.cloneNode(true);
    clonedSheet.querySelectorAll('.relocation-kinship-highlight').forEach(button => button.remove());
    clonedSheet.querySelectorAll('input').forEach(input => {
      const value = document.createElement('span');
      value.className = input.matches('[data-kinship-field="name"]')
        ? 'print-kinship-name'
        : 'print-kinship-value';
      value.textContent = input.value || '';
      input.replaceWith(value);
    });
    const caseName = String(relocationForm.elements.relocation_case_name?.value || '遷葬案件').trim() || '遷葬案件';
    const caseNo = String(relocationForm.elements.relocation_case_no?.value || '').trim();
    const safeTitle = `${caseName}－親屬系統表`.replace(/[\\/:*?"<>|]/g, '_');
    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="zh-Hant"><head><meta charset="utf-8"><title>${escapeRelocationPdfText(safeTitle)}</title>
      <style>
        @page { size: A4 landscape; margin: 8mm; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #fff; color: #111827; }
        body { font-family: "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif; }
        .print-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2mm; color: #334155; font-size: 16px; }
        .print-header strong { color: #111827; font-size: 18px; }
        .relocation-kinship-sheet { width: 100%; min-width: 0; padding: 0; }
        .relocation-kinship-sheet > h2 { margin: 0 0 2mm; color: #111827; font-size: 22px; text-align: center; letter-spacing: .16em; }
        .relocation-kinship-generations { display: grid; gap: 1.5mm; }
        .relocation-kinship-generation { position: relative; display: grid; grid-template-columns: 22mm repeat(7, minmax(0, 1fr)); gap: 2.5mm; align-items: stretch; }
        .relocation-kinship-generation:not(:last-child)::after { position: absolute; right: 2mm; bottom: -1mm; left: 25mm; border-bottom: .25mm solid #64748b; content: ''; }
        .relocation-kinship-row-labels { display: grid; grid-template-rows: 5.5mm 7mm; align-items: center; color: #1f2937; font-size: 16px; font-weight: 700; text-align: right; }
        .relocation-kinship-person { position: relative; z-index: 1; display: grid; grid-template-rows: 5.5mm 7mm; border: .25mm solid #334155; background: #fff; }
        .print-kinship-value, .print-kinship-name { display: flex; align-items: center; justify-content: center; min-width: 0; overflow: hidden; padding: .35mm 1mm; text-align: center; font-size: 16px; line-height: 1.1; overflow-wrap: anywhere; }
        .print-kinship-name { border-top: .25mm solid #94a3b8; }
        .relocation-kinship-person.is-highlighted .print-kinship-name { background: #fff1a8; color: #9a4d00; font-weight: 800; }
        .relocation-kinship-generation:not(:last-child) .relocation-kinship-person::after,
        .relocation-kinship-generation:last-child .relocation-kinship-person:nth-child(5)::after { position: absolute; right: 50%; bottom: -4mm; z-index: 2; color: #111827; content: '▼'; font-size: 7pt; transform: translateX(50%); }
        .relocation-kinship-applicant { display: grid; grid-template-columns: 22mm repeat(7, minmax(0, 1fr)); gap: 2.5mm; justify-items: center; width: 100%; margin: 2mm 0 1mm; }
        .relocation-kinship-applicant .print-kinship-value { grid-column: 5; grid-row: 1; width: 30mm; min-height: 9mm; border: .75mm double #334155; font-size: 16px; }
        .relocation-kinship-applicant strong { grid-column: 5; grid-row: 2; margin-top: .5mm; font-size: 16px; letter-spacing: .06em; white-space: nowrap; }
        .relocation-kinship-statement { max-width: none; margin: 0 auto; font-size: 16px; line-height: 1.3; }
        .relocation-kinship-statement p { margin: 0; }
        .relocation-kinship-statement .print-kinship-value { display: inline-flex; width: 12mm; min-height: 5mm; border-bottom: .25mm solid #111827; vertical-align: middle; }
        .relocation-kinship-statement label { display: flex; justify-content: center; align-items: center; gap: 2mm; margin-top: 2mm; font-size: 16px; font-weight: 700; }
        .relocation-kinship-statement label .print-kinship-value { width: 42mm; min-height: 6mm; border-bottom: .25mm solid #111827; }
        .relocation-kinship-statement label span { font-weight: 400; }
      </style></head><body>
        <div class="print-header"><strong>${escapeRelocationPdfText(caseName)}</strong><span>${caseNo ? `案號：${escapeRelocationPdfText(caseNo)}` : ''}</span></div>
        ${clonedSheet.outerHTML}
      </body></html>`);
    printWindow.document.close();
    printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
    window.setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 250);
  };

  const topActions = document.querySelector('.top .actions');
  const relocationTopActions = document.createElement('div');
  relocationTopActions.className = 'relocation-top-actions';
  const relocationSaveButton = relocationForm.querySelector('.relocation-form-save');
  const showRelocationSaveFeedback = state => {
    if (!relocationSaveButton) return;
    if (!relocationSaveButton.dataset.defaultLabel) {
      relocationSaveButton.dataset.defaultLabel = relocationSaveButton.textContent.trim();
    }
    if (relocationSaveButton.__saveFeedbackTimer) {
      window.clearTimeout(relocationSaveButton.__saveFeedbackTimer);
    }
    relocationSaveButton.classList.remove('is-saving', 'is-saved', 'is-save-error');
    if (state === 'saving') {
      relocationSaveButton.classList.add('is-saving');
      relocationSaveButton.textContent = '儲存中…';
      return;
    }
    relocationSaveButton.classList.add(state === 'saved' ? 'is-saved' : 'is-save-error');
    relocationSaveButton.textContent = state === 'saved' ? '已同步 ✓' : '請檢查欄位';
    relocationSaveButton.__saveFeedbackTimer = window.setTimeout(() => {
      relocationSaveButton.classList.remove('is-saving', 'is-saved', 'is-save-error');
      relocationSaveButton.textContent = relocationSaveButton.dataset.defaultLabel || '儲存案件';
    }, 3000);
  };
  const relocationWordButton = document.createElement('button');
  relocationWordButton.type = 'button';
  relocationWordButton.className = 'btn export-word-case relocation-word-export';
  relocationWordButton.textContent = '匯出 Word';
  const relocationPdfButton = document.createElement('button');
  relocationPdfButton.type = 'button';
  relocationPdfButton.className = 'btn relocation-pdf-export';
  relocationPdfButton.textContent = '系統表匯出';
  if (relocationSaveButton) {
    relocationSaveButton.classList.add('relocation-top-save');
    relocationSaveButton.setAttribute('form', 'relocationCaseForm');
    relocationTopActions.append(relocationSaveButton, relocationWordButton, relocationPdfButton);
  }
  topActions?.append(relocationTopActions);
  relocationWordButton.addEventListener('click', () => {
    if (hasUnsavedRelocationChanges) {
      window.alert('目前有尚未同步雲端的修改，請先按「儲存案件」再匯出 Word。');
      return;
    }
    if (!validateRelocationForm()) return;
    downloadRelocationWord(collectRelocationRecord());
  });
  relocationPdfButton.addEventListener('click', () => {
    if (hasUnsavedRelocationChanges) {
      window.alert('目前有尚未同步雲端的修改，請先按「儲存案件」再匯出 PDF。');
      return;
    }
    if (!validateRelocationForm()) return;
    downloadRelocationKinshipPdf();
  });

  const resetRelocationForm = () => {
    relocationForm.reset();
    relocationForm.querySelectorAll('[data-kinship-person]')
      .forEach(person => setKinshipHighlight(person, false));
    relocationAncestorBody.replaceChildren();
    relocationFamilyBody.replaceChildren();
    relocationForm.dataset.editingCaseNo = '';
    relocationTimeInputs.forEach(input => input.setCustomValidity(''));
    clearRelocationDirty();
    showRelocationFormTab('basic');
  };

  const loadRelocationRecord = record => {
    resetRelocationForm();
    Object.entries(record?.fields || {}).forEach(([name, value]) => {
      const control = relocationForm.querySelector(`[name="${CSS.escape(name)}"]:not([type="checkbox"])`);
      if (control) control.value = value || '';
    });
    relocationForm.querySelectorAll('[name="relocation_workflow"]').forEach(input => {
      input.checked = (record?.workflow || []).includes(input.value);
    });
    ['relocation_date_status_primary', 'relocation_remains_handling', 'relocation_tower_master'].forEach(name => {
      const savedValues = normalizeRelocationChoices(name, Array.isArray(record?.choices?.[name])
        ? record.choices[name]
        : String(record?.fields?.[name] || '').split(/[、,]/).map(value => value.trim()).filter(Boolean));
      relocationForm.querySelectorAll(`[name="${name}"]`).forEach(input => {
        input.checked = savedValues.includes(input.value);
      });
    });
    [...relocationForm.querySelectorAll('[data-contact-index]')].forEach((row, index) => {
      const contact = record?.contacts?.[index] || {};
      row.querySelector('[data-contact-field="name"]').value = contact.name || '';
      row.querySelector('[data-contact-field="relation"]').value = contact.relation || '';
      row.querySelector('[data-contact-field="phone"]').value = contact.phone || '';
    });
    const legacyAncestor = {
      title: record?.fields?.relocation_ancestor_title || '',
      name: record?.fields?.relocation_ancestor_name || '',
      birth: record?.fields?.relocation_ancestor_birth_text || '',
      death: record?.fields?.relocation_ancestor_death_text || ''
    };
    const savedAncestors = Array.isArray(record?.ancestors) && record.ancestors.length
      ? record.ancestors
      : Object.values(legacyAncestor).some(value => String(value || '').trim()) ? [legacyAncestor] : [];
    savedAncestors
      .filter(person => person && Object.values(person).some(value => String(value || '').trim()))
      .forEach(addRelocationAncestorRow);
    (Array.isArray(record?.family) ? record.family : [])
      .filter(person => person && Object.values(person).some(value => String(value || '').trim()))
      .forEach(addRelocationFamilyRow);
    [...relocationForm.querySelectorAll('[data-kinship-person]')].forEach((person, index) => {
      const savedPerson = record?.kinship?.people?.[index] || {};
      person.querySelector('[data-kinship-field="relation"]').value = savedPerson.relation || '';
      person.querySelector('[data-kinship-field="name"]').value = savedPerson.name || '';
      setKinshipHighlight(person, savedPerson.highlighted === true);
    });
    const kinshipFields = {
      '[data-kinship-applicant]': record?.kinship?.applicant,
      '[data-kinship-count]': record?.kinship?.excavationCount,
      '[data-kinship-declarant]': record?.kinship?.declarant
    };
    Object.entries(kinshipFields).forEach(([selector, value]) => {
      const input = relocationForm.querySelector(selector);
      if (input) input.value = value || '';
    });
    prepareRelocationDates(relocationForm);
    relocationForm.dataset.editingCaseNo = record?.fields?.relocation_case_no || '';
    clearRelocationDirty();
    setCaseStatus('已同步雲端');
  };

  const relocationDateParts = value => {
    const match = String(value || '').trim().match(/^(\d{3}|\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!match) return { year: '未排日期', month: '00' };
    const year = Number(match[1]) + (match[1].length === 3 ? 1911 : 0);
    return { year: String(year), month: match[2].padStart(2, '0') };
  };

  const markRelocationCaseActive = caseNo => {
    const selectedCaseNo = String(caseNo || '').trim();
    relocationArchive.querySelectorAll('.case-archive-case-button').forEach(button => {
      const selected = Boolean(selectedCaseNo) && button.dataset.caseNo === selectedCaseNo;
      button.classList.toggle('case-selected', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  };

  const showRelocationMonthPage = (year, month) => {
    const filtered = readRelocationRecords()
      .filter(record => {
        const parts = relocationDateParts(record?.fields?.relocation_date);
        return parts.year === year && parts.month === month;
      })
      .sort((left, right) =>
        String(left?.fields?.relocation_case_no || '').localeCompare(
          String(right?.fields?.relocation_case_no || ''),
          'zh-Hant',
          { numeric: true }
        )
      );
    const title = year === '未排日期' ? '未排日期遷葬案件' : `${year}年${Number(month)}月遷葬案件`;
    showRelocationView(relocationListView, title, relocationListButton);
    const content = relocationListView.querySelector('.relocation-list-content');
    content.innerHTML = `
      <h2>${title}</h2>
      <div class="case-archive-table-wrap">
        <div class="case-archive-header relocation-archive-header">
          <span>案件編號</span><span>案名</span><span>遷葬日期</span>
          <span>墓地位址</span><span>晉塔地點</span>
        </div>
        <div class="case-archive-content"></div>
      </div>
    `;
    const rows = content.querySelector('.case-archive-content');
    if (!filtered.length) rows.innerHTML = '<p class="empty-list">此月份目前沒有遷葬案件。</p>';

    filtered.forEach(record => {
      const fields = record?.fields || {};
      const row = document.createElement('div');
      row.className = 'case-archive-row relocation-archive-row';
      const grid = document.createElement('div');
      grid.className = 'case-archive-data-grid';
      [
        fields.relocation_case_no,
        fields.relocation_case_name,
        formatRelocationDate(fields.relocation_date),
        fields.relocation_cemetery_address,
        fields.relocation_tower_location
      ].forEach(value => {
        const cell = document.createElement('span');
        cell.textContent = value || '—';
        grid.append(cell);
      });
      row.append(grid);

      const actions = document.createElement('div');
      actions.className = 'case-archive-actions';
      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'btn';
      editButton.textContent = '編輯';
      editButton.addEventListener('click', () => {
        loadRelocationRecord(record);
        markRelocationCaseActive(fields.relocation_case_no);
        showRelocationView(relocationNewView, `編輯遷葬案件｜${fields.relocation_case_name || '未命名案件'}`, relocationNewButton);
      });

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'btn delete-case';
      deleteButton.textContent = '刪除';
      deleteButton.addEventListener('click', async () => {
        if (window.funeralCloud?.readOnly) {
          window.alert('此帳號僅可瀏覽，不能刪除案件。');
          return;
        }
        const caseNo = String(fields.relocation_case_no || '').trim();
        const caseName = fields.relocation_case_name || '未命名案件';
        if (!window.confirm(`確定要刪除遷葬案件「${caseNo} ${caseName}」嗎？`)) return;
        if (!window.relocationCloud?.deleteCase) {
          window.alert('遷葬雲端服務尚未就緒，請重新整理後再試。');
          return;
        }
        deleteButton.disabled = true;
        try {
          await window.relocationCloud.deleteCase(caseNo);
          renderRelocationList();
          showRelocationMonthPage(year, month);
          window.flash?.('遷葬案件已從雲端刪除，並保留復原紀錄。');
        } catch (error) {
          window.alert(`遷葬案件刪除失敗：${error?.message || '雲端連線失敗'}`);
        } finally {
          deleteButton.disabled = false;
        }
      });

      const wordButton = document.createElement('button');
      wordButton.type = 'button';
      wordButton.className = 'btn export-word-case';
      wordButton.textContent = '匯出 Word';
      wordButton.addEventListener('click', () => downloadRelocationWord(record));

      actions.append(editButton, deleteButton, wordButton);
      row.append(actions);
      rows.append(row);
    });

    relocationArchive.querySelectorAll('.case-archive-month-summary')
      .forEach(summary => summary.classList.remove('archive-active'));
    relocationArchive.querySelector(
      `.case-archive-month-summary[data-year="${CSS.escape(year)}"][data-month="${CSS.escape(month)}"]`
    )?.classList.add('archive-active');
  };

  const renderRelocationList = () => {
    const previouslyOpenYear = relocationArchive.querySelector(':scope > details[open]')?.dataset.year || '';
    const previouslyOpenMonths = new Set(
      [...relocationArchive.querySelectorAll('.case-archive-month-group[open]')]
        .map(group => `${group.dataset.year}-${group.dataset.month}`)
    );
    const hadRenderedMonths = Boolean(relocationArchive.querySelector('.case-archive-month-group'));
    const groups = new Map();
    readRelocationRecords().forEach(record => {
      const { year, month } = relocationDateParts(record?.fields?.relocation_date);
      if (!groups.has(year)) groups.set(year, new Map());
      const months = groups.get(year);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(record);
    });

    relocationArchive.replaceChildren();
    if (!groups.size) {
      relocationArchive.innerHTML = '<div class="case-archive-empty">尚無遷葬案件目錄</div>';
      return;
    }

    const years = [...groups.keys()].sort((a, b) => {
      if (a === '未排日期') return 1;
      if (b === '未排日期') return -1;
      return a.localeCompare(b, 'zh-Hant', { numeric: true });
    });
    const currentYear = String(new Date().getFullYear());
    const openYear = groups.has(previouslyOpenYear)
      ? previouslyOpenYear
      : groups.has(currentYear)
        ? currentYear
        : years.find(year => year !== '未排日期') || years[0];

    years.forEach(year => {
      const yearGroup = document.createElement('details');
      yearGroup.dataset.year = year;
      yearGroup.open = year === openYear;
      const yearSummary = document.createElement('summary');
      yearSummary.textContent = year === '未排日期' ? '未排日期' : `${year}年`;
      yearGroup.append(yearSummary);

      [...groups.get(year).entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .forEach(([month, monthRecords]) => {
          monthRecords.sort((left, right) =>
            String(left?.fields?.relocation_case_no || '').localeCompare(
              String(right?.fields?.relocation_case_no || ''),
              'zh-Hant',
              { numeric: true }
            )
          );
          const monthGroup = document.createElement('details');
          monthGroup.className = 'case-archive-month-group';
          monthGroup.dataset.year = year;
          monthGroup.dataset.month = month;
          monthGroup.open = hadRenderedMonths && previouslyOpenMonths.has(`${year}-${month}`);

          const monthSummary = document.createElement('summary');
          monthSummary.className = 'case-archive-month-summary';
          monthSummary.dataset.year = year;
          monthSummary.dataset.month = month;
          monthSummary.textContent = year === '未排日期'
            ? `未排日期（${monthRecords.length}）`
            : `${Number(month)}月（${monthRecords.length}）`;
          monthSummary.addEventListener('click', event => {
            event.stopPropagation();
            if (!monthGroup.open) showRelocationMonthPage(year, month);
          });
          monthGroup.append(monthSummary);

          const caseList = document.createElement('div');
          caseList.className = 'case-archive-month-cases';
          monthRecords.forEach(record => {
            const fields = record?.fields || {};
            const caseButton = document.createElement('button');
            caseButton.type = 'button';
            caseButton.className = 'case-archive-case-button';
            caseButton.dataset.caseNo = String(fields.relocation_case_no || '').trim();
            caseButton.title = `${fields.relocation_case_no || '未填案號'} ${fields.relocation_case_name || '未命名案件'}`;
            const caseNo = document.createElement('span');
            caseNo.className = 'case-archive-case-no';
            caseNo.textContent = fields.relocation_case_no || '未填案號';
            const caseName = document.createElement('span');
            caseName.className = 'case-archive-case-name';
            caseName.textContent = fields.relocation_case_name || '未命名案件';
            caseButton.append(caseNo, caseName);
            caseButton.addEventListener('click', event => {
              event.stopPropagation();
              loadRelocationRecord(record);
              markRelocationCaseActive(caseButton.dataset.caseNo);
              showRelocationView(relocationNewView, `編輯遷葬案件｜${fields.relocation_case_name || '未命名案件'}`, relocationNewButton);
            });
            caseList.append(caseButton);
          });
          monthGroup.append(caseList);
          yearGroup.append(monthGroup);
        });
      relocationArchive.append(yearGroup);
    });
    markRelocationCaseActive(relocationForm.dataset.editingCaseNo);
  };

  const hideRelocationViews = () => {
    relocationNewView.classList.remove('active');
    relocationListView.classList.remove('active');
    relocationNewButton.classList.remove('active');
    relocationListButton.classList.remove('active');
    topActions?.classList.remove('relocation-actions-active');
    topActions?.style.removeProperty('display');
  };

  const originalCloseAllAppViews = window.__closeAllAppViews;
  window.__closeAllAppViews = () => {
    originalCloseAllAppViews?.();
    hideRelocationViews();
  };

  const showRelocationView = (view, title, button) => {
    window.__closeAllAppViews?.();
    document.querySelector('.top')?.style.removeProperty('display');
    const showFormActions = view === relocationNewView;
    topActions?.classList.toggle('relocation-actions-active', showFormActions);
    if (topActions) topActions.style.display = showFormActions ? 'flex' : 'none';
    const headerTitle = document.querySelector('.top h1');
    if (headerTitle) headerTitle.textContent = title;
    if (showFormActions) {
      setCaseStatus(relocationForm.dataset.editingCaseNo ? '已同步雲端' : '輸入中');
    }
    view.classList.add('active');
    button.classList.add('active');
    relocation.group.open = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  relocationNewButton.addEventListener('click', () => {
    resetRelocationForm();
    showRelocationView(relocationNewView, '新增遷葬案件', relocationNewButton);
  });
  relocationListButton.addEventListener('click', () => {
    renderRelocationList();
    const latest = readRelocationRecords()
      .map(record => ({ record, ...relocationDateParts(record?.fields?.relocation_date) }))
      .sort((left, right) => {
        const leftKey = left.year === '未排日期' ? '000000' : `${left.year}${left.month}`;
        const rightKey = right.year === '未排日期' ? '000000' : `${right.year}${right.month}`;
        return leftKey.localeCompare(rightKey);
      })
      .at(-1);
    if (latest) {
      const monthGroup = relocationArchive.querySelector(
        `.case-archive-month-group[data-year="${CSS.escape(latest.year)}"][data-month="${CSS.escape(latest.month)}"]`
      );
      if (monthGroup) {
        monthGroup.parentElement.open = true;
        monthGroup.open = true;
      }
      showRelocationMonthPage(latest.year, latest.month);
    } else {
      showRelocationView(relocationListView, '遷葬案件列表', relocationListButton);
      relocationListView.querySelector('.relocation-list-content').innerHTML =
        '<p class="empty-list">目前尚無遷葬案件。</p>';
    }
  });

  relocationForm.querySelector('.relocation-form-clear')?.addEventListener('click', () => {
    if (
      hasUnsavedRelocationChanges &&
      !window.confirm('確定要清除此遷葬案件尚未同步的內容嗎？')
    ) return;
    resetRelocationForm();
    setCaseStatus('輸入中');
    window.flash?.('已清除遷葬案件內容');
  });
  relocationForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!validateRelocationForm()) {
      showRelocationSaveFeedback('error');
      return;
    }
    if (!window.relocationCloud?.saveCase) {
      window.alert('遷葬雲端服務尚未就緒，請重新整理後再試。');
      showRelocationSaveFeedback('error');
      return;
    }
    const record = collectRelocationRecord();
    const editingCaseNo = relocationForm.dataset.editingCaseNo || '';
    const currentCaseNo = relocationValue('relocation_case_no');
    const duplicateRecord = readRelocationRecords().find(item => {
      const savedCaseNo = String(item?.fields?.relocation_case_no || '').trim();
      return savedCaseNo === currentCaseNo && savedCaseNo !== editingCaseNo;
    });
    if (duplicateRecord) {
      window.alert(`案號「${currentCaseNo}」已存在，請從案件列表開啟原案件編輯，或更換案號。`);
      relocationForm.elements.relocation_case_no?.focus();
      showRelocationSaveFeedback('error');
      return;
    }
    if (relocationSaveButton) relocationSaveButton.disabled = true;
    showRelocationSaveFeedback('saving');
    setCaseStatus('同步中');
    try {
      await window.relocationCloud.saveCase(record, editingCaseNo);
      relocationForm.dataset.editingCaseNo = currentCaseNo;
      const headerTitle = document.querySelector('.top h1');
      if (headerTitle) headerTitle.textContent = `編輯遷葬案件｜${relocationValue('relocation_case_name')}`;
      clearRelocationDirty();
      setCaseStatus('已同步雲端');
      showRelocationSaveFeedback('saved');
      window.flash?.('遷葬案件已儲存並同步到雲端。');
      renderRelocationList();
    } catch (error) {
      setCaseStatus('同步失敗');
      showRelocationSaveFeedback('error');
      window.alert(`遷葬案件未儲存：${error?.message || '雲端連線失敗'}`);
    } finally {
      if (relocationSaveButton) relocationSaveButton.disabled = false;
    }
  });

  window.addEventListener('relocation:cloud-synced', () => {
    readRelocationRecords();
    renderRelocationList();
  });

  renderRelocationList();

  nav.addEventListener('click', event => {
    const navigationTarget = event.target.closest('button, .case-archive-month-summary');
    if (navigationTarget && !relocation.group.contains(navigationTarget)) hideRelocationViews();
  }, true);
})();
