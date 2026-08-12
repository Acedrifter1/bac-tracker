(() => {
  'use strict';

  // ---------- Constants ----------
  const ETHANOL_DENSITY_G_PER_ML = 0.789;
  const OZ_TO_ML = 29.5735;
  const ELIMINATION_RATE_PER_HOUR = 0.015; // average %/hr metabolized
  const WIDMARK_R = { male: 0.68, female: 0.55, other: 0.615 };
  const LEGAL_LIMIT = 0.08;

  const DEFAULT_ABV = { beer: 5, wine: 12, shot: 40 };
  const DEFAULT_SIZE = { beer: 12, wine: 5, shot: 1.5 };
  const TYPE_LABEL = { beer: 'Beer', wine: 'Wine', shot: 'Shot / Liquor', custom: 'Custom' };

  const LS_PW_HASH = 'bac_pw_hash';
  const LS_PERSONAL = 'bac_personal';
  const LS_DRINKS = 'bac_drinks';
  const SS_AUTHED = 'bac_authed';

  // ---------- Utilities ----------
  // Plain-JS string hash (not crypto.subtle): the app is served over a LAN IP
  // on plain HTTP for phone testing, which browsers treat as an insecure
  // context where the Web Crypto API is unavailable. Good enough for a
  // shared-password gate on a personal tool, and works everywhere.
  function simpleHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function formatClockTime(date) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function formatDuration(hours) {
    if (hours <= 0) return 'now';
    const totalMinutes = Math.round(hours * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h <= 0) return `${m} min`;
    return `${h}h ${m}m`;
  }

  // ---------- BAC math ----------
  function gramsOfAlcohol(sizeOz, abvPercent) {
    const ml = sizeOz * OZ_TO_ML;
    return ml * (abvPercent / 100) * ETHANOL_DENSITY_G_PER_ML;
  }

  function weightGrams(weightLbs) {
    return weightLbs * 453.592;
  }

  // Peak BAC if all consumed grams hit the bloodstream instantly.
  function rawBAC(totalGrams, weightLbs, rFactor) {
    return (totalGrams / (weightGrams(weightLbs) * rFactor)) * 100;
  }

  function currentBAC(totalGrams, weightLbs, rFactor, elapsedHours) {
    const raw = rawBAC(totalGrams, weightLbs, rFactor);
    return Math.max(0, raw - ELIMINATION_RATE_PER_HOUR * elapsedHours);
  }

  function hoursUntilZero(bac) {
    if (bac <= 0) return 0;
    return bac / ELIMINATION_RATE_PER_HOUR;
  }

  // ---------- State ----------
  let personal = null; // {name, heightFt, heightIn, weight, age, gender}
  let drinks = [];      // [{id, type, sizeOz, abv, ts, feelOk}]
  let liveTimer = null;

  // ---------- Password gate ----------
  const gateEl = document.getElementById('gate');
  const gateForm = document.getElementById('gateForm');
  const gatePassword = document.getElementById('gatePassword');
  const gatePasswordConfirm = document.getElementById('gatePasswordConfirm');
  const gateSubtitle = document.getElementById('gateSubtitle');
  const gateSubmit = document.getElementById('gateSubmit');
  const gateError = document.getElementById('gateError');
  const appEl = document.getElementById('app');

  const isFirstRun = !localStorage.getItem(LS_PW_HASH);
  if (isFirstRun) {
    gateSubtitle.textContent = 'First time here — set a shared password for this device.';
    gatePasswordConfirm.style.display = '';
    gateSubmit.textContent = 'Set password & unlock';
  }

  gateForm.addEventListener('submit', (e) => {
    e.preventDefault();
    gateError.hidden = true;
    const pw = gatePassword.value;
    if (!pw) return;

    try {
      if (isFirstRun) {
        const confirmPw = gatePasswordConfirm.value;
        if (pw !== confirmPw) {
          gateError.textContent = "Passwords don't match.";
          gateError.hidden = false;
          return;
        }
        localStorage.setItem(LS_PW_HASH, simpleHash(pw));
        sessionStorage.setItem(SS_AUTHED, '1');
        unlockApp();
      } else {
        const storedHash = localStorage.getItem(LS_PW_HASH);
        if (simpleHash(pw) === storedHash) {
          sessionStorage.setItem(SS_AUTHED, '1');
          unlockApp();
        } else {
          gateError.textContent = 'Wrong password.';
          gateError.hidden = false;
          gatePassword.value = '';
          gatePassword.focus();
        }
      }
    } catch (err) {
      gateError.textContent = 'Something went wrong unlocking the app. Try reloading the page.';
      gateError.hidden = false;
    }
  });

  function unlockApp() {
    gateEl.hidden = true;
    appEl.hidden = false;
    initApp();
  }

  // ---------- App init ----------
  function initApp() {
    personal = readJSON(LS_PERSONAL, null);
    drinks = readJSON(LS_DRINKS, []);

    if (personal) {
      fillPersonalForm(personal);
      showPersonalSummary();
    } else {
      showPersonalForm();
    }

    renderLog();
    renderResults();
    startLiveTimer();
  }

  function startLiveTimer() {
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = setInterval(renderResults, 30000);
  }

  // ---------- Personal info ----------
  const personalForm = document.getElementById('personalForm');
  const personalSummary = document.getElementById('personalSummary');
  const personalSummaryText = document.getElementById('personalSummaryText');
  const drinkSection = document.getElementById('drinkSection');

  const pName = document.getElementById('pName');
  const pHeightFt = document.getElementById('pHeightFt');
  const pHeightIn = document.getElementById('pHeightIn');
  const pWeight = document.getElementById('pWeight');
  const pAge = document.getElementById('pAge');
  const pGender = document.getElementById('pGender');

  document.getElementById('savePersonalBtn').addEventListener('click', () => {
    const name = pName.value.trim();
    const weight = parseFloat(pWeight.value);
    const gender = pGender.value;

    if (!name || !weight || !gender) {
      alert('Please fill in at least name, weight, and gender.');
      return;
    }

    personal = {
      name,
      heightFt: pHeightFt.value ? parseFloat(pHeightFt.value) : null,
      heightIn: pHeightIn.value ? parseFloat(pHeightIn.value) : null,
      weight,
      age: pAge.value ? parseFloat(pAge.value) : null,
      gender,
    };
    writeJSON(LS_PERSONAL, personal);
    showPersonalSummary();
    renderResults();
  });

  document.getElementById('editPersonalBtn').addEventListener('click', () => {
    showPersonalForm();
  });

  function fillPersonalForm(p) {
    pName.value = p.name || '';
    pHeightFt.value = p.heightFt ?? '';
    pHeightIn.value = p.heightIn ?? '';
    pWeight.value = p.weight ?? '';
    pAge.value = p.age ?? '';
    pGender.value = p.gender || '';
  }

  function showPersonalForm() {
    personalForm.hidden = false;
    personalSummary.hidden = true;
    drinkSection.hidden = true;
  }

  function showPersonalSummary() {
    personalForm.hidden = true;
    personalSummary.hidden = false;
    let heightStr = '';
    if (personal.heightFt || personal.heightIn) {
      heightStr = `, ${personal.heightFt || 0}'${personal.heightIn || 0}"`;
    }
    let ageStr = personal.age ? `, ${personal.age}y` : '';
    personalSummaryText.textContent =
      `${personal.name} — ${personal.weight} lbs${heightStr}${ageStr}, ${personal.gender}`;
    drinkSection.hidden = false;
  }

  // ---------- Drink entry ----------
  const typeGrid = document.getElementById('typeGrid');
  const feelOkToggle = document.getElementById('feelOkToggle');
  const dSize = document.getElementById('dSize');
  const dAbv = document.getElementById('dAbv');
  const drinkForm = document.getElementById('drinkForm');
  const drinkError = document.getElementById('drinkError');

  let selectedType = null;
  let selectedFeelOk = null;

  typeGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    selectedType = btn.dataset.type;
    [...typeGrid.children].forEach(b => b.classList.toggle('active', b === btn));

    if (DEFAULT_SIZE[selectedType] && !dSize.value) {
      dSize.value = DEFAULT_SIZE[selectedType];
    }
    if (selectedType === 'custom') {
      dAbv.placeholder = 'required';
    } else {
      dAbv.placeholder = `auto (${DEFAULT_ABV[selectedType]}%)`;
    }
  });

  feelOkToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('.toggle-btn');
    if (!btn) return;
    selectedFeelOk = btn.dataset.val;
    [...feelOkToggle.children].forEach(b => b.classList.toggle('active', b === btn));
  });

  drinkForm.addEventListener('submit', (e) => {
    e.preventDefault();
    drinkError.hidden = true;

    if (!selectedType) {
      drinkError.textContent = 'Pick a drink type.';
      drinkError.hidden = false;
      return;
    }
    const sizeOz = parseFloat(dSize.value);
    if (!sizeOz || sizeOz <= 0) {
      drinkError.textContent = 'Enter a valid size.';
      drinkError.hidden = false;
      return;
    }
    let abv = dAbv.value ? parseFloat(dAbv.value) : null;
    if (abv === null) {
      if (selectedType === 'custom') {
        drinkError.textContent = 'Enter an ABV% for custom drinks.';
        drinkError.hidden = false;
        return;
      }
      abv = DEFAULT_ABV[selectedType];
    }
    if (!selectedFeelOk) {
      drinkError.textContent = 'Tap Yes or No for the driving gut-check.';
      drinkError.hidden = false;
      return;
    }

    const entry = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      type: selectedType,
      sizeOz,
      abv,
      ts: Date.now(),
      feelOk: selectedFeelOk === 'yes',
    };
    drinks.push(entry);
    writeJSON(LS_DRINKS, drinks);

    // reset drink-entry fields only
    selectedType = null;
    selectedFeelOk = null;
    [...typeGrid.children].forEach(b => b.classList.remove('active'));
    [...feelOkToggle.children].forEach(b => b.classList.remove('active'));
    dSize.value = '';
    dAbv.value = '';
    dAbv.placeholder = 'auto';

    renderLog();
    renderResults();
  });

  // ---------- Results ----------
  const resultsSection = document.getElementById('resultsSection');
  const thresholdBadge = document.getElementById('thresholdBadge');
  const thresholdText = document.getElementById('thresholdText');
  const bacValue = document.getElementById('bacValue');
  const timeToZero = document.getElementById('timeToZero');

  function renderResults() {
    if (!personal || drinks.length === 0) {
      resultsSection.hidden = true;
      return;
    }
    resultsSection.hidden = false;

    const rFactor = WIDMARK_R[personal.gender] ?? WIDMARK_R.other;
    const totalGrams = drinks.reduce((sum, d) => sum + gramsOfAlcohol(d.sizeOz, d.abv), 0);
    const firstTs = Math.min(...drinks.map(d => d.ts));
    const now = Date.now();
    const elapsedHours = (now - firstTs) / 3600000;

    const bac = currentBAC(totalGrams, personal.weight, rFactor, elapsedHours);
    const hrsToZero = hoursUntilZero(bac);

    bacValue.textContent = bac.toFixed(3);

    if (bac === 0) {
      timeToZero.textContent = 'Already at 0.00';
    } else {
      const zeroClock = new Date(now + hrsToZero * 3600000);
      timeToZero.textContent = `${formatDuration(hrsToZero)} (~${formatClockTime(zeroClock)})`;
    }

    const isUnder = bac < LEGAL_LIMIT;
    thresholdText.textContent = isUnder ? `Under ${LEGAL_LIMIT.toFixed(2)}` : `Over ${LEGAL_LIMIT.toFixed(2)}`;
    thresholdBadge.classList.toggle('under', isUnder);
    thresholdBadge.classList.toggle('over', !isUnder);
  }

  // ---------- Session log ----------
  const logSection = document.getElementById('logSection');
  const logList = document.getElementById('logList');

  function bacAtDrink(index) {
    const rFactor = WIDMARK_R[personal.gender] ?? WIDMARK_R.other;
    const upTo = drinks.slice(0, index + 1);
    const totalGrams = upTo.reduce((sum, d) => sum + gramsOfAlcohol(d.sizeOz, d.abv), 0);
    const firstTs = upTo[0].ts;
    const elapsedHours = (drinks[index].ts - firstTs) / 3600000;
    return currentBAC(totalGrams, personal.weight, rFactor, elapsedHours);
  }

  function renderLog() {
    if (drinks.length === 0) {
      logSection.hidden = true;
      return;
    }
    logSection.hidden = false;
    logList.innerHTML = '';

    const sorted = drinks.map((d, i) => ({ d, i })).sort((a, b) => b.d.ts - a.d.ts);

    for (const { d, i } of sorted) {
      const row = document.createElement('div');
      row.className = 'log-entry';

      const main = document.createElement('div');
      main.className = 'log-entry-main';
      const title = document.createElement('span');
      title.className = 'log-entry-title';
      title.textContent = `${TYPE_LABEL[d.type]} — ${d.sizeOz}oz @ ${d.abv}%`;
      const sub = document.createElement('span');
      sub.className = 'log-entry-sub';
      sub.textContent = formatClockTime(new Date(d.ts));
      main.appendChild(title);
      main.appendChild(sub);

      const right = document.createElement('div');
      right.className = 'log-entry-right';
      const bacSpan = document.createElement('span');
      bacSpan.className = 'log-entry-bac';
      bacSpan.textContent = bacAtDrink(i).toFixed(3);
      const gut = document.createElement('span');
      gut.className = 'log-entry-gut ' + (d.feelOk ? 'yes' : 'no');
      gut.textContent = d.feelOk ? 'Felt OK' : 'Felt not OK';
      right.appendChild(bacSpan);
      right.appendChild(gut);

      row.appendChild(main);
      row.appendChild(right);
      logList.appendChild(row);
    }
  }

  // ---------- Clear session ----------
  document.getElementById('clearSessionBtn').addEventListener('click', () => {
    const ok = confirm('Clear all personal info and drink log for this session? This cannot be undone.');
    if (!ok) return;
    localStorage.removeItem(LS_PERSONAL);
    localStorage.removeItem(LS_DRINKS);
    personal = null;
    drinks = [];
    pName.value = '';
    pHeightFt.value = '';
    pHeightIn.value = '';
    pWeight.value = '';
    pAge.value = '';
    pGender.value = '';
    showPersonalForm();
    renderLog();
    renderResults();
  });

  // ---------- Service worker (offline support) ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  // ---------- Resume an already-unlocked session ----------
  // Must run after all consts/functions above are declared (unlockApp -> initApp
  // touches DOM refs defined throughout this file).
  if (!isFirstRun && sessionStorage.getItem(SS_AUTHED) === '1') {
    unlockApp();
  }
})();
