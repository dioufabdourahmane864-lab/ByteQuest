/* =====================================================================
   ByteQuest — logique de l'application
     1. Utilitaires        2. Internationalisation   3. Préférences
     4. Comptes            5. Navigation             6. Tableau de bord
     7. Quiz               8. Conversion & calcul    9. Flashcards
     10. Mes cours         11. Statistiques          12. Chrono de concentration
     13. Examen            14. Défi & notifications  15. Réglages
     16. Sauvegarde        17. Démarrage
   ===================================================================== */
(() => {
  'use strict';

  const DATA = window.BQ_DATA || { quiz: [], flashcards: [] };
  const I18N = window.BYTEQUEST_I18N || {};
  const quizQuestions = DATA.quiz || [];
  const flashcardsData = DATA.flashcards || [];

  /* ---------------------------------------------------------------
     1. Utilitaires
     --------------------------------------------------------------- */
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const byId = (id) => document.getElementById(id);

  const KEYS = {
    participants: 'bytequestParticipants',
    session: 'bytequestParticipantSession',
    history: 'bytequestQuizHistory',
    notes: 'bytequestNotes',
    filiere: 'bytequestFiliere',
    niveau: 'bytequestNiveau',
    statut: 'bytequestStatut',
    onboarded: 'bytequestOnboarded',
    adminKey: 'bytequestAdminKey',
    admins: 'bytequestAdmins',
    adminSession: 'bytequestAdminSession',
    hiddenQuestions: 'bytequestHiddenQuestions',
    cards: 'bytequestCards',
    timer: 'bytequestTimerSessions',
    timerLive: 'bytequestTimerLive',
    lang: 'bytequestLang',
    prefs: 'bytequestPrefs',
    exam: 'bytequestExamDate',
    notif: 'bytequestNotifRead',
    activePdf: 'bytequestActivePdf',
    flags: 'bytequestFlags',
    activity: 'bytequestActivityLog',
    srs: 'bytequestSrs',
    questionStats: 'bytequestQuestionStats',
    authLock: 'bytequestAuthLock',
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const value = JSON.parse(raw);
      return value === null || value === undefined ? fallback : value;
    } catch (error) {
      console.warn('Lecture impossible :', key, error);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn('Écriture impossible :', key, error);
      return false;
    }
  }

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[character]));

  const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const pad2 = (value) => String(value).padStart(2, '0');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const todayKey = (date = new Date()) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

  function startOfDay(date = new Date()) {
    const copy = new Date(date);
    copy.setHours(0, 0, 0, 0);
    return copy;
  }

  function encodePassword(password) {
    try {
      return btoa(encodeURIComponent(password).replace(/%([0-9A-F]{2})/g,
        (match, hex) => String.fromCharCode(parseInt(hex, 16))));
    } catch (error) {
      return password;
    }
  }

  /** 00:00 → 01:00 → 30:00 → 01:00:00 : temps réellement écoulé. */
  function formatClock(milliseconds) {
    const total = Math.floor(Math.max(0, milliseconds) / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours > 0
      ? `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
      : `${pad2(minutes)}:${pad2(seconds)}`;
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
    const units = ['o', 'Ko', 'Mo'];
    const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Math.round(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hours > 0) return `${hours} h ${pad2(minutes)}`;
    if (minutes > 0) return `${minutes} min ${pad2(secs)}`;
    return `${secs} s`;
  }

  function localeTag() {
    return {
      fr: 'fr-FR', en: 'en-GB', es: 'es-ES', pt: 'pt-PT',
      de: 'de-DE', wo: 'fr-SN', zh: 'zh-CN', ar: 'ar-MA',
    }[currentLang] || 'fr-FR';
  }

  function formatDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(localeTag(), { day: '2-digit', month: 'short' });
  }

  function toast(message, tone = 'info') {
    const stack = byId('toast-stack');
    if (!stack) return;
    const node = document.createElement('div');
    node.className = `toast${tone === 'success' ? ' is-success' : tone === 'error' ? ' is-error' : ''}`;
    node.textContent = message;
    stack.appendChild(node);
    setTimeout(() => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 220);
    }, 3200);
  }

  /** Journal d'audit global, conservé dans le navigateur (200 dernières entrées). */
  function logActivity(action, detail = '') {
    const user = currentUser();
    const actor = user ? user.name : (adminActive ? 'Administrateur' : 'Invité');
    const logs = readJSON(KEYS.activity, []);
    const next = Array.isArray(logs) ? logs : [];
    next.push({
      id: uid('log'),
      at: new Date().toISOString(),
      action: String(action || '').slice(0, 80),
      detail: String(detail || '').slice(0, 180),
      user: actor,
      userId: user ? user.id : '',
    });
    writeJSON(KEYS.activity, next.slice(-200));
  }

  /* ---------------------------------------------------------------
     2. Internationalisation
     --------------------------------------------------------------- */
  const LANGUAGES = {
    fr: { dir: 'ltr' }, en: { dir: 'ltr' }, wo: { dir: 'ltr' }, zh: { dir: 'ltr' },
    ar: { dir: 'rtl' }, es: { dir: 'ltr' }, pt: { dir: 'ltr' }, de: { dir: 'ltr' },
  };

  let currentLang = 'fr';
  const frenchSnapshot = new Map();

  function captureFrench() {
    $$('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (!frenchSnapshot.has(key)) frenchSnapshot.set(key, el.textContent);
    });
    $$('[data-i18n-placeholder]').forEach((el) => {
      const key = `@${el.dataset.i18nPlaceholder}`;
      if (!frenchSnapshot.has(key)) frenchSnapshot.set(key, el.placeholder);
    });
    $$('[aria-label]').forEach((el) => {
      if (el.dataset.ariaFr != null) return;
      const label = el.getAttribute('aria-label') || '';
      el.dataset.ariaFr = label;
      if (!frenchSnapshot.has(label) && label) frenchSnapshot.set(label, label);
    });
  }

  function t(key, vars) {
    const text = (I18N[currentLang] || {})[key]
      ?? (I18N.fr || {})[key]
      ?? frenchSnapshot.get(key)
      ?? key;
    if (!vars) return text;
    return Object.keys(vars).reduce(
      (result, name) => result.split(`{${name}}`).join(vars[name]),
      text,
    );
  }

  function applyLanguage(lang) {
    currentLang = LANGUAGES[lang] ? lang : 'fr';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = LANGUAGES[currentLang].dir;

    $$('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      let value = currentLang === 'fr' ? frenchSnapshot.get(key) : (I18N[currentLang] || {})[key];
      if (value == null) value = frenchSnapshot.get(key);
      if (value != null) el.textContent = value;
    });

    $$('[data-i18n-placeholder]').forEach((el) => {
      const key = el.dataset.i18nPlaceholder;
      let value = currentLang === 'fr' ? frenchSnapshot.get(`@${key}`) : (I18N[currentLang] || {})[key];
      if (value == null) value = frenchSnapshot.get(`@${key}`);
      if (value != null) el.placeholder = value;
    });

    $$('[aria-label]').forEach((el) => {
      /* Le bouton de menu porte un libellé dynamique : on ne l'écrase pas. */
      if (el.id === 'menu-toggle') return;
      const dict = I18N[currentLang] || {};
      const key = el.dataset.i18nAria;
      if (key) {
        const value = currentLang === 'fr' ? null : dict[key];
        if (value) { el.setAttribute('aria-label', value); return; }
      }
      const original = el.dataset.ariaFr;
      if (!original) return;
      const translated = currentLang === 'fr' ? original : (dict[original] ?? original);
      el.setAttribute('aria-label', translated);
    });

    try { localStorage.setItem(KEYS.lang, currentLang); } catch (error) { /* stockage plein */ }

    ['lang-select', 'gate-lang-select'].forEach((id) => {
      const select = byId(id);
      if (select) select.value = currentLang;
    });

    renderOnboardOptions();
    renderProfileChip();
    renderFiliereSuggestions();
    renderAll();
    renderGateSession();
    if (refreshTeacherGate) refreshTeacherGate();
  }

  /* ---------------------------------------------------------------
     3. Préférences
     --------------------------------------------------------------- */
  const DEFAULT_PREFS = { contrast: false, serif: false, timeout: 10, theme: 'light' };

  const getPrefs = () => Object.assign({}, DEFAULT_PREFS, readJSON(KEYS.prefs, {}));

  function savePrefs(patch) {
    const next = Object.assign(getPrefs(), patch);
    writeJSON(KEYS.prefs, next);
    applyPrefs(next);
    return next;
  }

  /** Thème clair / sombre, appliqué sur <html> et persisté dans les préférences. */
  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    document.documentElement.style.colorScheme = value;
    byId('theme-color')?.setAttribute('content', value === 'dark' ? '#0B101A' : '#F4F6FC');
    $$('#theme-group button').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.theme === value);
    });
  }

  function applyPrefs(prefs = getPrefs()) {
    applyTheme(prefs.theme);
    document.body.classList.toggle('is-contrast', Boolean(prefs.contrast));
    document.body.classList.toggle('is-serif', Boolean(prefs.serif));
    const contrast = byId('contrast-toggle');
    if (contrast) contrast.checked = Boolean(prefs.contrast);
    const serif = byId('serif-toggle');
    if (serif) serif.checked = Boolean(prefs.serif);
    const timeout = byId('admin-timeout');
    if (timeout) timeout.value = String(prefs.timeout);
  }

  /* ---------------------------------------------------------------
     4. Comptes
     --------------------------------------------------------------- */
  let sessionUserId = '';
  /* L'écran d'entrée affiche l'inscription par défaut ; la connexion reste à un clic. */
  let gateAuthMode = 'signup';
  /* Libellés dynamiques du formulaire admin d'accueil, rafraîchis au changement de langue. */
  let refreshTeacherGate = null;

  /** Verrou persistant : une déconnexion doit survivre à un rechargement. */
  function isAuthLocked() {
    try { return localStorage.getItem(KEYS.authLock) === '1'; } catch (error) { return false; }
  }

  function setAuthLocked(locked) {
    try {
      if (locked) localStorage.setItem(KEYS.authLock, '1');
      else localStorage.removeItem(KEYS.authLock);
    } catch (error) { /* stockage indisponible */ }
    if (locked) {
      adminActive = false;
      if (adminIdleTimer) clearTimeout(adminIdleTimer);
      adminIdleTimer = null;
      try { sessionStorage.removeItem(KEYS.adminSession); } catch (error) { /* ignore */ }
      ['user-chip-name', 'sidebar-name'].forEach((id) => { const node = byId(id); if (node) node.textContent = ''; });
      ['user-chip-avatar', 'sidebar-avatar'].forEach((id) => { const node = byId(id); if (node) { node.textContent = 'B'; node.style.backgroundImage = ''; node.classList.remove('has-photo'); } });
    }
    document.body.classList.toggle('is-locked', Boolean(locked));
    const panel = byId('gate-session');
    if (panel) panel.hidden = !locked;
    const actions = $('.gate-actions');
    if (actions) actions.hidden = Boolean(locked);
    const utilities = $('.gate-utilities');
    if (utilities) utilities.hidden = Boolean(locked);
    if (locked) renderGateSession();
  }

  /**
   * Rend la vue d'entrée (#welcome-screen.gate.is-auth) :
   * - mode « signup » (défaut) : formulaire d'inscription complet ;
   * - mode « login » : e-mail + mot de passe dans la même mise en page deux colonnes.
   */
  function renderGateSession() {
    const signup = gateAuthMode === 'signup';
    const locked = isAuthLocked();
    const gate = byId('welcome-screen');
    if (gate) {
      gate.classList.add('is-auth');
      gate.classList.toggle('is-signup', signup);
      gate.classList.toggle('is-login', !signup);
    }
    /* La vue d'inscription/connexion est le contenu principal de l'écran d'entrée. */
    const panel = byId('gate-session');
    if (panel) panel.hidden = false;
    const headTitle = byId('gate-signup-title');
    const headSub = byId('gate-signup-sub');
    const headNote = byId('gate-signup-note');
    if (headTitle) headTitle.textContent = signup ? t('gate.signup.title') : t(locked ? 'auth.lock.title' : 'gate.login.title');
    if (headSub) headSub.textContent = signup ? t('gate.signup.sub') : t(locked ? 'auth.lock.lead' : 'gate.login.sub');
    if (headNote) headNote.textContent = signup ? t('gate.signup.note') : t('gate.login.note');
    const submit = byId('gate-session-submit');
    if (submit) submit.textContent = signup ? t('gate.signup.btn') : t('quiz.login');
    const toggle = byId('gate-session-toggle');
    if (toggle) toggle.textContent = signup ? t('quiz.switch') : t('quiz.createAccount');
    const password = byId('gate-session-password');
    if (password) password.autocomplete = signup ? 'new-password' : 'current-password';
    const message = byId('gate-session-message');
    if (message) { message.textContent = ''; message.className = 'form-message'; }
    /* L'accès admin reste replié sur l'écran d'entrée pour garder le formulaire compact. */
    const teacherForm = byId('gate-teacher-form');
    const teacherToggle = byId('gate-teacher-toggle');
    if (teacherForm && teacherToggle) {
      if (signup || locked) {
        teacherForm.hidden = true;
        teacherToggle.setAttribute('aria-expanded', 'false');
      } else if (getAdmins().length === 0) {
        teacherForm.hidden = false;
        teacherToggle.setAttribute('aria-expanded', 'true');
      }
    }
    resetGatePasswordToggles();
    syncGateSignupFields();
    syncSignupVideo();
  }

  /** Inscription : identité, téléphone et profil sont propres au mode inscription. */
  function syncGateSignupFields() {
    const signup = gateAuthMode === 'signup';
    ['gate-name-field', 'gate-phone-field', 'gate-filiere-field', 'gate-password-hint'].forEach((id) => {
      const field = byId(id);
      if (field) field.hidden = !signup;
    });
    ['gate-session-name', 'gate-session-filiere'].forEach((id) => {
      const field = byId(id);
      if (field) field.required = signup;
    });
    const filiere = byId('gate-session-filiere');
    const autre = Boolean(filiere && filiere.value === 'autre');
    const autreField = byId('gate-filiere-autre-field');
    if (autreField) autreField.hidden = !(signup && autre);
    const autreInput = byId('gate-session-filiere-autre');
    if (autreInput) autreInput.required = Boolean(signup && autre);
    const phone = byId('gate-session-phone');
    if (phone) phone.required = false;
  }

  /** Remet les champs mot de passe masqués (changement de mode ou de langue). */
  function resetGatePasswordToggles() {
    $$('.password-toggle').forEach((button) => {
      const input = byId(button.dataset.target);
      if (input) input.type = 'password';
      button.setAttribute('aria-pressed', 'false');
      button.classList.remove('is-active');
      button.setAttribute('aria-label', t('gate.password.show'));
    });
  }

  /** Lecture seule, autoplay coupé : la vidéo d'inscription laisse l'image de repli. */
  function signupMediaFallback() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(connection && connection.saveData);
    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    return saveData || reduced;
  }

  /** Lance la vidéo seulement sur l'écran d'inscription ; sinon le poster reste visible. */
  function syncSignupVideo() {
    const video = byId('gate-signup-video');
    const wrap = video?.closest('.gate-signup-media');
    if (!video || !wrap) return;
    const gate = byId('welcome-screen');
    const active = Boolean(gate && gate.classList.contains('is-auth') && document.body.classList.contains('is-gate'));
    if (!active || wrap.classList.contains('is-video-failed') || wrap.classList.contains('is-video-off')) {
      video.pause();
      return;
    }
    wrap.classList.toggle('is-video-ready', video.readyState >= 2);
    const attempt = video.play();
    if (attempt && typeof attempt.catch === 'function') {
      /* Si le navigateur bloque le premier lancement, on retente une fois le rendu prêt. */
      attempt.catch(() => {
        setTimeout(() => {
          if (wrap.classList.contains('is-video-failed')) return;
          const gateNow = byId('welcome-screen');
          if (!gateNow || !gateNow.classList.contains('is-auth')) return;
          const retry = video.play();
          if (retry && typeof retry.catch === 'function') retry.catch(() => { /* repli image */ });
        }, 250);
      });
    }
  }

  /** Fiche d'un nouvel élève, numérotée à la suite des participants existants. */
  function makeParticipant({ name, email, firstName = '', lastName = '', phone = '', filiere = '', statut = '', niveau = '', password }, participants) {
    const number = participants.reduce((highest, item) => Math.max(highest, Number(item.number) || 0), 0) + 1;
    return {
      id: uid('participant'),
      number,
      createdAt: new Date().toISOString(),
      name,
      email,
      firstName,
      lastName,
      phone,
      filiere,
      statut,
      niveau,
      role: 'student',
      password: encodePassword(password),
    };
  }

  function getParticipants() {
    const list = readJSON(KEYS.participants, []);
    if (!Array.isArray(list)) return [];
    let changed = false;
    list.forEach((participant, index) => {
      if (!Number.isInteger(participant.number)) {
        participant.number = index + 1;
        changed = true;
      }
      if (!participant.createdAt) {
        participant.createdAt = new Date(Date.now() + index).toISOString();
        changed = true;
      }
    });
    if (changed) writeJSON(KEYS.participants, list);
    return list.slice().sort((a, b) => a.number - b.number);
  }

  const currentUser = () => (sessionUserId
    ? getParticipants().find((participant) => participant.id === sessionUserId) || null
    : null);

  function restoreSession() {
    const session = readJSON(KEYS.session, null);
    sessionUserId = session && typeof session.id === 'string' ? session.id : '';
    if (sessionUserId && !currentUser()) sessionUserId = '';
  }

  function setSession(participant) {
    const previousId = sessionUserId;
    sessionUserId = participant ? participant.id : '';
    if (participant) {
      writeJSON(KEYS.session, { id: participant.id });
      setAuthLocked(false);
    } else {
      try { localStorage.removeItem(KEYS.session); } catch (error) { /* ignore */ }
    }
    const accountChanged = (participant ? participant.id : '') !== previousId;
    /* Ne jamais réutiliser les PDF indexés d'un autre compte. */
    if (accountChanged) { pdfCache = []; tdCache = []; }
    renderAll();
    if (accountChanged) {
      refreshPdfCache().then(syncContentViews);
      refreshTdCache().then(() => { renderTds(); renderCorrectionOptions(); });
    }
    restartIdleWatch();
  }

  function getHistory() {
    const history = readJSON(KEYS.history, []);
    return Array.isArray(history) ? history : [];
  }

  function myHistory() {
    const user = currentUser();
    if (!user) return [];
    return getHistory().filter((item) => item.participantId === user.id);
  }

  function getUnderstoodCards() {
    const all = readJSON(KEYS.cards, {});
    const scope = currentUser()?.id || 'guest';
    return new Set(Array.isArray(all[scope]) ? all[scope] : []);
  }

  function saveUnderstoodCards(set) {
    const all = readJSON(KEYS.cards, {});
    all[currentUser()?.id || 'guest'] = Array.from(set);
    writeJSON(KEYS.cards, all);
  }

  /* ---------------------------------------------------------------
     5. Navigation
     --------------------------------------------------------------- */
  const MODULE_ORDER = ['dashboard', 'quiz', 'flashcards', 'convert', 'notes', 'td', 'classes', 'stats', 'participants', 'admin'];
  const PRIVATE_MODULES = ['classes', 'stats', 'participants', 'admin'];

  let activeModule = 'dashboard';

  function closeMenu() {
    $('.sidebar')?.classList.remove('is-open');
    const toggle = byId('menu-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', t('a11y.menuOpen'));
    }
  }

  function showModule(name, options = {}) {
    if (isAuthLocked()) {
      lockToGate(true);
      return;
    }
    const target = MODULE_ORDER.includes(name) ? name : 'dashboard';

    /* Pas de tableau de bord sans compte connecté (l'admin garde son propre accès). */
    if (!currentUser() && !isAdmin() && target !== 'admin' && options.silent !== true) {
      document.body.classList.add('is-gate');
      return;
    }

    activeModule = target;
    $$('.module').forEach((module) => module.classList.toggle('active', module.id === target));
    $$('.nav-btn').forEach((button) => {
      const isActive = button.dataset.module === target;
      button.classList.toggle('active', isActive);
      button.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    /* Sections privées : on les affiche quand même, avec l'invitation à se connecter. */
    if (PRIVATE_MODULES.includes(target) && !currentUser() && !isAdmin() && target !== 'admin' && options.silent !== true) {
      toast(t('quiz.err.account'), 'info');
    }

    closeMenu();
    /* Changement de page instantané : la nouvelle page s'affiche à sa place,
       sans défilement animé ni glissement du contenu. */
    window.scrollTo(0, 0);

    /* Le menu latéral défile : l'entrée active doit rester visible, et
       « Tableau de bord » ne doit jamais être rognée en haut de la liste. */
    const nav = document.querySelector('.sidebar-nav');
    if (nav) {
      nav.querySelector('.nav-btn.active')?.scrollIntoView({ block: 'nearest' });
      if (target === 'dashboard') nav.scrollTop = 0;
    }

    if (target === 'quiz') syncExamView();
    if (target === 'stats') { renderStats(); renderLeaderboard(); renderParticipants(); }
    if (target === 'participants') renderParticipants();
    if (target === 'notes') { renderNotes(); renderFlags(); }
    if (target === 'td') { renderTds(); renderCorrectionOptions(); }
    if (target === 'classes') window.BQ_CLASSES?.render();
    if (target === 'convert') renderConvertTools();
    if (target === 'admin') renderAdmin();
  }

  function wireNavigation() {
    $$('.nav-btn').forEach((button) => {
      button.addEventListener('click', () => showModule(button.dataset.module));
    });

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-module]');
      if (!trigger || trigger.classList.contains('nav-btn')) return;
      event.preventDefault();
      showModule(trigger.dataset.module);
    });

    const toggle = byId('menu-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const sidebar = $('.sidebar');
        if (!sidebar) return;
        const open = sidebar.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? t('a11y.menuClose') : t('a11y.menuOpen'));
      });
    }

    document.addEventListener('click', (event) => {
      const sidebar = $('.sidebar');
      if (!sidebar || !sidebar.classList.contains('is-open')) return;
      if (sidebar.contains(event.target) || toggle?.contains(event.target)) return;
      closeMenu();
    });

    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      const topbar = byId('topbar');
      if (!topbar) return;
      topbar.classList.toggle('nav-hidden', window.scrollY > lastY && window.scrollY > 120);
      if (window.scrollY <= 20) topbar.classList.remove('nav-hidden');
      lastY = window.scrollY;
    }, { passive: true });
  }

  /* ---------------------------------------------------------------
     6. Tableau de bord
     --------------------------------------------------------------- */
  function greetingText() {
    const user = currentUser();
    if (!user) return t('dash.guest');
    return t('dash.hello', { name: user.name.split(' ')[0] });
  }

  /** Puce « statut · niveau · filière » sous le message d'accueil. */
  function renderProfileChip() {
    const label = byId('hero-profile-label');
    if (!label) return;
    const statut = statutLabel(getStatut());
    const niveau = niveauLabel(getNiveau());
    const filiere = getFiliere();
    const parts = [statut, niveau, filiere].filter(Boolean);
    const teacherLabel = Boolean(isAdmin()) || currentUser()?.statut === 'prof';
    label.textContent = parts.length ? parts.join(' · ') : (teacherLabel ? 'Espace professeur' : t('profile.empty'));
    byId('hero-profile')?.classList.toggle('is-empty', !parts.length);

    const user = currentUser();
    const teacherView = Boolean(isAdmin()) || user?.statut === 'prof';
    const fullName = user ? user.name.trim() : (isAdmin() ? adminName().trim() : '');
    const heroName = byId('hero-name');
    if (heroName) {
      heroName.textContent = teacherView && fullName
        ? fullName
        : (fullName ? fullName.split(/\s+/)[0] : 'Invité');
    }
    const railName = byId('rail-name');
    if (railName) railName.textContent = fullName || 'Invité';
    const railAvatar = byId('rail-avatar');
    paintAvatar(railAvatar, fullName || 'BQ', currentPhoto());
    const railRole = byId('rail-role');
    if (railRole) {
      railRole.textContent = teacherView
        ? 'Professeur principal'
        : (statutLabel(user?.statut) || t('user.role.student'));
      railRole.title = user?.email || '';
    }

    const rolePrefix = byId('hero-role-prefix');
    if (rolePrefix) {
      rolePrefix.textContent = teacherView && fullName && !fullName.toLowerCase().startsWith('prof') ? 'Prof. ' : '';
    }
    const roleChip = byId('dash-head-role');
    if (roleChip) roleChip.textContent = teacherView ? 'Professeur' : 'Étudiant';

    const summary = dashboardClassSummary();
    const profileFiliere = getFiliere() || summary?.classes?.[0]?.filiere || '';
    const classCount = summary?.classes?.length || 0;
    const filiereEl = byId('rail-filiere');
    if (filiereEl) filiereEl.textContent = profileFiliere || '—';
    const niveauEl = byId('rail-niveau');
    if (niveauEl) niveauEl.textContent = niveauLabel(getNiveau()) || '—';
    const classesEl = byId('rail-classes');
    if (classesEl) {
      classesEl.textContent = classCount
        ? `${classCount} classe${classCount > 1 ? 's' : ''} active${classCount > 1 ? 's' : ''}`
        : 'Aucune';
    }
    const mail = byId('rail-contact-mail');
    if (mail) {
      const email = user?.email || '';
      mail.href = email ? `mailto:${email}` : '#';
      mail.hidden = !email;
    }
  }

  /** Résumé fourni par teacher.js (classes, étudiants, copies). */
  function dashboardClassSummary() {
    try {
      return window.BQ_CLASSES?.dashboardSummary ? window.BQ_CLASSES.dashboardSummary() : null;
    } catch (error) {
      return null;
    }
  }

  function initialsOf(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2)
      .map((word) => word.charAt(0)).join('').toUpperCase() || '?';
  }

  /** Sous-titre de la bannière : cours du jour et travail en attente. */
  function renderHeroLead() {
    const lead = byId('dashboard-greeting');
    if (!lead) return;
    const summary = dashboardClassSummary();
    const teacherView = Boolean(isAdmin()) || currentUser()?.statut === 'prof';
    const courses = summary?.todayEvents?.length || 0;
    const pending = summary?.pendingCorrections || 0;
    const due = summary?.assignmentsDue || 0;
    const coursePart = courses
      ? `${courses} cours programmé${courses > 1 ? 's' : ''}`
      : 'aucun cours programmé';
    lead.textContent = teacherView
      ? `Aujourd'hui, ${coursePart} et ${pending} correction${pending > 1 ? 's' : ''} en attente.`
      : `Aujourd'hui, ${coursePart} et ${due} devoir${due > 1 ? 's' : ''} à rendre.`;
  }

  /** Tableau « Cours / Activités » : une ligne par classe visible. */
  function renderDashboardActivities() {
    const body = byId('dash-activity-body');
    if (!body) return;
    const summary = dashboardClassSummary();
    const classes = Array.isArray(summary?.classes) ? summary.classes : [];
    const participants = getParticipants();
    const teacherView = Boolean(isAdmin()) || currentUser()?.statut === 'prof';
    const me = currentUser()?.id || '';
    const accents = ['is-violet', 'is-blue', 'is-amber', 'is-mint'];

    const formatDate = (value) => {
      if (!value) return '—';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '—';
      return date.toLocaleDateString(localeTag(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    /** Prochaine échéance de la classe, sinon la plus récente. */
    const nextDate = (cls) => {
      const dates = (cls.schedule || []).map((item) => item.date).filter(Boolean).sort();
      if (!dates.length) return '';
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return dates.find((value) => new Date(value) >= today) || dates[dates.length - 1];
    };

    const avatarRow = (cls) => {
      const members = Array.isArray(cls.members) ? cls.members : [];
      const names = members.map((id) => participants.find((item) => item.id === id)).filter(Boolean);
      const shown = names.slice(0, 3)
        .map((student) => `<span class="mini-avatar">${escapeHtml(initialsOf(student.name))}</span>`)
        .join('');
      const rest = members.length - Math.min(names.length, 3);
      return `<span class="table-avatars">${shown}${rest > 0 ? `<span class="more">+${rest}</span>` : ''}</span>`;
    };

    const statusOf = (cls) => {
      if (teacherView) {
        const pending = (cls.assignments || [])
          .reduce((total, item) => total + (Array.isArray(item.submissions) ? item.submissions.length : 0), 0);
        return pending
          ? { tone: 'is-amber', label: `${pending} copie${pending > 1 ? 's' : ''} à corriger` }
          : { tone: 'is-mint', label: 'À jour' };
      }
      const due = (cls.assignments || []).filter((item) => !(Array.isArray(item.submissions) ? item.submissions : [])
        .some((entry) => entry.studentId === me)).length;
      return due
        ? { tone: 'is-amber', label: `${due} devoir${due > 1 ? 's' : ''} à rendre` }
        : { tone: 'is-mint', label: 'À jour' };
    };

    const row = (entry) => {
      const status = entry.status || { tone: 'is-mint', label: 'À jour' };
      return `
      <tr>
        <td>
          <span class="act-class">
            <span class="act-swatch ${entry.accent}" aria-hidden="true"></span>
            <strong>${escapeHtml(entry.name)}</strong>
          </span>
        </td>
        <td><span class="act-owner">${escapeHtml(entry.owner || '—')}</span></td>
        <td>${entry.avatars || '<span class="act-empty">—</span>'}</td>
        <td><span class="act-date">${escapeHtml(entry.date || '—')}</span></td>
        <td>
          ${entry.classId
            ? `<button type="button" class="act-link" data-class-open="${escapeHtml(entry.classId)}">Ouvrir</button>`
            : `<button type="button" class="act-link" data-module="${entry.module || 'classes'}">Ouvrir</button>`}
        </td>
        <td><span class="act-badge ${status.tone}"><i aria-hidden="true"></i>${escapeHtml(status.label)}</span></td>
      </tr>`;
    };

    let rows = classes.slice(0, 5).map((cls, index) => row({
      name: cls.name || 'Classe',
      owner: cls.ownerName || '',
      avatars: avatarRow(cls),
      date: formatDate(nextDate(cls)),
      classId: cls.id,
      accent: accents[index % accents.length],
      status: statusOf(cls),
    }));

    if (!rows.length) {
      const demo = [
        ['Informatique – UNIT III', 'Équipe ByteQuest', 4, '12.07.2026', 'is-violet', 'is-mint', 'À jour'],
        ['Informatique – UNIT II', 'Équipe ByteQuest', 3, '17.07.2026', 'is-blue', 'is-amber', 'Support à déposer'],
        ['UNIT I', 'Équipe ByteQuest', 2, '22.07.2026', 'is-amber', 'is-mint', 'À jour'],
      ];
      rows = demo.map((item) => row({
        name: item[0],
        owner: item[1],
        avatars: `<span class="table-avatars"><span class="mini-avatar">AM</span><span class="mini-avatar">SD</span><span class="more">+${item[2]}</span></span>`,
        date: item[3],
        accent: item[4],
        status: { tone: item[5], label: item[6] },
      }));
    }
    body.innerHTML = rows.join('');

    const note = byId('dash-activity-note');
    if (note) {
      note.hidden = Boolean(classes.length);
      note.textContent = note.hidden
        ? ''
        : 'Aperçu de démonstration : tes classes apparaîtront ici dès qu’une session sera ouverte.';
    }
  }

  /* ---- Onboarding : statut + niveau + filière ---- */
  let onboardSelection = '';

  function renderOnboardOptions() {
    const box = byId('onboard-options');
    if (!box) return;
    box.innerHTML = STATUTS.map((statut) => {
      const active = statut.id === onboardSelection;
      return `<button type="button" class="onboard-option${active ? ' is-active' : ''}" role="radio" aria-checked="${active}" data-statut="${statut.id}">${escapeHtml(statutLabel(statut.id))}</button>`;
    }).join('');
    const niveauField = byId('onboard-niveau-field');
    if (niveauField) niveauField.hidden = false;
    const filiereField = byId('onboard-filiere-field');
    if (filiereField) filiereField.hidden = false;
    const filiereEntry = byId('onboard-filiere');
    if (filiereEntry) filiereEntry.required = true;
    const niveau = byId('onboard-niveau');
    if (niveau && !niveau.value) niveau.value = getNiveau();
  }

  function openOnboarding() {
    onboardSelection = getStatut();
    renderOnboardOptions();
    const identity = currentUser()?.name || (adminActive ? adminName() : '');
    const nameField = byId('onboard-name-field');
    if (nameField) nameField.hidden = !identity;
    const nameInput = byId('onboard-name');
    if (nameInput) nameInput.value = identity;
    const save = byId('onboard-save');
    if (save) {
      save.dataset.i18n = identity ? 'filiere.save' : 'onboard.start';
      save.textContent = t(save.dataset.i18n);
    }
    const input = byId('onboard-filiere');
    if (input) input.value = getFiliere();
    const niveauSelect = byId('onboard-niveau');
    if (niveauSelect) niveauSelect.value = getNiveau();
    renderProfilePhoto();
    const modal = byId('onboarding-modal');
    if (modal) {
      modal.hidden = false;
      document.body.classList.add('modal-open');
      setTimeout(() => box_focus(), 60);
    }
    function box_focus() {
      const first = $('.onboard-option.is-active') || $('.onboard-option');
      first?.focus();
    }
  }

  function closeOnboarding() {
    const modal = byId('onboarding-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    try { localStorage.setItem(KEYS.onboarded, '1'); } catch (error) { /* ignore */ }
  }

  /** Première visite : propose le statut sans bloquer la navigation. */
  function maybeShowOnboarding() {
    if (getStatut() && getNiveau() && getFiliere()) return;
    let done = false;
    try { done = localStorage.getItem(KEYS.onboarded) === '1'; } catch (error) { done = false; }
    if (done) return;
    openOnboarding();
  }

  /** Photo du compte connecté (participant ou administrateur). */
  function currentPhoto() {
    const user = currentUser();
    if (user) return typeof user.photo === 'string' ? user.photo : '';
    const admin = currentAdmin();
    return admin && typeof admin.photo === 'string' ? admin.photo : '';
  }

  function profileAccountName() {
    const user = currentUser();
    if (user) return user.name;
    return adminActive ? adminName() : '';
  }

  /** Applique initiales ou photo à un avatar (sans casser son style). */
  function paintAvatar(element, name, photo) {
    if (!element) return;
    const label = String(name || '').trim();
    const initials = label
      ? label.split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase()
      : 'B';
    const hasPhoto = Boolean(photo);
    element.textContent = hasPhoto ? '' : initials;
    element.style.backgroundImage = hasPhoto ? `url("${photo}")` : '';
    element.classList.toggle('has-photo', hasPhoto);
  }

  /** Enregistre ou retire la photo du compte connecté. */
  function storeProfilePhoto(dataUrl) {
    const user = currentUser();
    if (user) {
      const participants = getParticipants();
      const record = participants.find((participant) => participant.id === user.id);
      if (!record) return false;
      record.photo = dataUrl;
      writeJSON(KEYS.participants, participants);
      return true;
    }
    const admin = currentAdmin();
    if (!admin) return false;
    const admins = getAdmins();
    const record = admins.find((entry) => entry.id === admin.id);
    if (!record) return false;
    record.photo = dataUrl;
    saveAdmins(admins);
    return true;
  }

  /** Réduit l'image en avatar carré de 320 px pour rester léger. */
  function readProfilePhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) return reject(new Error('format'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('size'));
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const size = 320;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext('2d');
          const scale = Math.max(size / image.width, size / image.height);
          const width = image.width * scale;
          const height = image.height * scale;
          context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        image.onerror = () => reject(new Error('decode'));
        image.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('read'));
      reader.readAsDataURL(file);
    });
  }

  /** Aperçu du profil et avatars de la page. */
  function renderProfilePhoto() {
    const photo = currentPhoto();
    const name = profileAccountName();
    const field = byId('onboard-photo-field');
    if (field) field.hidden = !name;
    paintAvatar(byId('onboard-photo-preview'), name || 'B', photo);
    const remove = byId('onboard-photo-remove');
    if (remove) remove.hidden = !photo;
    const pick = byId('onboard-photo-pick');
    if (pick) pick.textContent = photo ? 'Changer la photo' : 'Choisir une photo';
    paintAvatar(byId('rail-avatar'), name || 'B', photo);
    const railButton = byId('rail-photo-btn');
    if (railButton) {
      railButton.setAttribute('aria-label', photo ? 'Changer ma photo de profil' : 'Ajouter une photo de profil');
      railButton.title = photo ? 'Changer ma photo' : 'Ajouter une photo';
    }
  }

  /** Traite un fichier choisi (carte profil ou fenêtre profil). */
  async function applyProfilePhotoFile(file) {
    try {
      const dataUrl = await readProfilePhoto(file);
      if (!storeProfilePhoto(dataUrl)) {
        toast('Connecte-toi pour ajouter une photo de profil.', 'error');
        return;
      }
      renderAll();
      renderProfilePhoto();
      toast('Photo de profil mise à jour.', 'success');
    } catch (error) {
      toast(error.message === 'size'
        ? 'Photo trop lourde : choisis une image de moins de 8 Mo.'
        : 'Impossible de lire cette image. Essaie un JPG, un PNG ou un WebP.', 'error');
    }
  }

  function wireOnboarding() {
    const photoInput = byId('onboard-photo-input');
    const dashboardPhotoInput = byId('dashboard-photo-input');
    byId('onboard-photo-pick')?.addEventListener('click', () => photoInput?.click());
    byId('onboard-photo-preview')?.addEventListener('click', () => photoInput?.click());
    byId('rail-photo-btn')?.addEventListener('click', () => dashboardPhotoInput?.click());
    [photoInput, dashboardPhotoInput].forEach((input) => {
      input?.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        input.value = '';
        if (file) await applyProfilePhotoFile(file);
      });
    });
    byId('onboard-photo-remove')?.addEventListener('click', () => {
      if (!storeProfilePhoto('')) return;
      renderAll();
      renderProfilePhoto();
      toast('Photo de profil retirée.', 'success');
    });
    byId('hero-profile')?.addEventListener('click', openOnboarding);
    byId('rail-profile-btn')?.addEventListener('click', openOnboarding);
    byId('sidebar-help')?.addEventListener('click', () => byId('settings-btn')?.click());
    $$('#onboarding-modal [data-close-modal]').forEach((element) => {
      element.addEventListener('click', closeOnboarding);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !byId('onboarding-modal')?.hidden) closeOnboarding();
    });
    byId('onboard-options')?.addEventListener('click', (event) => {
      const option = event.target.closest('.onboard-option');
      if (!option) return;
      onboardSelection = option.dataset.statut;
      renderOnboardOptions();
      $('.onboard-option.is-active')?.focus();
    });
    byId('onboard-save')?.addEventListener('click', () => {
      const filiereValue = (byId('onboard-filiere')?.value || '').trim();
      const niveauValue = byId('onboard-niveau')?.value || '';
      const user = currentUser();
      const nameValue = (byId('onboard-name')?.value || '').trim();
      if (user && !/^(?=.*\p{L})[\p{L}][\p{L}\s'’-]*$/u.test(nameValue)) {
        toast(t('quiz.err.name'), 'error');
        byId('onboard-name')?.focus();
        return;
      }
      if (!onboardSelection) {
        toast(t('statut.required'), 'error');
        return;
      }
      if (!niveauIds().includes(niveauValue)) {
        toast(t('niveau.required'), 'error');
        byId('onboard-niveau')?.focus();
        return;
      }
      if (!filiereValue) {
        toast(t('filiere.required'), 'error');
        byId('onboard-filiere')?.focus();
        return;
      }
      setStatut(onboardSelection);
      setNiveau(niveauValue);
      setFiliere(filiereValue);
      if (user) {
        /* Une seule source d'identité : la fiche créée à l'inscription. */
        if (nameValue !== user.name) {
          const participants = getParticipants();
          const record = participants.find((participant) => participant.id === user.id);
          if (record) {
            record.name = nameValue;
            writeJSON(KEYS.participants, participants);
          }
        }
        logActivity('Profil mis à jour', `${nameValue} · ${onboardSelection} · ${niveauValue} · ${filiereValue}`);
        syncOwnedFileMetadata(filiereValue, niveauValue);
      }
      try { localStorage.setItem(KEYS.onboarded, '1'); } catch (error) { /* ignore */ }
      closeOnboarding();
      renderAll();
      const message = byId('pdf-message');
      if (message && activeModule === 'notes') message.textContent = '';
      toast(t('onboard.saved'), 'success');
    });
    byId('onboard-skip')?.addEventListener('click', closeOnboarding);
  }

  const roleText = (user) => (Boolean(isAdmin()) || user?.statut === 'prof'
    ? 'Professeur'
    : (statutLabel(user?.statut) || t('user.role.student')));

  function renderTopbar() {
    const user = currentUser();
    const photo = currentPhoto();

    const chip = byId('user-chip');
    if (chip) chip.hidden = !user;
    const logout = byId('logout-button');
    if (logout) logout.hidden = !user;
    const sideUser = byId('sidebar-user');
    if (sideUser) sideUser.hidden = !user;

    if (!user) return;
    const chipName = byId('user-chip-name');
    if (chipName) chipName.textContent = user.name;
    const chipAvatar = byId('user-chip-avatar');
    paintAvatar(chipAvatar, user.name, photo);
    const chipRole = byId('user-chip-role');
    if (chipRole) chipRole.textContent = roleText(user);
    const sideName = byId('sidebar-name');
    if (sideName) sideName.textContent = user.name;
    const sideRole = byId('sidebar-role');
    if (sideRole) sideRole.textContent = roleText(user);
    const sideAvatar = byId('sidebar-avatar');
    paintAvatar(sideAvatar, user.name, photo);
  }

  function renderClock() {
    const clock = byId('topbar-clock');
    if (!clock) return;
    const time = new Date().toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
    let zone = '';
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop().replace(/_/g, ' ');
    } catch (error) {
      zone = '';
    }
    clock.textContent = zone ? `${time} · ${zone}` : time;
  }

  let clockTimer = null;

  function startClock() {
    renderClock();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(renderClock, 30000);
  }

  function dashboardMetrics() {
    const history = myHistory();
    const user = currentUser();
    const best = history.length ? Math.max(...history.map((item) => item.percentage)) : 0;
    const average = history.length
      ? Math.round(history.reduce((sum, item) => sum + item.percentage, 0) / history.length)
      : 0;
    const cards = allCards();
    const understoodSet = getUnderstoodCards();
    const understood = user ? cards.filter((card) => understoodSet.has(String(cardKey(card)))).length : 0;
    const total = cards.length;
    const sessions = getTimerSessions().filter((session) => !user || !session.userId || session.userId === user.id);
    const focusMinutes = Math.round(sessions.reduce((sum, item) => sum + item.seconds, 0) / 60);
    const xp = history.reduce((sum, item) => sum + (item.correct || 0) * 10, 0)
      + focusMinutes * 2
      + understood * 5;

    const days = new Set();
    history.forEach((item) => days.add(todayKey(new Date(item.date))));
    sessions.forEach((session) => days.add(todayKey(new Date(session.endedAt || session.startedAt))));

    let streak = 0;
    const cursor = startOfDay();
    if (!days.has(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (days.has(todayKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const quizPart = history.length ? best / 100 : 0;
    const cardPart = total ? understood / total : 0;
    const progress = Math.round(((quizPart + cardPart) / 2) * 100);

    return { history, best, average, understood, total, xp, streak, progress, sessions, focusMinutes };
  }

  function renderDashboard() {
    const metrics = dashboardMetrics();
    const greeting = byId('dashboard-eyebrow');
    if (greeting) greeting.textContent = greetingText();
    renderProfileChip();
    renderHeroLead();

    const dateEl = byId('topbar-date');
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString(localeTag(), {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      });
    }

    const setText = (id, value) => {
      const el = byId(id);
      if (el) el.textContent = value;
    };

    setText('stat-best', metrics.history.length ? `${metrics.best} %` : '—');
    setText('stat-average', metrics.history.length ? `${metrics.average} %` : '—');
    setText('stat-cards', `${metrics.understood} / ${metrics.total}`);
    setText('stat-quizzes', String(metrics.history.length));
    setText('stat-streak', String(metrics.streak));
    setText('stat-xp', String(metrics.xp));
    setText('stat-participants', String(getParticipants().length));

    setText('legend-best', metrics.history.length ? `${metrics.best} %` : '—');
    setText('legend-average', metrics.history.length ? `${metrics.average} %` : '—');
    setText('legend-cards', `${metrics.understood} / ${metrics.total}`);
    setText('legend-quizzes', String(metrics.history.length));

    const donutValue = byId('donut-value');
    if (donutValue) donutValue.textContent = `${metrics.progress}%`;
    const ring = byId('donut-ring');
    if (ring) {
      const circumference = 339.292;
      ring.style.strokeDashoffset = String(circumference - (circumference * clamp(metrics.progress, 0, 100)) / 100);
    }

    const tip = byId('progress-tip');
    if (tip) tip.textContent = metrics.history.length ? t('stats.live') : t('progress.tip');
    renderDashboardActivities();
  }

  function renderAll() {
    renderTopbar();
    renderDashboard();
    renderTimer();
    renderExam();
    renderNotifications();
    renderAuthForm();
    renderAdmin();
    window.BQ_CLASSES?.renderDashboardClasses();
    renderSettingsDataControls();
    renderPdfContextBadges();
    renderQuizSources();
    renderFlashcardSubjects();
    renderSrsSummary();
    renderExamLauncher();
    if (activeModule === 'convert') renderConvertTools();

    if (activeModule === 'stats') { renderStats(); renderLeaderboard(); }
    if (activeModule === 'participants') renderParticipants();
    if (activeModule === 'notes') { renderNotes(); renderFlags(); }
    if (activeModule === 'td') { renderTds(); renderCorrectionOptions(); }
  }

  /* ---------------------------------------------------------------
     7. Quiz
     --------------------------------------------------------------- */
  const quizState = {
    index: 0, score: 0, startedAt: 0,
    answers: [], validated: [], started: false, finished: false,
    pool: quizQuestions, subject: 'all',
  };

  /** Alimente le sélecteur de matière et le bandeau « contenu adapté ». */
  function renderQuizSources() {
    const select = byId('quiz-subject');
    if (!select) return;
    const previous = select.value || 'all';
    const subjects = subjectOptions();
    const total = poolForSubject('all').length;
    select.innerHTML = `<option value="all">${escapeHtml(t('source.all'))} (${total})</option>`
      + subjects.map((subject) => `<option value="${escapeHtml(subject)}">${escapeHtml(subject)} (${poolForSubject(subject).length})</option>`).join('');
    select.value = previous === 'all' || subjects.includes(previous) ? previous : 'all';

    const pool = poolForSubject(select.value);
    const count = byId('quiz-count');
    if (count) count.textContent = String(pool.length);
    logPool('quiz', { matiere: select.value, cours: contentPdfs().length, questions: pool.length });

    const generated = generatedQuestions();
    const active = activePdf();
    const allMode = allPdfsSelected();
    const activeInPool = Boolean(active && pool.some((question) => question.pdfId === active.id));
    const title = byId('quiz-source-title');
    if (title) {
      title.textContent = pdfCentric()
        ? t('quiz.source.generated', { n: generated.length })
        : (generated.length ? t('quiz.source.generated', { n: generated.length }) : t('quiz.source.base'));
    }
    const note = byId('quiz-source-note');
    if (note) {
      note.textContent = allMode && pdfCentric()
        ? t('quiz.source.pdfAll', { n: pool.length, p: contentPdfs().length })
        : activeInPool
          ? t('quiz.source.pdfActive', { name: active.name, n: (active.notions || []).length })
          : (pdfCentric() ? t('quiz.source.pdfHint') : t('quiz.source.hint'));
    }
    if (note && hasFlags()) {
      note.textContent += ' · ' + flagCount() + ' partie(s) ciblée(s) par tes flags';
    }
    const heading = byId('quiz-title');
    if (heading) heading.textContent = pdfCentric() ? t('module.quiz.pdfTitle') : t('quiz.title');
    const metaLevel = byId('quiz-meta-level');
    if (metaLevel) metaLevel.textContent = pdfCentric() ? t('quiz.meta.pdfLevel') : t('quiz.level');
    const metaSubject = byId('quiz-meta-subject');
    if (metaSubject) metaSubject.textContent = pdfCentric()
      ? (allMode || !activeInPool ? t('quiz.source.pdfTag') : active.subject)
      : t('quiz.subject');
  }

  function wireQuizSources() {
    byId('quiz-subject')?.addEventListener('change', () => renderQuizSources());
    byId('start-exam')?.addEventListener('click', startMockExam);
  }

  function startQuiz() {
    if (!currentUser()) {
      const message = byId('participant-message');
      if (message) {
        message.className = 'form-message is-error';
        message.textContent = t('quiz.err.account');
      }
      byId('quiz-auth')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (examState.active) resetMockExam();
    byId('exam-run')?.classList.add('is-hidden');
    byId('exam-result')?.classList.add('is-hidden');
    quizState.index = 0;
    quizState.score = 0;
    quizState.startedAt = Date.now();
    const subject = byId('quiz-subject')?.value || 'all';
    const pool = poolForSubject(subject);
    if (!pool.length) {
      const empty = pdfCentric()
        ? contentPdfs().filter((record) => !(Array.isArray(record.questions) && record.questions.length)).map((record) => record.name)
        : [];
      const message = byId('participant-message');
      if (message) {
        message.className = 'form-message is-error';
        message.textContent = empty.length ? t('quiz.err.noQuestions', { names: empty.join(', ') }) : t('quiz.err.empty');
      }
      return;
    }
    pdfLog('quiz lancé', { matiere: subject, questions: pool.length });
    quizState.pool = pool;
    quizState.subject = subject;
    quizState.answers = Array(pool.length).fill(null);
    quizState.validated = Array(pool.length).fill(null);
    quizState.started = true;
    quizState.finished = false;

    byId('quiz-intro')?.classList.add('is-hidden');
    byId('quiz-result')?.classList.add('is-hidden');
    byId('quiz-content')?.classList.remove('is-hidden');
    renderQuestion();
  }

  function renderQuestion() {
    const container = byId('quiz-content');
    if (!container) return;
    const question = quizState.pool[quizState.index];
    if (!question) return;

    const validated = quizState.validated[quizState.index] !== null;
    const chosen = quizState.answers[quizState.index];
    const percent = Math.round(((quizState.index + 1) / quizState.pool.length) * 100);
    const counter = t('quiz.q', { n: quizState.index + 1, total: quizState.pool.length });

    container.innerHTML = `
      <div class="quiz-progress-heading"><span>${escapeHtml(counter)}</span><span>${percent} %</span></div>
      <div class="quiz-progress-track"><div class="quiz-progress-bar" style="width:${percent}%"></div></div>
      <div class="quiz-question-card">
        <span class="card-kicker">${escapeHtml(counter)}</span>
        <h3>${escapeHtml(question.q)}</h3>
        <p class="quiz-instruction">${escapeHtml(t('quiz.validate'))}</p>
        <div class="quiz-choices">
          ${question.choices.map((choice, index) => `
            <button type="button" class="answer-btn${chosen === index ? ' selected' : ''}" data-choice="${index}" ${validated ? 'disabled' : ''}>${escapeHtml(choice)}</button>`).join('')}
        </div>
        <div class="quiz-actions">
          <button type="button" class="secondary-action" id="previous-question" ${quizState.index === 0 ? 'disabled' : ''}>${escapeHtml(t('quiz.prevQ'))}</button>
          <button type="button" class="primary-action" id="validate-answer" ${chosen === null || validated ? 'disabled' : ''}>${escapeHtml(t('quiz.validate'))}</button>
        </div>
        <div id="quiz-feedback"></div>
      </div>`;

    $$('.answer-btn', container).forEach((button) => {
      button.addEventListener('click', () => {
        if (quizState.validated[quizState.index] !== null) return;
        quizState.answers[quizState.index] = Number(button.dataset.choice);
        $$('.answer-btn', container).forEach((other) => other.classList.remove('selected'));
        button.classList.add('selected');
        const validate = byId('validate-answer');
        if (validate) validate.disabled = false;
      });
    });

    byId('previous-question')?.addEventListener('click', () => {
      if (quizState.index > 0) {
        quizState.index -= 1;
        renderQuestion();
      }
    });

    byId('validate-answer')?.addEventListener('click', validateAnswer);

    if (validated) showFeedback(quizState.validated[quizState.index] === question.answer);
  }

  function validateAnswer() {
    const index = quizState.index;
    const question = quizState.pool[index];
    const chosen = quizState.answers[index];
    if (chosen === null || quizState.validated[index] !== null) return;

    quizState.validated[index] = chosen;
    if (chosen === question.answer) quizState.score += 1;

    $$('.answer-btn').forEach((button) => {
      const value = Number(button.dataset.choice);
      button.disabled = true;
      button.classList.remove('selected');
      if (value === question.answer) button.classList.add('correct');
      else if (value === chosen) button.classList.add('wrong');
    });
    const validate = byId('validate-answer');
    if (validate) validate.disabled = true;
    showFeedback(chosen === question.answer);
  }

  function showFeedback(isCorrect) {
    const feedback = byId('quiz-feedback');
    if (!feedback) return;
    const question = quizState.pool[quizState.index];
    const last = quizState.index === quizState.pool.length - 1;

    feedback.innerHTML = `
      <div class="answer-feedback${isCorrect ? ' is-correct' : ''}">
        <strong>${escapeHtml(isCorrect ? t('quiz.correct') : t('quiz.incorrect'))}</strong>
        <p><b>${escapeHtml(t('quiz.explanation'))} :</b> ${escapeHtml(question.explanation)}</p>
        ${isCorrect ? '' : `<button type="button" class="review-quiz-topic">${escapeHtml(t('quiz.reviewTopic'))}</button>`}
      </div>
      <div class="confidence-inline" data-quiz-confidence>
        <span>${escapeHtml(t('srs.question'))}</span>
        <div class="confidence-actions">
          <button type="button" class="confidence-btn is-easy" data-confidence="easy">${escapeHtml(t('srs.easy'))}</button>
          <button type="button" class="confidence-btn is-medium" data-confidence="medium">${escapeHtml(t('srs.medium'))}</button>
          <button type="button" class="confidence-btn is-hard" data-confidence="hard">${escapeHtml(t('srs.hard'))}</button>
        </div>
        <small data-confidence-note></small>
      </div>
      <button type="button" class="next-quiz-button primary-action">${escapeHtml(last ? t('quiz.seeResult') : t('quiz.next'))}</button>`;

    $('.next-quiz-button', feedback)?.addEventListener('click', () => {
      if (quizState.index === quizState.pool.length - 1) {
        finishQuiz();
      } else {
        quizState.index += 1;
        renderQuestion();
      }
    });

    $('.review-quiz-topic', feedback)?.addEventListener('click', () => openRelatedFlashcard(question.q));

    $$('[data-confidence]', feedback).forEach((button) => {
      button.addEventListener('click', () => {
        const wrap = button.closest('[data-quiz-confidence]');
        if (!wrap || wrap.dataset.done) return;
        wrap.dataset.done = '1';
        const days = scheduleReview(`quiz:${questionKey(question)}`, button.dataset.confidence);
        $$('[data-confidence]', wrap).forEach((other) => {
          other.disabled = true;
          other.classList.toggle('is-selected', other === button);
        });
        const note = $('[data-confidence-note]', wrap);
        if (note) note.textContent = t('srs.scheduled', { days });
      });
    });
  }

  /* ---- Examen blanc chronométré ---- */
  const examState = {
    active: false,
    finished: false,
    pool: [],
    index: 0,
    answers: [],
    startedAt: 0,
    endsAt: 0,
    duration: 20,
    timerId: null,
  };

  function examSelection() {
    const subjects = $$('[data-exam-subject]:checked').map((input) => input.value);
    const pdfs = $$('[data-exam-pdf]:checked').map((input) => input.value);
    const available = generatedQuestions();
    const items = [];
    if (!subjects.length && !pdfs.length) {
      items.push(...allQuizItems());
    } else {
      subjects.forEach((subject) => items.push(...available.filter((question) => question.subject === subject)));
      pdfs.forEach((id) => items.push(...available.filter((question) => question.pdfId === id)));
    }
    const seen = new Set();
    return items.filter((question) => {
      const key = questionKey(question);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  const shuffle = (list) => {
    const copy = list.slice();
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }
    return copy;
  };

  /** Questions proposées selon la durée choisie (libre incluse). */
  const examQuestionCount = (duration) => ({ 15: 20, 20: 25 })[duration] || 30;

  /** PDF cochés dans l'examen qui n'ont produit aucune question. */
  function examEmptyPdfs() {
    return $$('[data-exam-pdf]:checked')
      .map((input) => contentPdfs().find((record) => record.id === input.value))
      .filter((record) => record && !(Array.isArray(record.questions) && record.questions.length));
  }

  function examEmptyPdfsHint() {
    const empty = examEmptyPdfs();
    if (!empty.length) return '';
    return `<p class="exam-empty exam-empty-warning">${escapeHtml(t('exam.pdfEmpty', { names: empty.map((record) => record.name).join(', ') }))} `
      + `<button type="button" class="link-btn" data-exam-analyze="${escapeHtml(empty[0].id)}">${escapeHtml(t('exam.reanalyze'))}</button></p>`;
  }

  function renderExamLauncher() {
    const launcher = byId('exam-launcher');
    /* Un examen en cours gèle la liste ; l'écran de résultat, lui, ne doit
       pas empêcher la sélection de suivre le cours actif. */
    if (!launcher || examState.active) return;

    const selectedSubjects = new Set($$('[data-exam-subject]:checked').map((input) => input.value));
    const selectedPdfs = new Set($$('[data-exam-pdf]:checked').map((input) => input.value));
    const subjects = byId('exam-subjects');
    const pdfs = byId('exam-pdfs');

    /* Même périmètre que le quiz et les flashcards : le cours actif, ou tous
       les cours quand ce mode est choisi. */
    const examPool = generatedQuestions();
    if (subjects) {
      subjects.innerHTML = subjectOptions().map((subject) => {
        const count = examPool.filter((question) => question.subject === subject).length;
        return `<label class="exam-check${count ? '' : ' is-empty'}"><input type="checkbox" data-exam-subject value="${escapeHtml(subject)}"${selectedSubjects.has(subject) ? ' checked' : ''} /><span>${escapeHtml(subject)}</span><small>${count}</small></label>`;
      }).join('');
    }
    const records = contentPdfs();
    if (pdfs) {
      const outsideScope = pdfCentric() && !allPdfsSelected() && pdfCache.length > records.length;
      const scopeNote = outsideScope
        ? `<p class="exam-empty">${escapeHtml(t('exam.scopeLimited', { n: pdfCache.length }))} <button type="button" class="link-btn" data-exam-scope-all>${escapeHtml(t('exam.useAll'))}</button></p>`
        : '';
      pdfs.innerHTML = records.length
        ? records.map((record) => {
          const count = Array.isArray(record.questions) ? record.questions.length : 0;
          return `<label class="exam-check${count ? '' : ' is-empty'}"><input type="checkbox" data-exam-pdf value="${escapeHtml(record.id)}"${selectedPdfs.has(record.id) ? ' checked' : ''} /><span>${escapeHtml(record.name)}</span><small>${count}</small></label>`;
        }).join('') + examEmptyPdfsHint() + scopeNote
        : `<p class="exam-empty">${escapeHtml(t('exam.noPdf'))}</p>`;
    }

    $$('#exam-subjects [data-exam-subject], #exam-pdfs [data-exam-pdf]').forEach((input) => {
      input.addEventListener('change', renderExamLauncher);
    });
    $$('#exam-pdfs [data-exam-analyze]').forEach((button) => {
      button.addEventListener('click', () => reanalyzePdf(button.dataset.examAnalyze));
    });
    $$('#exam-pdfs [data-exam-scope-all]').forEach((button) => {
      button.addEventListener('click', () => setAllPdfs());
    });
    const count = examSelection().length;
    const chip = byId('exam-pool-count');
    if (chip) chip.textContent = t('exam.pool', { n: count });
    logPool('examen', {
      cours: records.length,
      matieres: selectedSubjects.size,
      pdfs: selectedPdfs.size,
      questions: count,
    });
  }

  function renderExamRun() {
    const run = byId('exam-run');
    if (!run) return;
    if (!examState.active) { run.classList.add('is-hidden'); return; }
    const question = examState.pool[examState.index];
    if (!question) return;
    const answered = examState.answers.filter((answer) => answer !== null).length;
    const percent = Math.round(((examState.index + 1) / examState.pool.length) * 100);
    const selected = examState.answers[examState.index];

    run.innerHTML = `
      <div class="exam-toolbar">
        <div>
          <span class="card-kicker">${escapeHtml(t('exam.inProgress'))}</span>
          <strong class="exam-clock" id="exam-clock">--:--</strong>
        </div>
        <button type="button" class="link-btn" id="exam-abort">${escapeHtml(t('exam.abort'))}</button>
      </div>
      <div class="quiz-progress-heading"><span>${escapeHtml(t('exam.question', { n: examState.index + 1, total: examState.pool.length }))}</span><span>${answered} / ${examState.pool.length}</span></div>
      <div class="quiz-progress-track"><div class="quiz-progress-bar" style="width:${percent}%"></div></div>
      <div class="quiz-question-card">
        <span class="card-kicker">${escapeHtml(t('exam.questionShort', { n: examState.index + 1 }))}</span>
        <h3>${escapeHtml(question.q)}</h3>
        <div class="quiz-choices">
          ${question.choices.map((choice, index) => `<button type="button" class="answer-btn${selected === index ? ' selected' : ''}" data-exam-choice="${index}">${escapeHtml(choice)}</button>`).join('')}
        </div>
        <div class="quiz-actions">
          <button type="button" class="secondary-action" id="exam-prev" ${examState.index === 0 ? 'disabled' : ''}>${escapeHtml(t('exam.prev'))}</button>
          ${examState.index === examState.pool.length - 1
            ? `<button type="button" class="primary-action" id="exam-submit">${escapeHtml(t('exam.submit'))}</button>`
            : `<button type="button" class="primary-action" id="exam-next">${escapeHtml(t('exam.next'))}</button>`}
        </div>
        <button type="button" class="link-btn" id="exam-submit-any">${escapeHtml(t('exam.submit'))}</button>
      </div>`;

    $$('[data-exam-choice]', run).forEach((button) => {
      button.addEventListener('click', () => {
        examState.answers[examState.index] = Number(button.dataset.examChoice);
        $$('[data-exam-choice]', run).forEach((other) => other.classList.toggle('selected', other === button));
      });
    });
    byId('exam-prev')?.addEventListener('click', () => {
      if (examState.index > 0) { examState.index -= 1; renderExamRun(); }
    });
    byId('exam-next')?.addEventListener('click', () => {
      if (examState.index < examState.pool.length - 1) { examState.index += 1; renderExamRun(); }
    });
    byId('exam-submit')?.addEventListener('click', () => finishMockExam(false));
    byId('exam-submit-any')?.addEventListener('click', () => finishMockExam(false));
    byId('exam-abort')?.addEventListener('click', () => {
      if (!window.confirm(t('exam.abort.confirm'))) return;
      resetMockExam();
      toast(t('exam.aborted'), 'info');
    });
    updateExamClock();
  }

  function updateExamClock() {
    if (!examState.active) return;
    const left = Math.max(0, examState.endsAt - Date.now());
    const clock = byId('exam-clock');
    if (clock) clock.textContent = formatClock(left);
    if (left <= 0) finishMockExam(true);
  }

  function startExamClock() {
    if (examState.timerId) clearInterval(examState.timerId);
    updateExamClock();
    examState.timerId = setInterval(updateExamClock, 1000);
  }

  function startMockExam() {
    const message = byId('exam-message');
    const setMessage = (text, tone) => {
      if (!message) return;
      message.className = `form-message${tone ? ` is-${tone}` : ''}`;
      message.textContent = text || '';
    };
    if (!currentUser()) {
      setMessage(t('exam.err.account'), 'error');
      byId('quiz-auth')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const customField = byId('exam-duration-custom');
    const customText = customField ? String(customField.value).trim() : '';
    let duration = Number(byId('exam-duration')?.value) || 20;
    if (customText) {
      const custom = Number(customText);
      if (!Number.isFinite(custom) || custom < 1 || custom > 240) {
        setMessage('Saisis une durée de concentration entre 1 et 240 minutes.', 'error');
        customField.focus();
        return;
      }
      duration = Math.round(custom);
    }
    const available = examSelection();
    if (!available.length) {
      const empty = examEmptyPdfs().map((record) => record.name);
      setMessage(empty.length
        ? t('exam.err.noQuestions', { names: empty.join(', ') })
        : t('exam.err.empty'), 'error');
      return;
    }
    const pool = shuffle(available).slice(0, Math.min(available.length, examQuestionCount(duration))).map((question) => {
      const choices = shuffle(question.choices.map((choice, index) => ({ choice, index })));
      return { ...question, choices: choices.map((item) => item.choice), answer: choices.findIndex((item) => item.index === question.answer) };
    });

    examState.active = true;
    examState.finished = false;
    examState.pool = pool;
    examState.index = 0;
    examState.answers = Array(pool.length).fill(null);
    examState.startedAt = Date.now();
    examState.endsAt = examState.startedAt + duration * 60000;
    examState.duration = duration;
    setMessage('');
    byId('quiz-intro')?.classList.add('is-hidden');
    byId('quiz-content')?.classList.add('is-hidden');
    byId('quiz-result')?.classList.add('is-hidden');
    byId('exam-result')?.classList.add('is-hidden');
    byId('exam-run')?.classList.remove('is-hidden');
    renderExamRun();
    startExamClock();
    pdfLog('examen lancé', { questions: pool.length, disponibles: available.length, duree: duration, matieres: $$('[data-exam-subject]:checked').length, pdfs: $$('[data-exam-pdf]:checked').length });
    logActivity('Examen blanc démarré', `${pool.length} questions · ${duration} min`);
  }

  function resetMockExam() {
    if (examState.timerId) clearInterval(examState.timerId);
    examState.timerId = null;
    examState.active = false;
    examState.finished = false;
    examState.pool = [];
    examState.answers = [];
    byId('exam-run')?.classList.add('is-hidden');
    byId('exam-result')?.classList.add('is-hidden');
    byId('quiz-intro')?.classList.remove('is-hidden');
    byId('quiz-content')?.classList.add('is-hidden');
    byId('quiz-result')?.classList.add('is-hidden');
    renderExamLauncher();
  }

  function finishMockExam(auto) {
    if (!examState.active || examState.finished) return;
    const unanswered = examState.answers.filter((answer) => answer === null).length;
    if (!auto && unanswered && !window.confirm(t('exam.confirm', { n: unanswered }))) return;

    examState.finished = true;
    examState.active = false;
    if (examState.timerId) clearInterval(examState.timerId);
    examState.timerId = null;

    const user = currentUser();
    const total = examState.pool.length;
    const correct = examState.answers.reduce((sum, answer, index) => sum + (answer === examState.pool[index].answer ? 1 : 0), 0);
    const percentage = total ? Math.round((correct / total) * 100) : 0;
    const durationSeconds = Math.max(1, Math.round((Date.now() - examState.startedAt) / 1000));
    const result = {
      id: uid('exam'),
      participantId: user ? user.id : '',
      playerName: user ? user.name : '',
      participantNumber: user ? user.number : null,
      filiere: getFiliere(),
      niveau: getNiveau(),
      name: `Examen blanc (${examState.duration} min)`,
      total,
      correct,
      wrong: total - correct,
      unanswered,
      percentage,
      durationSeconds,
      date: new Date().toISOString(),
      exam: true,
      autoSubmitted: Boolean(auto),
    };
    const history = getHistory();
    history.push(result);
    writeJSON(KEYS.history, history.slice(-200));

    const ranked = getHistory().filter((item) => item.exam).sort((first, second) =>
      second.percentage - first.percentage || (first.durationSeconds || 0) - (second.durationSeconds || 0));
    const position = ranked.findIndex((item) => item.id === result.id) + 1;
    const box = byId('exam-result');
    if (box) {
      box.classList.remove('is-hidden');
      box.innerHTML = `
        <div class="exam-result-head">
          <span class="chip chip-mint">${escapeHtml(auto ? t('exam.timeUp') : t('exam.finished'))}</span>
          <h2>${escapeHtml(t('exam.resultTitle'))}</h2>
          <strong class="final-score">${correct} / ${total}</strong>
          <p class="result-message">${percentage} % · ${escapeHtml(formatDuration(durationSeconds))}</p>
          <div class="result-summary">
            <span>${escapeHtml(t('quiz.good'))}<strong>${correct}</strong></span>
            <span>${escapeHtml(t('quiz.bad'))}<strong>${total - correct}</strong></span>
            <span>${escapeHtml(t('exam.unanswered'))}<strong>${unanswered}</strong></span>
            <span>${escapeHtml(t('exam.rank'))}<strong>${position} / ${ranked.length}</strong></span>
          </div>
        </div>
        <h3 class="exam-corrections-title">${escapeHtml(t('exam.corrections'))}</h3>
        <div class="exam-corrections">
          ${examState.pool.map((question, index) => {
            const chosen = examState.answers[index];
            const isCorrect = chosen === question.answer;
            return `<details class="exam-correction${isCorrect ? ' is-correct' : ' is-wrong'}">
              <summary><span>${index + 1}. ${escapeHtml(question.q)}</span><span>${isCorrect ? '✓' : '✗'}</span></summary>
              <p><b>${escapeHtml(t('exam.yourAnswer'))} :</b> ${escapeHtml(chosen === null ? t('exam.noAnswer') : question.choices[chosen])}</p>
              <p><b>${escapeHtml(t('exam.goodAnswer'))} :</b> ${escapeHtml(question.choices[question.answer])}</p>
              <p><b>${escapeHtml(t('quiz.explanation'))} :</b> ${escapeHtml(question.explanation)}</p>
            </details>`;
          }).join('')}
        </div>
        <div class="quiz-result-actions">
          <button type="button" class="primary-action" id="exam-restart">${escapeHtml(t('exam.restart'))}</button>
          <button type="button" class="secondary-action" id="exam-stats">${escapeHtml(t('quiz.seeStats'))}</button>
        </div>`;
      byId('exam-restart')?.addEventListener('click', resetMockExam);
      byId('exam-stats')?.addEventListener('click', () => showModule('stats'));
    }
    byId('exam-run')?.classList.add('is-hidden');
    byId('quiz-intro')?.classList.add('is-hidden');
    logActivity('Examen blanc terminé', `${correct}/${total} · ${percentage}% · ${examState.duration} min`);
    renderAll();
    toast(`${t('exam.finished')} · ${percentage} %`, percentage >= 50 ? 'success' : 'info');
  }

  function syncExamView() {
    if (examState.active) {
      byId('quiz-intro')?.classList.add('is-hidden');
      byId('exam-run')?.classList.remove('is-hidden');
      if (byId('exam-run') && !byId('exam-run').innerHTML.trim()) renderExamRun();
      return;
    }
    if (byId('exam-result') && !byId('exam-result').classList.contains('is-hidden')) {
      byId('quiz-intro')?.classList.add('is-hidden');
      return;
    }
    if (!quizState.started) renderExamLauncher();
  }

  /* ---- Inscription / connexion ---- */

  function finishQuiz() {
    if (quizState.finished) return;
    quizState.finished = true;

    const user = currentUser();
    const total = quizState.pool.length;
    const percentage = total ? Math.round((quizState.score / total) * 100) : 0;
    const durationSeconds = Math.max(1, Math.round((Date.now() - quizState.startedAt) / 1000));

    const history = getHistory();
    const result = {
      id: uid('result'),
      participantId: user ? user.id : '',
      playerName: user ? user.name : '',
      participantNumber: user ? user.number : null,
      filiere: getFiliere(),
      niveau: getNiveau(),
      name: quizState.subject === 'all' ? 'Quiz général' : `Quiz ${quizState.subject}`,
      total,
      correct: quizState.score,
      wrong: total - quizState.score,
      percentage,
      durationSeconds,
      date: new Date().toISOString(),
    };
    history.push(result);
    writeJSON(KEYS.history, history.slice(-200));
    recordQuestionStats(quizState.pool, quizState.validated);

    if (user) {
      const participants = getParticipants();
      const record = participants.find((participant) => participant.id === user.id);
      if (record) {
        const answered = quizState.validated.filter((value) => value !== null).length;
        record.progress = Math.round((answered / total) * 100);
        writeJSON(KEYS.participants, participants);
      }
    }

    const message = percentage >= 90 ? t('quiz.msg.excellent')
      : percentage >= 70 ? t('quiz.msg.good')
        : percentage >= 50 ? t('quiz.msg.ok')
          : t('quiz.msg.low');
    logActivity('Quiz terminé', `${result.name} · ${percentage} %`);
    const position = getRankedResults().find((item) => item.id === result.id)?.position || 1;

    byId('quiz-content')?.classList.add('is-hidden');
    const box = byId('quiz-result');
    if (box) {
      box.classList.remove('is-hidden');
      box.innerHTML = `
        <span class="chip chip-mint">${escapeHtml(t('quiz.finished'))}</span>
        <h2>${escapeHtml(t('quiz.yourResult'))}</h2>
        <strong class="final-score">${quizState.score} / ${total}</strong>
        <p class="result-message">${escapeHtml(message)}</p>
        <div class="result-summary">
          <span>${escapeHtml(t('quiz.good'))}<strong>${quizState.score}</strong></span>
          <span>${escapeHtml(t('quiz.bad'))}<strong>${total - quizState.score}</strong></span>
          <span>${escapeHtml(t('quiz.rate'))}<strong>${percentage} %</strong></span>
          <span>${escapeHtml(t('quiz.rank'))}<strong>${position}</strong></span>
          <span>${escapeHtml(t('quiz.timeUsed'))}<strong>${escapeHtml(formatDuration(durationSeconds))}</strong></span>
        </div>
        <div class="quiz-result-actions">
          <button type="button" class="primary-action" id="restart-quiz">${escapeHtml(t('quiz.retry'))}</button>
          <button type="button" class="secondary-action" id="result-stats">${escapeHtml(t('quiz.seeStats'))}</button>
          <button type="button" class="secondary-action" id="quiz-home">${escapeHtml(t('quiz.changeMode'))}</button>
        </div>`;
      byId('restart-quiz')?.addEventListener('click', startQuiz);
      byId('result-stats')?.addEventListener('click', () => showModule('stats'));
      byId('quiz-home')?.addEventListener('click', () => {
        quizState.started = false;
        quizState.finished = false;
        byId('quiz-content')?.classList.add('is-hidden');
        byId('quiz-result')?.classList.add('is-hidden');
        byId('quiz-intro')?.classList.remove('is-hidden');
        renderExamLauncher();
      });
    }

    renderAll();
    toast(`${t('quiz.finished')} · ${percentage} %`, percentage >= 50 ? 'success' : 'info');
  }

  /* ---- Inscription / connexion ---- */
  let authMode = 'signup';

  function renderAuthForm() {
    const form = byId('quiz-registration-form');
    if (!form) return;
    const isSignup = authMode === 'signup';
    form.dataset.authMode = authMode;

    $$('.auth-mode').forEach((button) => {
      const active = button.dataset.authMode === authMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });

    const nameWrapper = byId('signup-name-wrapper');
    if (nameWrapper) nameWrapper.classList.toggle('is-hidden', !isSignup);
    ['signup-filiere-wrapper', 'signup-statut-wrapper', 'signup-niveau-wrapper'].forEach((id) => {
      const wrapper = byId(id);
      if (wrapper) wrapper.classList.toggle('is-hidden', !isSignup);
    });
    ['participant-statut', 'participant-niveau', 'participant-filiere'].forEach((id) => {
      const field = byId(id);
      if (field) field.required = isSignup;
    });
    const nameInput = byId('participant-name');
    if (nameInput) nameInput.required = isSignup;

    const submit = byId('quiz-auth-submit');
    if (submit) submit.textContent = isSignup ? t('quiz.signup.btn') : t('quiz.login');
    const switchText = byId('auth-switch-text');
    if (switchText) switchText.textContent = isSignup ? t('quiz.already') : t('quiz.notyet');
    const switchButton = byId('auth-switch-button');
    if (switchButton) switchButton.textContent = isSignup ? t('quiz.switch') : t('quiz.createAccount');

    const adminBox = byId('admin-auth');
    if (adminBox) adminBox.classList.toggle('is-hidden', authMode !== 'admin');

    form.classList.toggle('is-hidden', Boolean(currentUser()) || authMode === 'admin');
    const modeSwitch = $('.auth-mode-switch');
    if (modeSwitch) modeSwitch.classList.toggle('is-hidden', Boolean(currentUser()));
    /* Connecté : le panneau d'inscription ne doit pas rester affiché, vide. */
    const authPanel = byId('quiz-auth');
    if (authPanel) authPanel.classList.toggle('is-hidden', Boolean(currentUser()));
  }

  function wireAuth() {
    $$('.auth-mode').forEach((button) => {
      button.addEventListener('click', () => {
        authMode = button.dataset.authMode;
        const message = byId('participant-message');
        if (message) { message.textContent = ''; message.className = 'form-message'; }
        renderAuthForm();
      });
    });

    byId('auth-switch-button')?.addEventListener('click', () => {
      authMode = authMode === 'signup' ? 'login' : 'signup';
      const message = byId('participant-message');
      if (message) { message.textContent = ''; message.className = 'form-message'; }
      renderAuthForm();
    });

    byId('quiz-registration-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const message = byId('participant-message');
      const name = (byId('participant-name')?.value || '').trim();
      const email = (byId('participant-email')?.value || '').trim().toLowerCase();
      const password = byId('participant-password')?.value || '';

      const fail = (text, focusId) => {
        if (message) {
          message.className = 'form-message is-error';
          message.textContent = text;
        }
        if (focusId) byId(focusId)?.focus();
      };

      const statut = statutIds().includes(byId('participant-statut')?.value) ? byId('participant-statut').value : '';
      const filiere = (byId('participant-filiere')?.value || '').trim().slice(0, 60);
      const niveau = niveauIds().includes(byId('participant-niveau')?.value)
        ? byId('participant-niveau').value
        : '';

      const validName = /^(?=.*\p{L})[\p{L}][\p{L}\s'’-]*$/u.test(name);
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
      const participants = getParticipants();

      if (authMode === 'signup') {
        if (!validName) return fail(t('quiz.err.name'), 'participant-name');
        if (!validEmail) return fail(t('quiz.err.email'), 'participant-email');
        if (password.length < 6) return fail(t('quiz.err.password'), 'participant-password');
        if (!statut) return fail(t('statut.required'), 'participant-statut');
        if (!niveau) return fail(t('niveau.required'), 'participant-niveau');
        if (!filiere) return fail(t('filiere.required'), 'participant-filiere');
        if (participants.some((participant) => participant.email === email)) {
          authMode = 'login';
          renderAuthForm();
          return fail(t('quiz.err.emailTaken'), 'participant-email');
        }

        const participant = makeParticipant({ name, email, filiere, statut, niveau, password }, participants);
        participants.push(participant);
        writeJSON(KEYS.participants, participants);
        byId('quiz-registration-form')?.reset();
        setSession(participant);
        logActivity('Compte créé', `${name} · participant n°${participant.number}`);
        if (message) {
          message.className = 'form-message is-success';
          message.textContent = t('quiz.ok.signup', { n: participant.number });
        }
        toast(t('quiz.ok.signup', { n: participant.number }), 'success');
        renderAll();
        maybeShowOnboarding();
        return;
      }

      if (!validEmail) return fail(t('quiz.err.email'), 'participant-email');
      const participant = participants.find((item) => item.email === email);
      if (!participant) {
        authMode = 'signup';
        renderAuthForm();
        return fail(t('quiz.err.noAccount'), 'participant-email');
      }
      const matches = participant.password === encodePassword(password) || participant.password === password;
      if (!matches) return fail(t('quiz.err.wrongPassword'), 'participant-password');

      byId('quiz-registration-form')?.reset();
      setSession(participant);
      logActivity('Connexion', participant.name);
      if (message) {
        message.className = 'form-message is-success';
        message.textContent = t('quiz.ok.login');
      }
      toast(t('quiz.ok.login'), 'success');
      renderAll();
      maybeShowOnboarding();
    });

    // Le statut ajuste seulement les suggestions : niveau et filière restent obligatoires.
    byId('participant-statut')?.addEventListener('change', (event) => {
      byId('signup-filiere-wrapper')?.classList.remove('is-hidden');
      byId('signup-niveau-wrapper')?.classList.remove('is-hidden');
      const filiereInput = byId('participant-filiere');
      if (filiereInput) filiereInput.required = true;
      const list = byId('filiere-suggestions');
      if (!list) return;
      const statut = STATUTS.find((item) => item.id === event.target.value);
      const values = statut
        ? statut.filieres
        : DEFAULT_FILIERES;
      list.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}"></option>`).join('');
    });

    // Le niveau choisi à l'inscription ajuste les suggestions de filières.
    byId('participant-niveau')?.addEventListener('change', (event) => {
      const list = byId('filiere-suggestions');
      if (!list) return;
      const niveau = NIVEAUX.find((item) => item.id === event.target.value);
      const values = niveau
        ? niveau.filieres
        : DEFAULT_FILIERES;
      list.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}"></option>`).join('');
    });

    byId('start-quiz')?.addEventListener('click', startQuiz);

    byId('logout-button')?.addEventListener('click', () => {
      logActivity('Déconnexion', currentUser()?.name || '');
      setSession(null);
      authMode = 'signup';
      resetPrivateViews();
      lockToGate(true);
      toast(t('auth.loggedOut'));
    });
  }

  /** Ferme immédiatement les vues privées : résultat, examen, révision, formulaires. */
  function resetPrivateViews() {
    quizState.index = 0;
    quizState.score = 0;
    quizState.started = false;
    quizState.finished = false;
    quizState.pool = [];
    quizState.answers = [];
    quizState.validated = [];
    if (examState.timerId) clearInterval(examState.timerId);
    examState.timerId = null;
    examState.active = false;
    examState.finished = false;
    examState.pool = [];
    examState.answers = [];
    cardState.list = [];
    cardState.index = 0;
    cardState.review.clear();
    cardState.understood = new Set();
    editingNoteId = '';
    ['participant-statistics-list', 'player-leaderboard', 'participants-filieres',
      'pdf-list', 'notes-list', 'my-statistics', 'admin-accounts', 'admin-activity',
      'flags-list', 'filieres-stats', 'td-list', 'correction-result']
      .forEach((id) => { const node = byId(id); if (node) node.innerHTML = ''; });
    ['user-chip-name', 'sidebar-name'].forEach((id) => { const node = byId(id); if (node) node.textContent = ''; });
    ['user-chip-avatar', 'sidebar-avatar'].forEach((id) => { const node = byId(id); if (node) { node.textContent = 'B'; node.style.backgroundImage = ''; node.classList.remove('has-photo'); } });

    byId('quiz-intro')?.classList.remove('is-hidden');
    byId('quiz-content')?.classList.add('is-hidden');
    byId('quiz-result')?.classList.add('is-hidden');
    byId('exam-run')?.classList.add('is-hidden');
    byId('exam-result')?.classList.add('is-hidden');
    byId('flashcards-intro')?.classList.remove('is-hidden');
    byId('flashcards-study')?.classList.add('is-hidden');
    const flashEmpty = byId('flashcards-empty');
    if (flashEmpty) flashEmpty.hidden = true;
    const noteForm = byId('note-form');
    if (noteForm) noteForm.reset();
    const noteMessage = byId('note-message');
    if (noteMessage) { noteMessage.textContent = ''; noteMessage.className = 'form-message'; }
    const participantMessage = byId('participant-message');
    if (participantMessage) { participantMessage.textContent = ''; participantMessage.className = 'form-message'; }
    const examMessage = byId('exam-message');
    if (examMessage) { examMessage.textContent = ''; examMessage.className = 'form-message'; }
    showModule('dashboard', { silent: true });
    renderAll();
  }

  function gateSessionFail(text, focusId) {
    const message = byId('gate-session-message');
    if (message) {
      message.className = 'form-message is-error';
      message.textContent = text;
    }
    if (focusId) byId(focusId)?.focus();
  }

  function handleGateSession(event) {
    event.preventDefault();
    const email = (byId('gate-session-email')?.value || '').trim().toLowerCase();
    const password = byId('gate-session-password')?.value || '';
    const participants = getParticipants();
    const cleanPart = (value) => String(value || '').replace(/\s+/g, ' ').trim();
    const validPart = (value) => /^(?=.*\p{L})[\p{L}][\p{L}\s'’-]*$/u.test(value);
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

    if (gateAuthMode === 'signup') {
      const name = cleanPart(byId('gate-session-name')?.value).slice(0, 80);
      if (!validPart(name) || name.length < 2) return gateSessionFail(t('gate.err.name'), 'gate-session-name');
      if (!validEmail) return gateSessionFail(t('quiz.err.email'), 'gate-session-email');
      if (participants.some((participant) => String(participant.email || '').toLowerCase() === email)) {
        return gateSessionFail(t('quiz.err.emailTaken'), 'gate-session-email');
      }
      const phone = cleanPart(byId('gate-session-phone')?.value).slice(0, 24);
      if (phone) {
        const digits = phone.replace(/\D/g, '');
        const validPhone = /^\+?[0-9\s().-]+$/.test(phone) && digits.length >= 6 && digits.length <= 15;
        if (!validPhone) return gateSessionFail(t('gate.err.phone'), 'gate-session-phone');
      }
      const filiereChoice = (byId('gate-session-filiere')?.value || '').trim();
      let filiere = filiereChoice;
      let filiereFocus = 'gate-session-filiere';
      if (filiereChoice === 'autre') {
        filiere = cleanPart(byId('gate-session-filiere-autre')?.value).slice(0, 60);
        filiereFocus = 'gate-session-filiere-autre';
      }
      if (!filiere) return gateSessionFail(t('filiere.required'), filiereFocus);
      if (password.length < 6) return gateSessionFail(t('quiz.err.password'), 'gate-session-password');
      const nameParts = name.split(' ');
      const firstName = nameParts[0];
      const lastName = nameParts.slice(1).join(' ');
      const participant = makeParticipant({ name, email, firstName, lastName, phone, filiere, statut: '', niveau: '', password }, participants);
      participants.push(participant);
      writeJSON(KEYS.participants, participants);
      logActivity('Compte créé', `${name} · participant n°${participant.number}`);
      gateAuthMode = 'login';
      byId('gate-session-form')?.reset();
      renderGateSession();
      setSession(participant);
      resetPrivateViews();
      enterApp();
      maybeShowOnboarding();
      toast(t('quiz.ok.signup', { n: participant.number }), 'success');
      return;
    }

    if (!validEmail) return gateSessionFail(t('quiz.err.email'), 'gate-session-email');
    const participant = participants.find((item) => item.email === email);
    if (!participant) return gateSessionFail(t('quiz.err.noAccount'), 'gate-session-email');
    const matches = participant.password === encodePassword(password) || participant.password === password;
    if (!matches) return gateSessionFail(t('quiz.err.wrongPassword'), 'gate-session-password');
    logActivity('Connexion', participant.name);
    byId('gate-session-form')?.reset();
    setSession(participant);
    resetPrivateViews();
    enterApp();
    maybeShowOnboarding();
    toast(t('quiz.ok.login'), 'success');
  }

  /* ---------------------------------------------------------------
     7 bis. Espace administrateur
     --------------------------------------------------------------- */
  const ADMIN_PASSWORD_MIN = 6;
  const LEGACY_ADMIN_NAME = 'Administrateur principal';

  let adminActive = false;
  let adminId = '';
  let adminIdleTimer = null;
  let editingAdminId = '';
  let editingAccountId = '';

  const normalizeAdminLogin = (value) => String(value || '').trim().toLowerCase().slice(0, 60);
  const normalizeAdminName = (value) => String(value || '').trim().slice(0, 60);

  /**
   * Code Admin : « ADMIN-2027-0000 » ou « ADMIN20270000 » (casse et espaces ignorés).
   * Renvoie le code normalisé, ou une chaîne vide si le format n'est pas respecté.
   */
  function parseAdminCode(value) {
    const clean = String(value || '').replace(/\s+/g, '').toUpperCase();
    const match = clean.match(/^ADMIN-?(\d{4})-?(\d{4})$/);
    if (!match) return '';
    if (Number(match[1]) < 2026) return '';
    return `ADMIN-${match[1]}-${match[2]}`;
  }

  const ADMIN_HASH_ALGO = 'pbkdf2-sha256';
  const ADMIN_PBKDF2_ITERATIONS = 150000;

  const bytesToHex = (buffer) => Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0')).join('');

  function hexToBytes(hex) {
    const clean = String(hex || '');
    const bytes = new Uint8Array(Math.floor(clean.length / 2));
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = parseInt(clean.slice(index * 2, index * 2 + 2), 16) || 0;
    }
    return bytes;
  }

  /** PBKDF2-SHA256 salé : le mot de passe admin n'est jamais stocké en clair. */
  async function hashAdminPassword(password, saltHex, iterations = ADMIN_PBKDF2_ITERATIONS) {
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle || !saltHex) return '';
    const key = await subtle.importKey(
      'raw',
      new TextEncoder().encode(String(password || '')),
      { name: 'PBKDF2' },
      false,
      ['deriveBits'],
    );
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations, hash: 'SHA-256' },
      key,
      256,
    );
    return bytesToHex(bits);
  }

  /** Ancienne empreinte FNV (comptes antérieurs) : uniquement pour la migration. */
  function digestLegacyPassword(password, salt) {
    const input = `${salt}:${password}`;
    let out = '';
    for (let round = 0; round < 4; round += 1) {
      let hash = 2166136261 ^ round;
      for (let index = 0; index < input.length; index += 1) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
        hash ^= hash >>> 13;
      }
      out += (hash >>> 0).toString(16).padStart(8, '0');
    }
    return out;
  }

  function randomAdminSalt() {
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
    } catch (error) {
      return Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
    }
  }

  async function verifyAdminPassword(admin, password) {
    const clean = String(password || '');
    if (!admin || !clean) return false;
    if (admin.algo === ADMIN_HASH_ALGO && admin.hash && admin.salt) {
      const iterations = Number(admin.iterations) || ADMIN_PBKDF2_ITERATIONS;
      const digest = await hashAdminPassword(clean, admin.salt, iterations);
      return Boolean(digest) && digest === admin.hash;
    }
    /* Ancienne empreinte FNV : acceptée une fois, puis convertie en PBKDF2. */
    if (admin.hash && admin.salt) return digestLegacyPassword(clean, admin.salt) === admin.hash;
    /* Comptes créés avant le passage aux mots de passe : ancien code accepté. */
    if (admin.code) return admin.code === clean || admin.code === encodePassword(clean);
    return false;
  }

  /** Enregistre le mot de passe d'un profil (PBKDF2, repli FNV sans Web Crypto). */
  async function applyAdminPassword(target, password) {
    const clean = String(password || '');
    const salt = randomAdminSalt();
    const digest = await hashAdminPassword(clean, salt);
    target.salt = salt;
    if (digest) {
      target.hash = digest;
      target.algo = ADMIN_HASH_ALGO;
      target.iterations = ADMIN_PBKDF2_ITERATIONS;
    } else {
      target.hash = digestLegacyPassword(clean, salt);
      target.algo = 'fnv1a';
      delete target.iterations;
    }
    delete target.code;
    target.passwordUpdatedAt = new Date().toISOString();
  }

  async function upgradeAdminPassword(admin, password) {
    if (admin.algo === ADMIN_HASH_ALGO && admin.hash && admin.salt) return;
    await applyAdminPassword(admin, password);
  }

  /** Profils administrateurs enregistrés dans le navigateur. */
  function getAdmins() {
    const stored = readJSON(KEYS.admins, []);
    const list = (Array.isArray(stored) ? stored : []).filter((admin) => admin && admin.id);
    if (list.length) return list;

    /* Ancien code unique configuré : il devient le mot de passe du premier admin. */
    let legacy = '';
    try { legacy = localStorage.getItem(KEYS.adminKey) || ''; } catch (error) { legacy = ''; }
    if (!legacy) return [];
    const salt = randomAdminSalt();
    const first = {
      id: uid('admin'),
      name: LEGACY_ADMIN_NAME,
      login: 'admin',
      salt,
      hash: digestLegacyPassword(legacy, salt),
      algo: 'fnv1a',
      createdAt: new Date().toISOString(),
      lastLoginAt: '',
    };
    writeJSON(KEYS.admins, [first]);
    try { localStorage.removeItem(KEYS.adminKey); } catch (error) { /* ignore */ }
    return [first];
  }

  function saveAdmins(list) {
    writeJSON(KEYS.admins, list);
    renderAdminsTable();
  }

  function restoreAdminSession() {
    let stored = '';
    try { stored = sessionStorage.getItem(KEYS.adminSession) || ''; } catch (error) { stored = ''; }
    const admins = getAdmins();
    /* Anciennes sessions : la valeur « 1 » désignait l'unique administrateur. */
    if (stored === '1') stored = admins[0] ? admins[0].id : '';
    adminId = admins.some((admin) => admin.id === stored) ? stored : '';
    adminActive = Boolean(adminId);
  }

  function currentAdmin() {
    if (!adminId) return null;
    return getAdmins().find((admin) => admin.id === adminId) || null;
  }

  const isAdmin = () => Boolean(adminActive && currentAdmin());
  const adminName = () => currentAdmin()?.name || t('admin.defaultName');

  /** Verrouille l'espace admin après inactivité (réglage « Verrouillage de session »). */
  function restartAdminIdleWatch() {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
    if (!adminActive) return;
    const minutes = Number(getPrefs().timeout) || 0;
    if (!minutes) return;
    adminIdleTimer = setTimeout(() => {
      if (!adminActive) return;
      logActivity('Verrouillage admin', 'Session expirée après inactivité');
      adminSignOut();
      toast(t('admin.timeout'), 'error');
    }, minutes * 60000);
  }

  /** Connexion admin : nom (ou identifiant) + mot de passe personnel. */
  async function adminSignIn(identifier, password) {
    const key = normalizeAdminLogin(identifier);
    const secret = String(password || '');
    if (!key || !secret) return false;
    const admins = getAdmins();
    const match = admins.find((admin) => normalizeAdminLogin(admin.login) === key
      || normalizeAdminLogin(admin.name) === key);
    if (!match || !(await verifyAdminPassword(match, secret))) return false;
    await upgradeAdminPassword(match, secret);
    adminId = match.id;
    adminActive = true;
    match.lastLoginAt = new Date().toISOString();
    saveAdmins(admins);
    try { sessionStorage.setItem(KEYS.adminSession, adminId); } catch (error) { /* ignore */ }
    logActivity('Connexion admin', match.name);
    restartAdminIdleWatch();
    renderAll();
    return true;
  }

  function adminSignOut() {
    if (adminActive) logActivity('Déconnexion admin', adminName());
    adminActive = false;
    adminId = '';
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
    try { sessionStorage.removeItem(KEYS.adminSession); } catch (error) { /* ignore */ }
    /* Sans compte participant, quitter l'admin doit ramener à la page d'accueil. */
    if (currentUser()) {
      if (activeModule === 'admin') showModule('dashboard');
    } else {
      lockToGate(false);
    }
    renderAll();
  }

  function renderAdmin() {
    const nav = byId('nav-admin');
    if (nav) nav.hidden = !adminActive;
    const lock = byId('admin-lock');
    if (lock) lock.hidden = adminActive;
    const panel = byId('admin-panel');
    if (panel) panel.hidden = !adminActive;

    const list = getParticipants();
    const count = byId('admin-count');
    if (count) count.textContent = String(list.length);

    const timeoutNote = byId('admin-timeout-note');
    if (timeoutNote) {
      const minutes = Number(getPrefs().timeout) || 0;
      timeoutNote.textContent = minutes
        ? t('admin.timeout.note', { n: minutes })
        : t('admin.timeout.off');
    }

    const who = byId('admin-who');
    const profil = currentAdmin();
    if (who) {
      who.textContent = profil?.fonction
        ? t('admin.who.fonction', { name: adminName(), fonction: profil.fonction })
        : t('admin.who', { name: adminName() });
    }
    const selfLogin = byId('admin-self-login');
    if (selfLogin) selfLogin.textContent = currentAdmin()?.login || '—';

    const activityBody = byId('admin-activity');
    if (activityBody && adminActive) {
      const logs = readJSON(KEYS.activity, []);
      const entries = Array.isArray(logs) ? logs.slice().reverse().slice(0, 60) : [];
      activityBody.innerHTML = entries.length
        ? entries.map((entry) => {
          const when = new Date(entry.at);
          const date = Number.isNaN(when.getTime())
            ? '—'
            : when.toLocaleString(localeTag(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          return `<tr>
            <td>${escapeHtml(date)}</td>
            <td>${escapeHtml(entry.user || '—')}</td>
            <td><strong>${escapeHtml(entry.action || '—')}</strong></td>
            <td class="activity-detail">${escapeHtml(entry.detail || '—')}</td>
          </tr>`;
        }).join('')
        : `<tr><td colspan="4">${escapeHtml(t('admin.activity.empty'))}</td></tr>`;
    }

    if (!adminActive) return;
    renderAdminAccounts();
    renderAdminFilieres();
    renderAdminResults();
    renderAdminAbsences();
    renderAdminAlerts();
    renderAdminGrades();
    renderAdminClasses();
    renderAdminNotes();
    renderAdminQuiz();
    renderAdminsTable();
  }

  /* ---- Actions et rendu de l'espace administrateur ---- */

  function adminCodeError(status) {
    if (status === 'short') return t('admin.password.short');
    if (status === 'badName') return t('admin.people.badName');
    if (status === 'badLogin') return t('admin.people.badLogin');
    if (status === 'duplicateLogin') return t('admin.people.duplicateLogin');
    if (status === 'duplicateName') return t('admin.people.duplicateName');
    if (status === 'last') return t('admin.people.lastOne');
    return t('admin.missing');
  }

  const validAdminName = (value) => /^(?=.*\p{L})[\p{L}][\p{L}\s'’-]*$/u.test(String(value || '').trim());
  const validAdminLogin = (value) => /^[^\s]{3,60}$/.test(normalizeAdminLogin(value));

  /** Change le mot de passe d'un administrateur : 'ok', 'short' ou 'missing'. */
  async function setAdminPassword(targetId, value) {
    const clean = String(value || '');
    if (clean.length < ADMIN_PASSWORD_MIN) return 'short';
    const admins = getAdmins();
    const target = admins.find((admin) => admin.id === targetId);
    if (!target) return 'missing';
    await applyAdminPassword(target, clean);
    saveAdmins(admins);
    return 'ok';
  }

  /** Crée un administrateur : 'ok', 'badName', 'badLogin', 'duplicateLogin', 'duplicateName', 'short'. */
  async function addAdmin(name, login, password) {
    const cleanName = normalizeAdminName(name);
    if (!validAdminName(cleanName)) return 'badName';
    const cleanLogin = normalizeAdminLogin(login);
    if (!validAdminLogin(cleanLogin)) return 'badLogin';
    if (String(password || '').length < ADMIN_PASSWORD_MIN) return 'short';
    const admins = getAdmins();
    if (admins.some((admin) => normalizeAdminLogin(admin.login) === cleanLogin
      || normalizeAdminLogin(admin.name) === cleanLogin)) return 'duplicateLogin';
    if (admins.some((admin) => normalizeAdminName(admin.name).toLowerCase() === cleanName.toLowerCase()
      || normalizeAdminLogin(admin.login) === normalizeAdminLogin(cleanName)
      || normalizeAdminLogin(admin.name) === normalizeAdminLogin(cleanName))) return 'duplicateName';
    const record = {
      id: uid('admin'),
      name: cleanName,
      login: cleanLogin,
      createdAt: new Date().toISOString(),
      lastLoginAt: '',
    };
    await applyAdminPassword(record, password);
    admins.push(record);
    saveAdmins(admins);
    return 'ok';
  }

  /** Supprime un administrateur : 'ok', 'last' (dernier) ou 'missing'. */
  function removeAdmin(targetId) {
    const admins = getAdmins();
    if (admins.length <= 1) return 'last';
    const next = admins.filter((admin) => admin.id !== targetId);
    if (next.length === admins.length) return 'missing';
    const wasSelf = adminId === targetId;
    saveAdmins(next);
    if (wasSelf) adminSignOut();
    return 'ok';
  }

  function hiddenQuestionIds() {
    const stored = readJSON(KEYS.hiddenQuestions, []);
    return new Set(Array.isArray(stored) ? stored.map(String) : []);
  }

  function renderAdminAccounts() {
    const body = byId('admin-accounts');
    if (!body) return;
    const list = getParticipants();
    const count = byId('admin-count');
    if (count) count.textContent = String(list.length);
    body.innerHTML = list.length
      ? list.map((participant) => `
          <tr>
            <td>${escapeHtml(String(participant.number || '—'))}</td>
            <td>${escapeHtml(participant.name || '—')}</td>
            <td>${escapeHtml(participant.email || '—')}</td>
            <td>${escapeHtml(statutLabel(participant.statut) || '—')}</td>
            <td>${escapeHtml(niveauLabel(participant.niveau) || '—')}</td>
            <td>${escapeHtml(participant.filiere || '—')}</td>
            <td>${escapeHtml(participant.role === 'admin' ? t('admin.role.admin') : t('admin.role.student'))}</td>
            <td class="admin-actions">
              <button type="button" class="link-btn" data-admin-edit-account="${escapeHtml(participant.id)}">${escapeHtml(t('admin.edit'))}</button>
              <button type="button" class="link-btn is-danger" data-admin-delete-account="${escapeHtml(participant.id)}">${escapeHtml(t('admin.delete'))}</button>
            </td>
          </tr>`).join('')
      : `<tr><td colspan="8">${escapeHtml(t('admin.empty'))}</td></tr>`;
  }

  function renderAdminFilieres() {
    const body = byId('admin-filieres');
    if (!body) return;
    const groups = new Map();
    getParticipants().forEach((participant) => {
      const key = (participant.filiere || '').trim() || t('admin.filieres.none');
      if (!groups.has(key)) groups.set(key, { count: 0, statuts: new Set(), niveaux: new Set(), names: [] });
      const group = groups.get(key);
      group.count += 1;
      if (participant.statut) group.statuts.add(statutLabel(participant.statut));
      if (participant.niveau) group.niveaux.add(niveauLabel(participant.niveau));
      if (participant.name) group.names.push(participant.name);
    });
    const rows = Array.from(groups.entries()).sort((first, second) => second[1].count - first[1].count);
    body.innerHTML = rows.length
      ? rows.map(([filiere, group]) => `
          <tr>
            <td><strong>${escapeHtml(filiere)}</strong></td>
            <td>${group.count}</td>
            <td>${escapeHtml(Array.from(group.statuts).join(', ') || '—')}</td>
            <td>${escapeHtml(Array.from(group.niveaux).join(', ') || '—')}</td>
            <td class="admin-cell-wrap">${escapeHtml(group.names.join(', '))}</td>
          </tr>`).join('')
      : `<tr><td colspan="5">${escapeHtml(t('admin.filieres.empty'))}</td></tr>`;
  }

  function renderAdminResults() {
    const body = byId('admin-results');
    if (!body) return;
    const entries = getHistory().slice().reverse().slice(0, 80);
    body.innerHTML = entries.length
      ? entries.map((entry) => {
        const date = new Date(entry.date);
        const when = Number.isNaN(date.getTime())
          ? '—'
          : date.toLocaleString(localeTag(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        const id = escapeHtml(entry.id);
        return `<tr>
          <td>${escapeHtml(when)}</td>
          <td>${escapeHtml(entry.playerName || t('admin.results.unknown'))}</td>
          <td>${escapeHtml(entry.name || '—')}</td>
          <td><input class="admin-score" type="number" min="0" max="999" value="${Number(entry.correct) || 0}" data-result-correct="${id}" aria-label="${escapeHtml(t('admin.results.correct'))}" /></td>
          <td><input class="admin-score" type="number" min="1" max="999" value="${Number(entry.total) || 0}" data-result-total="${id}" aria-label="${escapeHtml(t('admin.results.total'))}" /></td>
          <td>${Number(entry.percentage) || 0} %</td>
          <td class="admin-actions">
            <button type="button" class="link-btn" data-result-save="${id}">${escapeHtml(t('admin.results.save'))}</button>
            <button type="button" class="link-btn is-danger" data-result-delete="${id}">${escapeHtml(t('admin.results.delete'))}</button>
          </td>
        </tr>`;
      }).join('')
      : `<tr><td colspan="7">${escapeHtml(t('admin.results.empty'))}</td></tr>`;
  }

  function renderAdminAbsences() {
    const body = byId('admin-absences');
    if (!body) return;
    const list = (window.BQ_CLASSES?.absences?.() || []).slice().sort((first, second) =>
      String(`${second.date}${second.time}`).localeCompare(String(`${first.date}${first.time}`))
      || String(second.markedAt).localeCompare(String(first.markedAt)));
    const count = byId('admin-absences-count');
    if (count) count.textContent = String(list.length);
    body.innerHTML = list.length
      ? list.map((entry) => `
          <tr>
            <td><strong>${escapeHtml(entry.studentName || '—')}</strong></td>
            <td>${escapeHtml(entry.className || '—')}${entry.filiere ? ` · ${escapeHtml(entry.filiere)}` : ''}</td>
            <td>${escapeHtml(entry.module || '—')}</td>
            <td>${escapeHtml(entry.weekday || '—')}</td>
            <td>${escapeHtml(entry.date || '—')}</td>
            <td>${escapeHtml(entry.time || '—')}</td>
            <td>${escapeHtml(entry.markedByName || '—')}</td>
          </tr>`).join('')
      : `<tr><td colspan="7">${escapeHtml(t('admin.absences.empty'))}</td></tr>`;
  }

  function renderAdminAlerts() {
    const body = byId('admin-alerts');
    if (!body) return;
    const list = (window.BQ_CLASSES?.adminAlerts?.() || []).slice().reverse();
    const count = byId('admin-alerts-count');
    if (count) count.textContent = String(list.length);
    const typeLabel = (entry) => t(entry.type === 'examen' ? 'admin.type.examen' : entry.type === 'notes' ? 'admin.type.notes' : 'admin.type.devoir');
    const statusKeys = {
      'À traiter': 'admin.status.todo',
      'Devoir programmé': 'admin.status.devoirProgramme',
      'Examen programmé': 'admin.status.examenProgramme',
      'Devoir reporté': 'admin.status.devoirReporte',
      'Examen reporté': 'admin.status.examenReporte',
      'Notes envoyées': 'admin.status.notesEnvoyees',
    };
    const statusLabel = (value) => (statusKeys[value] ? t(statusKeys[value]) : (value || '—'));
    body.innerHTML = list.length
      ? list.map((entry) => `
          <tr>
            <td>${escapeHtml(formatDate(entry.at))}</td>
            <td><strong>${escapeHtml(typeLabel(entry))}</strong></td>
            <td>${escapeHtml(statusLabel(entry.status))}</td>
            <td>${escapeHtml(entry.className || '—')}</td>
            <td class="admin-cell-wrap">${escapeHtml(entry.module || entry.title || '—')}</td>
            <td>${escapeHtml(entry.date || '—')}${entry.time ? ` · ${escapeHtml(entry.time)}` : ''}</td>
            <td>${escapeHtml(entry.teacherName || '—')}</td>
          </tr>`).join('')
      : `<tr><td colspan="7">${escapeHtml(t('admin.alerts.empty'))}</td></tr>`;
  }

  function renderAdminGrades() {
    const body = byId('admin-grades');
    if (!body) return;
    const list = window.BQ_CLASSES?.allGrades?.() || [];
    const count = byId('admin-grades-count');
    if (count) count.textContent = String(list.length);
    body.innerHTML = list.length
      ? list.map((entry) => `
          <tr>
            <td>${escapeHtml(entry.className || '—')}${entry.filiere ? ` · ${escapeHtml(entry.filiere)}` : ''}</td>
            <td>${escapeHtml(entry.module || '—')}</td>
            <td><strong>${escapeHtml(entry.studentName || '—')}</strong></td>
            <td>${escapeHtml(String(Number(entry.value)))}/20</td>
            <td>${escapeHtml(entry.teacherName || entry.ownerName || '—')}</td>
            <td>${escapeHtml(formatDate(entry.sentAt))}</td>
          </tr>`).join('')
      : `<tr><td colspan="6">${escapeHtml(t('admin.grades.empty'))}</td></tr>`;
  }

  function renderAdminClasses() {
    const body = byId('admin-classes');
    if (!body) return;
    const list = window.BQ_CLASSES?.allClasses?.() || [];
    const count = byId('admin-classes-count');
    if (count) count.textContent = String(list.length);
    body.innerHTML = list.length
      ? list.map((entry) => `
          <tr>
            <td><strong>${escapeHtml(entry.name || '—')}</strong></td>
            <td>${escapeHtml(entry.ownerName || '—')}</td>
            <td>${escapeHtml(entry.filiere || '—')}</td>
            <td>${Number(entry.members) || 0}</td>
            <td>${Number(entry.schedule) || 0}</td>
            <td>${Number(entry.grades) || 0}</td>
          </tr>`).join('')
      : `<tr><td colspan="6">${escapeHtml(t('admin.classes.empty'))}</td></tr>`;
  }

  function renderAdminNotes() {
    const body = byId('admin-notes');
    if (!body) return;
    const all = readJSON(KEYS.notes, {});
    const users = getParticipants();
    const rows = [];
    if (all && typeof all === 'object') {
      Object.keys(all).forEach((ownerId) => {
        const notes = Array.isArray(all[ownerId]) ? all[ownerId] : [];
        const owner = users.find((participant) => participant.id === ownerId);
        notes.forEach((note) => rows.push({ ownerId, ownerName: owner ? owner.name : t('admin.contents.guest'), note }));
      });
    }
    body.innerHTML = rows.length
      ? rows.map(({ ownerId, ownerName, note }) => `
          <tr>
            <td>${escapeHtml(ownerName)}</td>
            <td>${escapeHtml(note.title || '—')}</td>
            <td>${escapeHtml(formatDate(note.updatedAt || note.createdAt))}</td>
            <td class="admin-actions">
              <button type="button" class="link-btn is-danger" data-note-owner="${escapeHtml(ownerId)}" data-note-delete="${escapeHtml(note.id)}">${escapeHtml(t('admin.contents.delete'))}</button>
            </td>
          </tr>`).join('')
      : `<tr><td colspan="4">${escapeHtml(t('admin.contents.notesEmpty'))}</td></tr>`;
  }

  function renderAdminQuiz() {
    const body = byId('admin-quiz');
    if (!body) return;
    const hidden = hiddenQuestionIds();
    body.innerHTML = quizQuestions.length
      ? quizQuestions.map((question, index) => {
        const key = `base-${index}`;
        const isHidden = hidden.has(key);
        const answer = Array.isArray(question.choices) ? (question.choices[question.answer] || '—') : '—';
        return `<tr>
          <td class="admin-cell-wrap">${escapeHtml(question.q)}</td>
          <td>${escapeHtml(question.subject || 'Informatique')}</td>
          <td>${escapeHtml(answer)}</td>
          <td>${isHidden ? escapeHtml(t('admin.contents.hidden')) : escapeHtml(t('admin.contents.visible'))}</td>
          <td class="admin-actions">
            <button type="button" class="link-btn${isHidden ? '' : ' is-danger'}" data-quiz-toggle="${key}">${isHidden ? escapeHtml(t('admin.contents.show')) : escapeHtml(t('admin.contents.hide'))}</button>
          </td>
        </tr>`;
      }).join('')
      : `<tr><td colspan="5">${escapeHtml(t('admin.contents.quizEmpty'))}</td></tr>`;
  }

  function renderAdminsTable() {
    const body = byId('admin-people');
    if (!body) return;
    const admins = getAdmins();
    const count = byId('admin-people-count');
    if (count) count.textContent = String(admins.length);
    if (!adminActive) { body.innerHTML = ''; return; }
    body.innerHTML = admins.map((admin) => {
      const last = admin.lastLoginAt ? new Date(admin.lastLoginAt) : null;
      const when = last && !Number.isNaN(last.getTime())
        ? last.toLocaleString(localeTag(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : t('admin.people.never');
      const isSelf = admin.id === adminId;
      return `<tr>
        <td><strong>${escapeHtml(admin.name)}</strong>${admin.fonction ? ` · ${escapeHtml(admin.fonction)}` : ''}${isSelf ? ` <span class="chip chip-indigo">${escapeHtml(t('admin.people.self'))}</span>` : ''}</td>
        <td>${escapeHtml(admin.login || '—')}</td>
        <td>${escapeHtml(when)}</td>
        <td class="admin-actions">
          <button type="button" class="link-btn" data-admin-edit="${escapeHtml(admin.id)}">${escapeHtml(t('admin.people.edit'))}</button>
          <button type="button" class="link-btn is-danger" data-admin-delete="${escapeHtml(admin.id)}"${admins.length <= 1 ? ' disabled' : ''}>${escapeHtml(t('admin.people.delete'))}</button>
        </td>
      </tr>`;
    }).join('');
  }

  function resetAdminPersonForm() {
    editingAdminId = '';
    const hidden = byId('admin-person-id');
    if (hidden) hidden.value = '';
    ['admin-person-name', 'admin-person-login', 'admin-person-code'].forEach((id) => {
      const input = byId(id);
      if (input) input.value = '';
    });
    const save = byId('admin-person-save');
    if (save) save.textContent = t('admin.people.add');
    const cancel = byId('admin-person-cancel');
    if (cancel) cancel.hidden = true;
    const message = byId('admin-person-message');
    if (message) { message.className = 'form-message'; message.textContent = ''; }
  }

  function fillAdminPersonForm(id) {
    const admin = getAdmins().find((item) => item.id === id);
    if (!admin) return;
    editingAdminId = admin.id;
    const hidden = byId('admin-person-id');
    if (hidden) hidden.value = admin.id;
    const name = byId('admin-person-name');
    if (name) name.value = admin.name;
    const login = byId('admin-person-login');
    if (login) login.value = admin.login || '';
    const code = byId('admin-person-code');
    if (code) code.value = '';
    const save = byId('admin-person-save');
    if (save) save.textContent = t('admin.people.save');
    const cancel = byId('admin-person-cancel');
    if (cancel) cancel.hidden = false;
    name?.focus();
  }

  function resetAccountForm() {
    editingAccountId = '';
    const hidden = byId('admin-acc-id');
    if (hidden) hidden.value = '';
    ['admin-acc-name', 'admin-acc-email', 'admin-acc-filiere', 'admin-acc-password'].forEach((id) => {
      const input = byId(id);
      if (input) input.value = '';
    });
    ['admin-acc-statut', 'admin-acc-niveau'].forEach((id) => {
      const select = byId(id);
      if (select) select.value = '';
    });
    const save = byId('admin-acc-save');
    if (save) save.textContent = t('admin.accounts.add');
    const cancel = byId('admin-acc-cancel');
    if (cancel) cancel.hidden = true;
    const message = byId('admin-acc-message');
    if (message) { message.className = 'form-message'; message.textContent = ''; }
    syncAccountFields();
  }

  /** Fiche compte admin : niveau et filière sont obligatoires pour tous les statuts. */
  function syncAccountFields() {
    const niveauField = byId('admin-acc-niveau')?.closest('.auth-field');
    if (niveauField) niveauField.hidden = false;
    const filiereField = byId('admin-acc-filiere')?.closest('.auth-field');
    if (filiereField) filiereField.hidden = false;
    const niveauSelect = byId('admin-acc-niveau');
    if (niveauSelect) niveauSelect.required = true;
    const filiereInput = byId('admin-acc-filiere');
    if (filiereInput) filiereInput.required = true;
  }

  function fillAccountForm(id) {
    const participant = getParticipants().find((item) => item.id === id);
    if (!participant) return;
    editingAccountId = participant.id;
    const hidden = byId('admin-acc-id');
    if (hidden) hidden.value = participant.id;
    const fields = {
      'admin-acc-name': participant.name || '',
      'admin-acc-email': participant.email || '',
      'admin-acc-filiere': participant.filiere || '',
      'admin-acc-password': '',
    };
    Object.keys(fields).forEach((key) => {
      const input = byId(key);
      if (input) input.value = fields[key];
    });
    const statut = byId('admin-acc-statut');
    if (statut) statut.value = statutIds().includes(participant.statut) ? participant.statut : '';
    const niveau = byId('admin-acc-niveau');
    if (niveau) niveau.value = niveauIds().includes(participant.niveau) ? participant.niveau : '';
    const save = byId('admin-acc-save');
    if (save) save.textContent = t('admin.accounts.save');
    const cancel = byId('admin-acc-cancel');
    if (cancel) cancel.hidden = false;
    const message = byId('admin-acc-message');
    if (message) { message.className = 'form-message'; message.textContent = ''; }
    byId('admin-account-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    syncAccountFields();
  }

  /** Supprime un compte et toutes ses données locales (scores, fiches, cartes, cours, TD). */
  function removeParticipant(id) {
    const target = getParticipants().find((participant) => participant.id === id);
    if (!target) return false;
    writeJSON(KEYS.participants, getParticipants().filter((participant) => participant.id !== id));
    writeJSON(KEYS.history, getHistory().filter((item) => item.participantId !== id));
    [KEYS.notes, KEYS.cards, KEYS.srs, KEYS.questionStats, KEYS.flags].forEach((key) => {
      const all = readJSON(key, {});
      if (all && typeof all === 'object' && Object.prototype.hasOwnProperty.call(all, id)) {
        delete all[id];
        writeJSON(key, all);
      }
    });
    [KEYS.activePdf, KEYS.filiere, KEYS.niveau, KEYS.statut].forEach((key) => {
      const all = readJSON(key, {});
      if (all && typeof all === 'object' && Object.prototype.hasOwnProperty.call(all, id)) {
        delete all[id];
        writeJSON(key, all);
      }
    });
    saveTimerSessions(getTimerSessions().filter((session) => session.userId !== id));
    purgeOwnerFiles(id);
    if (sessionUserId === id) {
      setSession(null);
      lockToGate(true);
    }
    logActivity('Compte supprimé', `${target.name} · participant n°${target.number || '—'}`);
    renderAll();
    return true;
  }

  function wireAdmin() {
    const signIn = (nameId, inputId, messageId) => {
      const nameInput = byId(nameId);
      const input = byId(inputId);
      const message = byId(messageId);
      if (!input) return;
      const submit = async () => {
        if (await adminSignIn(nameInput?.value || '', input.value)) {
          input.value = '';
          if (nameInput) nameInput.value = '';
          if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.ok'); }
          toast(t('admin.ok'), 'success');
          showModule('admin');
        } else if (message) {
          message.className = 'form-message is-error';
          message.textContent = t('admin.badCredentials');
          (nameInput || input).focus();
        }
      };
      [input, nameInput].forEach((field) => field?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); submit(); }
      }));
      return submit;
    };

    const submitLock = signIn('admin-code-name', 'admin-code', 'admin-message');
    byId('admin-login')?.addEventListener('click', () => submitLock?.());
    const submitQuick = signIn('admin-code-quick-name', 'admin-code-quick', 'admin-quick-message');
    byId('admin-quick-login')?.addEventListener('click', () => submitQuick?.());

    byId('admin-code-save')?.addEventListener('click', async () => {
      const admin = currentAdmin();
      const input = byId('admin-code-new');
      const confirm = byId('admin-code-confirm');
      const message = byId('admin-key-message');
      const fail = (text) => {
        if (message) { message.className = 'form-message is-error'; message.textContent = text; }
      };
      if (!admin) return fail(t('admin.missing'));
      if ((confirm?.value || '') !== (input?.value || '')) return fail(t('admin.password.mismatch'));
      const status = await setAdminPassword(admin.id, input?.value || '');
      if (status !== 'ok') return fail(adminCodeError(status));
      if (input) input.value = '';
      if (confirm) confirm.value = '';
      if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.password.saved'); }
      logActivity('Mot de passe admin modifié', admin.name);
      toast(t('admin.password.saved'), 'success');
      renderAll();
    });

    byId('admin-logout')?.addEventListener('click', () => {
      adminSignOut();
      toast(t('admin.logout.done'));
    });

    byId('admin-activity-clear')?.addEventListener('click', () => {
      if (!window.confirm(t('admin.activity.confirm'))) return;
      writeJSON(KEYS.activity, []);
      logActivity('Journal effacé', '');
      renderAdmin();
      toast(t('admin.activity.cleared'), 'success');
    });

    byId('admin-export')?.addEventListener('click', () => {
      downloadBackup(true);
      const message = byId('admin-backup-message');
      if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.backup.exported'); }
    });

    byId('admin-import')?.addEventListener('click', () => byId('admin-import-file')?.click());
    byId('admin-import-file')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) restoreBackup(file, true);
      event.target.value = '';
    });

    /* --- Gestion des administrateurs --- */
    byId('admin-person-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const message = byId('admin-person-message');
      const name = (byId('admin-person-name')?.value || '').trim();
      const login = normalizeAdminLogin(byId('admin-person-login')?.value || '');
      const password = byId('admin-person-code')?.value || '';
      const fail = (text, focusId) => {
        if (message) { message.className = 'form-message is-error'; message.textContent = text; }
        byId(focusId || 'admin-person-name')?.focus();
      };

      if (editingAdminId) {
        const admins = getAdmins();
        const target = admins.find((admin) => admin.id === editingAdminId);
        if (!target) return fail(t('admin.missing'));
        if (!validAdminName(name)) return fail(t('admin.people.badName'));
        if (!validAdminLogin(login)) return fail(t('admin.people.badLogin'), 'admin-person-login');
        if (admins.some((admin) => admin.id !== target.id
          && (normalizeAdminName(admin.name).toLowerCase() === name.toLowerCase()
            || normalizeAdminLogin(admin.login) === normalizeAdminLogin(name)
            || normalizeAdminLogin(admin.name) === normalizeAdminLogin(name)))) {
          return fail(t('admin.people.duplicateName'));
        }
        if (admins.some((admin) => admin.id !== target.id
          && (normalizeAdminLogin(admin.login) === login || normalizeAdminLogin(admin.name) === login))) {
          return fail(t('admin.people.duplicateLogin'), 'admin-person-login');
        }
        target.name = name.slice(0, 60);
        target.login = login;
        saveAdmins(admins);
        if (password) {
          const status = await setAdminPassword(target.id, password);
          if (status !== 'ok') return fail(adminCodeError(status), 'admin-person-code');
        }
        logActivity('Admin modifié', target.name);
        resetAdminPersonForm();
        renderAll();
        if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.people.saved'); }
        toast(t('admin.people.saved'), 'success');
        return;
      }

      const status = await addAdmin(name, login, password);
      if (status !== 'ok') return fail(adminCodeError(status));
      logActivity('Admin ajouté', name);
      resetAdminPersonForm();
      renderAll();
      if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.people.added'); }
      toast(t('admin.people.added'), 'success');
    });

    byId('admin-person-cancel')?.addEventListener('click', resetAdminPersonForm);

    byId('admin-people')?.addEventListener('click', (event) => {
      const edit = event.target.closest('[data-admin-edit]');
      if (edit) { fillAdminPersonForm(edit.dataset.adminEdit); return; }
      const remove = event.target.closest('[data-admin-delete]');
      if (!remove) return;
      if (!window.confirm(t('admin.people.confirm'))) return;
      const status = removeAdmin(remove.dataset.adminDelete);
      if (status !== 'ok') { toast(adminCodeError(status), 'error'); return; }
      logActivity('Admin supprimé', '');
      renderAll();
      toast(t('admin.people.deleted'), 'success');
    });

    /* --- CRUD des comptes --- */
    byId('admin-acc-statut')?.addEventListener('change', syncAccountFields);
    byId('admin-account-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const message = byId('admin-acc-message');
      const fail = (text, focusId) => {
        if (message) { message.className = 'form-message is-error'; message.textContent = text; }
        if (focusId) byId(focusId)?.focus();
      };

      const name = (byId('admin-acc-name')?.value || '').trim();
      const email = (byId('admin-acc-email')?.value || '').trim().toLowerCase();
      const statut = statutIds().includes(byId('admin-acc-statut')?.value) ? byId('admin-acc-statut').value : '';
      const niveau = niveauIds().includes(byId('admin-acc-niveau')?.value) ? byId('admin-acc-niveau').value : '';
      const filiere = (byId('admin-acc-filiere')?.value || '').trim().slice(0, 60);
      const password = byId('admin-acc-password')?.value || '';

      if (!/^(?=.*\p{L})[\p{L}][\p{L}\s'’-]*$/u.test(name)) return fail(t('quiz.err.name'), 'admin-acc-name');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(t('quiz.err.email'), 'admin-acc-email');
      if (!statut) return fail(t('statut.required'), 'admin-acc-statut');
      if (!niveau) return fail(t('niveau.required'), 'admin-acc-niveau');
      if (!filiere) return fail(t('filiere.required'), 'admin-acc-filiere');

      const participants = getParticipants();
      if (participants.some((participant) => participant.email === email && participant.id !== editingAccountId)) {
        return fail(t('admin.accounts.emailTaken'), 'admin-acc-email');
      }

      if (editingAccountId) {
        const target = participants.find((participant) => participant.id === editingAccountId);
        if (!target) return fail(t('admin.missing'));
        if (password && password.length < 6) return fail(t('admin.accounts.badPassword'), 'admin-acc-password');
        target.name = name;
        target.email = email;
        target.statut = statut;
        target.niveau = niveau;
        target.filiere = filiere;
        if (password) target.password = encodePassword(password);
        writeJSON(KEYS.participants, participants);
        if (sessionUserId === target.id) setSession({ ...target });
        logActivity('Compte modifié', name);
        resetAccountForm();
        renderAll();
        if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.accounts.saved'); }
        toast(t('admin.accounts.saved'), 'success');
        return;
      }

      if (password.length < 6) return fail(t('admin.accounts.badPassword'), 'admin-acc-password');
      const account = makeParticipant({ name, email, filiere, statut, niveau, password }, participants);
      participants.push(account);
      writeJSON(KEYS.participants, participants);
      logActivity('Compte créé', `${name} · participant n°${account.number}`);
      resetAccountForm();
      renderAll();
      if (message) { message.className = 'form-message is-success'; message.textContent = t('admin.accounts.saved'); }
      toast(t('admin.accounts.saved'), 'success');
    });

    byId('admin-acc-cancel')?.addEventListener('click', resetAccountForm);

    byId('admin-accounts')?.addEventListener('click', (event) => {
      const edit = event.target.closest('[data-admin-edit-account]');
      if (edit) { fillAccountForm(edit.dataset.adminEditAccount); return; }
      const remove = event.target.closest('[data-admin-delete-account]');
      if (!remove) return;
      if (!window.confirm(t('admin.accounts.confirm'))) return;
      if (removeParticipant(remove.dataset.adminDeleteAccount)) toast(t('admin.accounts.deleted'), 'success');
    });

    /* --- Résultats et scores --- */
    byId('admin-results')?.addEventListener('click', (event) => {
      const save = event.target.closest('[data-result-save]');
      if (save) {
        const id = save.dataset.resultSave;
        const history = getHistory();
        const entry = history.find((item) => item.id === id);
        if (!entry) return;
        const correctInput = document.querySelector(`[data-result-correct="${CSS.escape(id)}"]`);
        const totalInput = document.querySelector(`[data-result-total="${CSS.escape(id)}"]`);
        const total = Math.max(1, Math.min(999, Number(totalInput?.value) || Number(entry.total) || 1));
        const correct = Math.max(0, Math.min(total, Number(correctInput?.value) || 0));
        entry.total = total;
        entry.correct = correct;
        entry.wrong = total - correct;
        entry.percentage = Math.round((correct / total) * 100);
        writeJSON(KEYS.history, history);
        logActivity('Score modifié', `${entry.playerName || '—'} · ${entry.percentage} %`);
        renderAll();
        toast(t('admin.results.saved'), 'success');
        return;
      }
      const remove = event.target.closest('[data-result-delete]');
      if (!remove) return;
      if (!window.confirm(t('admin.results.confirm'))) return;
      writeJSON(KEYS.history, getHistory().filter((item) => item.id !== remove.dataset.resultDelete));
      logActivity('Résultat supprimé', '');
      renderAll();
      toast(t('admin.results.deleted'), 'success');
    });

    /* --- Contenus : fiches et banque de quiz --- */
    byId('admin-notes')?.addEventListener('click', (event) => {
      const remove = event.target.closest('[data-note-delete]');
      if (!remove) return;
      if (!window.confirm(t('notes.confirm'))) return;
      const all = readJSON(KEYS.notes, {});
      const owner = remove.dataset.noteOwner;
      if (Array.isArray(all[owner])) {
        all[owner] = all[owner].filter((note) => note.id !== remove.dataset.noteDelete);
        writeJSON(KEYS.notes, all);
      }
      logActivity('Fiche supprimée', owner);
      renderAll();
      toast(t('admin.contents.noteDeleted'), 'success');
    });

    byId('admin-quiz')?.addEventListener('click', (event) => {
      const toggle = event.target.closest('[data-quiz-toggle]');
      if (!toggle) return;
      const key = toggle.dataset.quizToggle;
      const hidden = hiddenQuestionIds();
      if (hidden.has(key)) hidden.delete(key); else hidden.add(key);
      writeJSON(KEYS.hiddenQuestions, Array.from(hidden));
      logActivity('Quiz modifié', hidden.has(key) ? 'Question masquée' : 'Question rétablie');
      renderAll();
      renderQuizSources();
      toast(t('admin.contents.saved'), 'success');
    });

    byId('admin-quiz-restore')?.addEventListener('click', () => {
      writeJSON(KEYS.hiddenQuestions, []);
      logActivity('Quiz rétabli', 'Toutes les questions sont actives');
      renderAll();
      renderQuizSources();
      toast(t('admin.contents.restored'), 'success');
    });
  }

  /* ---------------------------------------------------------------
     8. Conversion & calcul
     --------------------------------------------------------------- */
  const BASE_NAMES = { 2: 'binaire', 8: 'octale', 10: 'décimale', 16: 'hexadécimale' };

  function baseDigits(base) {
    if (base === 2) return /[01]/;
    if (base === 8) return /[0-7]/;
    if (base === 10) return /[0-9]/;
    return /[0-9a-fA-F]/;
  }

  function parseBase(text, base) {
    const clean = String(text).trim().replace(/\s+/g, '').replace(/^0[bxo]/i, '');
    if (!clean) return { error: 'empty' };
    const sign = clean.startsWith('-') ? -1 : 1;
    const digits = clean.replace(/^[-+]/, '');
    if (!digits) return { error: 'invalid' };
    const allowed = baseDigits(base);
    for (const character of digits) {
      if (!allowed.test(character)) return { error: 'invalid' };
    }
    const value = sign * parseInt(digits, base);
    if (!Number.isFinite(value)) return { error: 'invalid' };
    return { value, text: digits };
  }

  const toBase = (value, base) => Math.trunc(value).toString(base).toUpperCase();

  function wireConverter() {
    const numberInput = byId('conversion-number');
    const baseSelect = byId('conversion-base');
    const message = byId('conversion-result');
    const cells = {
      2: byId('conversion-binary'),
      8: byId('conversion-octal'),
      10: byId('conversion-decimal'),
      16: byId('conversion-hexadecimal'),
    };

    const clearCells = () => Object.values(cells).forEach((cell) => { if (cell) cell.textContent = '-'; });

    function convert(announce) {
      if (!numberInput || !baseSelect) return;
      const base = Number(baseSelect.value);
      const raw = numberInput.value;

      if (!raw.trim()) {
        clearCells();
        if (announce && message) {
          message.className = 'form-message is-error';
          message.textContent = t('convert.err.empty');
        }
        return;
      }

      const parsed = parseBase(raw, base);
      if (parsed.error) {
        clearCells();
        if (message) {
          message.className = 'form-message is-error';
          message.textContent = `Nombre invalide en base ${base}.`;
        }
        return;
      }

      Object.entries(cells).forEach(([targetBase, cell]) => {
        if (cell) cell.textContent = toBase(parsed.value, Number(targetBase));
      });
      if (message) {
        message.className = 'form-message is-success';
        message.textContent = `${parsed.text} (base ${base})`;
      }
    }

    byId('converter-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      convert(true);
    });
    numberInput?.addEventListener('input', () => convert(false));
    baseSelect?.addEventListener('change', () => convert(false));

    const calcBase = byId('calculation-base');
    const operation = byId('calculation-operation');
    const firstInput = byId('first-number');
    const secondInput = byId('second-number');
    const preview = byId('operation-preview');
    const equation = byId('calculation-equation');
    const explanation = byId('calculation-explanation');
    const calcMessage = $('#calculation-result .form-message');

    operation?.addEventListener('change', () => {
      if (preview) {
        preview.textContent = { '*': '×', '/': '÷', '-': '−' }[operation.value] || operation.value;
      }
    });

    byId('calculation-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const base = Number(calcBase?.value || 10);
      const first = parseBase(firstInput?.value || '', base);
      const second = parseBase(secondInput?.value || '', base);
      const symbol = operation?.value || '+';

      if (first.error || second.error) {
        if (calcMessage) {
          calcMessage.className = 'form-message is-error';
          calcMessage.textContent = `Saisis deux nombres valides en base ${base}.`;
        }
        return;
      }
      if (symbol === '/' && second.value === 0) {
        if (calcMessage) {
          calcMessage.className = 'form-message is-error';
          calcMessage.textContent = t('calc.err.zero');
        }
        return;
      }

      let answer;
      if (symbol === '+') answer = first.value + second.value;
      if (symbol === '-') answer = first.value - second.value;
      if (symbol === '*') answer = first.value * second.value;
      if (symbol === '/') answer = first.value / second.value;

      if (!Number.isFinite(answer) || Math.abs(answer) > Number.MAX_SAFE_INTEGER) {
        if (calcMessage) {
          calcMessage.className = 'form-message is-error';
          calcMessage.textContent = t('calc.err.big');
        }
        return;
      }

      const sign = { '*': '×', '/': '÷', '-': '−', '+': '+' }[symbol];
      const resultText = Number.isInteger(answer) ? toBase(answer, base) : answer.toString(base).toUpperCase();

      if (calcMessage) {
        calcMessage.className = 'form-message is-success';
        calcMessage.textContent = `Base ${base} (${BASE_NAMES[base]})`;
      }
      if (equation) equation.textContent = `${first.text} ${sign} ${second.text} = ${resultText}`;
      if (explanation) explanation.textContent = `En décimal : ${first.value} ${sign} ${second.value} = ${answer}`;
    });
  }

  /* ---- Outils contextuels : formules du fichier choisi pour la révision ---- */
  const FORMULAS = (window.BQ_INDEXER && window.BQ_INDEXER.FORMULAS) || {};
  let formulaId = '';

  const deaccent = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  /** Repère les formules dont les notions apparaissent réellement dans un cours. */
  function detectFormulaIds(record, subject) {
    const haystack = deaccent(`${record?.name || ''} ${record?.subject || ''} ${record?.text || ''} ${(record?.notions || []).join(' ')}`);
    const lists = subject && FORMULAS[subject] ? [FORMULAS[subject]] : Object.values(FORMULAS);
    const ids = [];
    lists.flat().forEach((definition) => {
      if (definition && definition.tags && definition.tags.some((tag) => haystack.includes(tag))) ids.push(definition.id);
    });
    return Array.from(new Set(ids));
  }

  /** Le profil est-il lié à l'informatique (filière, formation ou niveau) ? */
  function isInformaticsProfile() {
    const haystack = deaccent(`${getFiliere()} ${getStatut()} ${getNiveau()}`);
    return /informatique|developpement|web|reseau|numerique|programmation|data|cyber/.test(haystack);
  }

  /** Formules réellement présentes dans le fichier choisi (aucun repli génerique). */
  function fileFormulas(record) {
    if (!record) return [];
    const subject = FORMULAS[record.subject] ? record.subject : '';
    const pool = subject ? FORMULAS[subject] : Object.values(FORMULAS).flat();
    const ids = new Set([
      ...(Array.isArray(record.formulaIds) ? record.formulaIds : []),
      ...detectFormulaIds(record, subject),
    ]);
    return pool.filter((definition) => definition && ids.has(definition.id));
  }

  const formulaList = () => fileFormulas(activePdf());

  const formatFormula = (value) => Number(value).toLocaleString(localeTag(), { maximumFractionDigits: 3 });

  function renderFormulaFields(definition) {
    const box = byId('formula-fields');
    if (!box) return;
    if (!definition) {
      box.innerHTML = '';
      box.dataset.formula = '';
      return;
    }
    if (box.dataset.formula === definition.id) return;
    box.dataset.formula = definition.id;
    box.innerHTML = definition.fields.map((field) => `
      <div class="field">
        <label for="formula-field-${escapeHtml(field.id)}">${escapeHtml(field.label)}${field.unit ? ` (${escapeHtml(field.unit)})` : ''}</label>
        <input id="formula-field-${escapeHtml(field.id)}" type="number" step="any" inputmode="decimal" data-formula-field="${escapeHtml(field.id)}" placeholder="0" autocomplete="off" />
      </div>`).join('');
  }

  function currentFormula() {
    return formulaList().find((definition) => definition.id === formulaId) || null;
  }

  function computeFormula() {
    const definition = currentFormula();
    const box = byId('formula-fields');
    const expression = byId('formula-expression');
    const value = byId('formula-value');
    const steps = byId('formula-steps');
    const note = byId('formula-note');
    const mode = byId('formula-mode');
    if (!box || !expression || !value || !steps || !note || !mode) return;

    const statut = getStatut();
    const modes = { eleve: 'formula.mode.eleve', etudiant: 'formula.mode.etudiant', prof: 'formula.mode.prof' };
    mode.textContent = t(modes[statut] || 'formula.mode.none');

    if (!definition) {
      expression.textContent = '';
      value.textContent = '—';
      steps.textContent = '';
      note.textContent = '';
      return;
    }

    expression.textContent = definition.expression;
    const values = {};
    let complete = true;
    $$('[data-formula-field]', box).forEach((input) => {
      const raw = input.value.trim();
      const number = Number(raw);
      if (raw === '' || !Number.isFinite(number)) { complete = false; return; }
      values[input.dataset.formulaField] = number;
    });

    if (!complete) {
      value.textContent = '—';
      steps.textContent = t('formula.wait');
      note.textContent = '';
      return;
    }

    const result = definition.compute(values);
    if (!result || !Number.isFinite(result.value)) {
      value.textContent = '—';
      steps.textContent = t('formula.invalid');
      note.textContent = '';
      return;
    }

    value.textContent = `${formatFormula(result.value)}${result.unit ? ` ${result.unit}` : ''}`;
    const detailed = statut === 'etudiant' || statut === 'prof';
    steps.textContent = detailed ? (result.steps || []).join(' · ') : '';
    note.textContent = statut === 'prof' ? (result.note || '') : '';
  }

  function renderFormulaSource(definition) {
    const source = byId('formula-source');
    const active = activePdf();
    if (!source || !active || !definition) return;
    source.textContent = t('formula.source.pdf', {
      name: active.name,
      subject: active.subject || t('pdf.noSubject'),
    });
  }

  /** Remplit le bloc Formules avec les formules trouvées dans le fichier actif. */
  function renderFormulaTools() {
    const formulaSelect = byId('formula-select');
    const subjectSelect = byId('formula-subject');
    const active = activePdf();
    const list = fileFormulas(active);
    if (!formulaSelect || !active || !list.length) return;

    const subject = active.subject || t('pdf.noSubject');
    if (subjectSelect) {
      subjectSelect.innerHTML = `<option value="">${escapeHtml(subject)}</option>`;
      subjectSelect.disabled = true;
    }
    if (!list.some((definition) => definition.id === formulaId)) formulaId = list[0].id;
    formulaSelect.innerHTML = list
      .map((definition) => `<option value="${escapeHtml(definition.id)}">${escapeHtml(definition.label)}</option>`)
      .join('');
    formulaSelect.value = formulaId;
    formulaSelect.disabled = list.length < 2;

    const definition = currentFormula();
    renderFormulaFields(definition);
    renderFormulaSource(definition);
    computeFormula();
  }

  /**
   * Affichage par profil : le convertisseur de bases reste aux profils
   * informatiques ; les autres voient les formules du fichier choisi (s'il en
   * contient) à côté de la calculatrice.
   */
  function renderConvertTools() {
    const info = isInformaticsProfile();
    const formulas = info ? [] : fileFormulas(activePdf());
    const converter = byId('converter-form');
    const formulaBox = byId('formula-tools');
    const badge = byId('convert-profile-badge');
    const text = byId('convert-profile-text');
    const chip = byId('formula-profile-chip');
    const lead = byId('convert-lead');
    const kicker = byId('convert-kicker');

    if (converter) converter.hidden = !info;
    if (formulaBox) formulaBox.hidden = formulas.length === 0;
    if (badge) badge.textContent = info ? t('convert.profile.info.badge') : t('convert.profile.other.badge');
    if (text) text.textContent = info ? t('convert.profile.info') : t('convert.profile.other');
    if (lead) lead.textContent = info ? t('convert.lead') : t('formula.lead');
    if (kicker) kicker.textContent = info ? t('convert.kicker') : t('formula.kicker');
    if (chip) chip.textContent = activePdf()?.subject || statutLabel(getStatut()) || t('source.noProfile');
    if (formulas.length) renderFormulaTools();
  }

  function wireFormulaTools() {
    byId('formula-select')?.addEventListener('change', (event) => {
      formulaId = event.target.value;
      renderFormulaTools();
    });
    const fields = byId('formula-fields');
    fields?.addEventListener('input', computeFormula);
    fields?.addEventListener('change', computeFormula);
  }

  /* ---------------------------------------------------------------
     9. Flashcards
     --------------------------------------------------------------- */
  const CATEGORY_LABELS = {
    all: 'flash.cat.all',
    algorithmique: 'flash.cat.algo',
    bases: 'flash.cat.bases',
    programmation: 'flash.cat.prog',
    web: 'flash.cat.web',
    structures: 'flash.cat.structures',
    pdf: 'flash.cat.pdf',
  };

  const cardState = {
    index: 0,
    list: [],
    understood: getUnderstoodCards(),
    review: new Set(),
  };

  const categoryLabel = (category) => t(CATEGORY_LABELS[category] || 'flash.cat.all');
  const cardKey = (card) => (card && card.key != null ? card.key : flashcardsData.indexOf(card));

  /* ---- Répétition espacée (courbe d'oubli personnelle) ---- */
  let flashMode = 'classic';

  const normalizeTyped = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  function typedAnswerMatches(typed, expected) {
    const answer = normalizeTyped(typed);
    const target = normalizeTyped(expected);
    if (!answer || !target) return false;
    if (answer === target) return true;
    if (answer.length >= 4 && target.includes(answer)) return true;
    const expectedWords = new Set(target.split(' ').filter((word) => word.length >= 3));
    const typedWords = answer.split(' ').filter((word) => word.length >= 3);
    if (!typedWords.length) return false;
    const hits = typedWords.filter((word) => expectedWords.has(word)).length;
    return hits / typedWords.length >= 0.5;
  }

  function getSrsMap() {
    const all = readJSON(KEYS.srs, {});
    const scope = currentUser()?.id || 'guest';
    return all && typeof all === 'object' && all[scope] && typeof all[scope] === 'object' ? all[scope] : {};
  }

  function saveSrsMap(map) {
    const all = readJSON(KEYS.srs, {});
    const next = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    next[currentUser()?.id || 'guest'] = map;
    writeJSON(KEYS.srs, next);
  }

  /** Intervalle suivant selon la confiance : 1 jour (difficile), puis courbe croissante. */
  function scheduleReview(key, confidence) {
    const map = getSrsMap();
    const previous = map[key] || {};
    const level = confidence === 'easy' ? 'easy' : confidence === 'hard' ? 'hard' : 'medium';
    const ease = clamp((Number(previous.ease) || 2.5) + (level === 'easy' ? 0.15 : level === 'medium' ? 0 : -0.2), 1.3, 3);
    const base = Number(previous.interval) || (level === 'easy' ? 4 : level === 'medium' ? 2 : 1);
    const interval = level === 'hard' ? 1 : Math.min(90, Math.max(1, Math.round(base * (level === 'easy' ? ease : 1.5))));
    const due = new Date();
    due.setDate(due.getDate() + interval);
    map[key] = {
      ease,
      interval,
      due: due.toISOString().slice(0, 10),
      reps: (Number(previous.reps) || 0) + 1,
      last: new Date().toISOString(),
      confidence: level,
    };
    saveSrsMap(map);
    return interval;
  }

  /** Cartes et questions de quiz dont la révision est due aujourd'hui. */
  function dueCards() {
    const map = getSrsMap();
    const today = todayKey();
    const dueKeys = (prefix) => new Set(Object.entries(map)
      .filter(([key, value]) => key.startsWith(prefix) && value && value.due && value.due <= today)
      .map(([key]) => key.slice(prefix.length)));

    const cards = allCards().filter((card) => dueKeys('card:').has(String(cardKey(card))));
    const quizKeys = dueKeys('quiz:');
    const quizCards = allQuizItems()
      .filter((question) => quizKeys.has(questionKey(question)))
      .map((question) => ({
        key: `quiz-review:${questionKey(question)}`,
        srsKey: `quiz:${questionKey(question)}`,
        reviewOnly: true,
        question: question.q,
        answer: question.choices[question.answer],
        explanation: question.explanation || '',
        example: '',
        takeaway: '',
        category: question.subject ? 'pdf' : 'programmation',
        subject: question.subject || 'Informatique',
        source: question.source || '',
      }));

    return [...cards, ...quizCards];
  }

  function renderSrsSummary() {
    const count = dueCards().length;
    const value = byId('srs-due-count');
    if (value) value.textContent = String(count);
    const label = byId('srs-due-label');
    if (label) label.textContent = t('srs.dueLabel');
    const button = byId('srs-review');
    if (button) button.disabled = count === 0;
  }

  function questionKey(question) {
    return question && question.key ? question.key : `static:${normalizeTyped(question?.q).slice(0, 60)}`;
  }

  function updateCardCounters() {
    const visible = new Set(allCards().map((card) => String(cardKey(card))));
    const understood = byId('understood-count');
    if (understood) understood.textContent = String(Array.from(cardState.understood).filter((key) => visible.has(String(key))).length);
    const review = byId('review-count');
    if (review) review.textContent = String(Array.from(cardState.review).filter((key) => visible.has(String(key))).length);
  }

  function renderFlashcard() {
    const card = cardState.list[cardState.index];
    if (!card) return;

    byId('flashcard-question-view')?.classList.remove('is-hidden');
    byId('flashcard-answer-view')?.classList.add('is-hidden');
    byId('flashcard-write')?.classList.toggle('is-hidden', flashMode !== 'write');
    const input = byId('flashcard-input');
    if (input) input.value = '';
    const inputMessage = byId('flashcard-input-message');
    if (inputMessage) { inputMessage.className = 'form-message'; inputMessage.textContent = ''; }
    const checkFeedback = byId('flashcard-check-feedback');
    if (checkFeedback) { checkFeedback.className = 'flashcard-check-feedback'; checkFeedback.textContent = ''; }
    const nextReview = byId('srs-next-review');
    if (nextReview) nextReview.textContent = '';
    $$('#flashcard-card [data-confidence]').forEach((button) => {
      button.disabled = false;
      button.classList.remove('is-selected');
    });

    const set = (id, value) => {
      const el = byId(id);
      if (el) el.textContent = value;
    };
    set('flashcard-number', `FLASHCARD ${pad2(cardState.index + 1)}`);
    set('flashcard-question', card.question);
    set('flashcard-category-badge', card.source
      ? `${card.subject || categoryLabel(card.category)} · ${card.source}`
      : (card.subject || categoryLabel(card.category)));
    set('flashcard-answer', card.answer);
    set('flashcard-explanation', card.explanation);
    set('flashcard-example', card.example);
    set('flashcard-takeaway', card.takeaway);
    renderFlashcardHint(cardState.list);
    const exampleSection = byId('flashcard-example')?.closest('.learning-section');
    if (exampleSection) exampleSection.hidden = !String(card.example || '').trim();
    const takeawaySection = byId('flashcard-takeaway')?.closest('.takeaway-section');
    if (takeawaySection) takeawaySection.hidden = !String(card.takeaway || '').trim();

    const percent = Math.round(((cardState.index + 1) / cardState.list.length) * 100);
    set('flashcard-progress-label', `${cardState.index + 1} / ${cardState.list.length}`);
    set('flashcard-progress-percent', `${percent} %`);
    const bar = byId('flashcard-progress-bar');
    if (bar) bar.style.width = `${percent}%`;
    byId('flashcard-progress-track')?.setAttribute('aria-valuenow', String(percent));

    const previous = byId('previous-card');
    if (previous) previous.disabled = cardState.index === 0;
    const next = byId('next-card');
    if (next) {
      next.textContent = cardState.index === cardState.list.length - 1 ? t('flash.reset') : t('flash.next');
    }
    updateCardCounters();
  }

  /** Fichier source sélectionné dans le module Flashcards. */
  function flashcardSourceId() {
    const select = byId('flashcard-source');
    return select && !select.disabled ? (select.value || 'all') : 'all';
  }

  /** Une carte appartient-elle au fichier sélectionné ? */
  function matchesSource(card) {
    const sourceId = flashcardSourceId();
    return sourceId === 'all' || sourceId === 'none'
      || card.pdfId === sourceId || card.source === sourceId;
  }

  /** Cartes que produirait la sélection courante, sans lancer la session. */
  function flashcardPreview() {
    const subject = byId('flashcard-subject')?.value || 'all';
    const category = byId('flashcard-category')?.value || 'all';
    return allCards().filter((card) => {
      const cardSubject = card.subject || 'Informatique';
      return (subject === 'all' || cardSubject === subject)
        && (category === 'all' || card.category === category)
        && matchesSource(card);
    });
  }

  /** Fichiers d'où proviennent les cartes, avec leur nombre de cartes. */
  function flashcardSources(cards) {
    const counts = new Map();
    cards.forEach((card) => {
      const name = card.source || t('flash.source.integrated');
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries());
  }

  /** Affiche noir sur blanc les fichiers utilisés par la sélection. */
  function renderFlashcardHint(cards) {
    const list = Array.isArray(cards) ? cards : [];
    const text = list.length
      ? `${t('flash.sources')} : ${flashcardSources(list)
        .map(([name, count]) => `${name} (${count} carte${count > 1 ? 's' : ''})`)
        .join(' · ')}`
      : '';
    ['flashcard-sources', 'flashcard-study-sources'].forEach((id) => {
      const el = byId(id);
      if (el) el.textContent = text;
    });
  }

  /** Titre de la session : matière, catégorie et fichier réellement utilisés. */
  function flashcardDeckLabel(subjectName, category) {
    const sourceId = flashcardSourceId();
    const record = sourceId !== 'all' && sourceId !== 'none'
      ? contentPdfs().find((item) => item.id === sourceId)
      : null;
    const parts = [subjectName];
    if (category && category !== 'all') parts.push(categoryLabel(category));
    if (record) parts.push(record.name);
    return parts.join(' · ');
  }

  /** Catégories réellement présentes dans le contenu, avec leur volume. */
  function renderFlashcardCategories() {
    const select = byId('flashcard-category');
    if (!select) return;
    const previous = select.value || 'all';
    const cards = allCards();
    const counts = new Map();
    cards.forEach((card) => {
      const key = card.category || 'all';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const order = ['all', 'algorithmique', 'bases', 'programmation', 'web', 'structures', 'pdf'];
    select.innerHTML = order
      .filter((key) => key === 'all' || counts.get(key))
      .map((key) => {
        const total = key === 'all' ? cards.length : counts.get(key);
        return `<option value="${key}">${escapeHtml(`${t(CATEGORY_LABELS[key])} (${total})`)}</option>`;
      })
      .join('');
    select.value = order.includes(previous) && (previous === 'all' || counts.get(previous)) ? previous : 'all';
  }

  /** Sélecteur des fichiers PDF qui alimentent réellement les flashcards. */
  function renderFlashcardSources() {
    const select = byId('flashcard-source');
    if (!select) return;
    const previous = select.value || 'all';
    const cards = allCards();
    const records = pdfCentric() ? contentPdfs() : [];
    if (!records.length) {
      select.innerHTML = `<option value="none">${escapeHtml(t('flash.source.none'))}</option>`;
      select.disabled = true;
      return;
    }
    const counts = new Map();
    cards.forEach((card) => {
      if (card.pdfId) counts.set(card.pdfId, (counts.get(card.pdfId) || 0) + 1);
    });
    select.disabled = false;
    select.innerHTML = `<option value="all">${escapeHtml(t('flash.source.all'))} (${cards.length})</option>`
      + records.map((record) => `<option value="${escapeHtml(record.id)}">${escapeHtml(`${record.name} (${counts.get(record.id) || 0})`)}</option>`).join('');
    select.value = previous === 'all' || records.some((record) => record.id === previous) ? previous : 'all';
  }

  function startFlashcards(override) {
    const subject = byId('flashcard-subject')?.value || 'all';
    const category = byId('flashcard-category')?.value || 'all';
    const cards = allCards();
    cardState.list = Array.isArray(override) && override.length
      ? override.slice()
      : cards.filter((card) => {
        const cardSubject = card.subject || 'Informatique';
        return (subject === 'all' || cardSubject === subject)
          && matchesSource(card)
          && (category === 'all' || card.category === category);
      });
    const empty = byId('flashcards-empty');
    if (!cardState.list.length) {
      byId('flashcards-study')?.classList.add('is-hidden');
      byId('flashcards-intro')?.classList.remove('is-hidden');
      if (empty) {
        empty.hidden = false;
        empty.textContent = t(pdfCentric() ? 'flash.empty.pdf' : 'flash.empty');
      }
      toast(t(pdfCentric() ? 'flash.empty.pdf' : 'flash.empty'), 'info');
      return;
    }
    if (empty) empty.hidden = true;
    cardState.index = 0;
    cardState.review.clear();
    cardState.understood = getUnderstoodCards();

    const label = byId('flashcard-category-label');
    if (label) {
      if (Array.isArray(override) && override.length) {
        label.textContent = t('srs.reviewLabel', { n: override.length });
      } else {
        const subjectName = subject === 'all' ? t(pdfCentric() ? 'source.allPdf' : 'source.all') : subject;
        label.textContent = flashcardDeckLabel(subjectName, category);
      }
    }
    byId('flashcards-intro')?.classList.add('is-hidden');
    byId('flashcards-study')?.classList.remove('is-hidden');
    renderFlashcard();
  }

  function revealCard() {
    byId('flashcard-question-view')?.classList.add('is-hidden');
    byId('flashcard-answer-view')?.classList.remove('is-hidden');
  }

  function moveCard(step) {
    const length = cardState.list.length;
    if (!length) return;
    cardState.index = (cardState.index + step + length) % length;
    renderFlashcard();
  }

  function checkWrittenAnswer() {
    const card = cardState.list[cardState.index];
    const input = byId('flashcard-input');
    const message = byId('flashcard-input-message');
    if (!card || !input) return;
    const typed = input.value.trim();
    if (!typed) {
      if (message) {
        message.className = 'form-message is-error';
        message.textContent = t('flash.write.empty');
      }
      input.focus();
      return;
    }
    const correct = typedAnswerMatches(typed, card.answer);
    revealCard();
    const feedback = byId('flashcard-check-feedback');
    if (feedback) {
      feedback.className = `flashcard-check-feedback ${correct ? 'is-correct' : 'is-wrong'}`;
      feedback.textContent = correct ? t('flash.write.ok') : t('flash.write.ko');
    }
  }

  function markCard(confidence = 'medium') {
    const card = cardState.list[cardState.index];
    if (!card) return;
    const key = cardKey(card);
    if (!card.reviewOnly) {
      const understood = confidence !== 'hard';
      if (understood) {
        cardState.understood.add(key);
        cardState.review.delete(key);
      } else {
        cardState.review.add(key);
        cardState.understood.delete(key);
      }
      saveUnderstoodCards(cardState.understood);
    }
    const days = scheduleReview(card.srsKey || `card:${key}`, confidence);
    toast(t('srs.scheduled', { days }), 'success');
    updateCardCounters();
    renderSrsSummary();
    renderDashboard();
    moveCard(1);
  }

  function startDueReview() {
    const due = dueCards();
    if (!due.length) {
      toast(t('srs.none'), 'info');
      renderSrsSummary();
      return;
    }
    startFlashcards(due);
  }

  function openRelatedFlashcard(questionText) {
    const question = allQuizItems().find((item) => item.q === questionText);
    if (!question) return;
    let synthetic = null;
    if (!allCards().some((card) => card.question === question.q)) {
      synthetic = {
        question: question.q,
        answer: question.choices[question.answer],
        explanation: question.explanation,
        example: '',
        takeaway: '',
        category: question.subject ? 'pdf' : 'programmation',
        subject: question.subject || 'Informatique',
        source: question.source || '',
      };
      if (!pdfCentric()) flashcardsData.push(synthetic);
    }
    if (pdfCentric()) {
      showModule('flashcards');
      startFlashcards(synthetic ? [synthetic] : allCards().filter((card) => card.question === question.q));
      cardState.index = Math.max(0, cardState.list.findIndex((card) => card.question === question.q));
      renderFlashcard();
      revealCard();
      return;
    }
    const subjectSelect = byId('flashcard-subject');
    if (subjectSelect) subjectSelect.value = 'all';
    const select = byId('flashcard-category');
    if (select) select.value = 'all';
    showModule('flashcards');
    startFlashcards();
    cardState.index = Math.max(0, cardState.list.findIndex((card) => card.question === question.q));
    renderFlashcard();
    revealCard();
  }

  /** Remplit le filtre de matières des flashcards à partir des PDF indexés. */
  function renderFlashcardSubjects() {
    const select = byId('flashcard-subject');
    if (!select) return;
    const previous = select.value || 'all';
    const pdfMode = pdfCentric();
    const subjects = subjectOptions();
    select.innerHTML = `<option value="all">${escapeHtml(t(pdfMode ? 'source.allPdf' : 'source.all'))}</option>`
      + subjects.map((subject) => `<option value="${escapeHtml(subject)}">${escapeHtml(subject)}</option>`).join('');
    select.value = previous === 'all' || subjects.includes(previous) ? previous : 'all';
    const category = byId('flashcard-category');
    if (category) {
      renderFlashcardCategories();
      if (pdfMode) category.value = 'all';
      renderFlashcardSources();
      category.hidden = pdfMode;
    }
    const categoryField = byId('flashcard-category-field');
    if (categoryField) categoryField.hidden = pdfMode;
    const empty = byId('flashcards-empty');
    const cards = allCards();
    renderFlashcardHint(flashcardPreview());
    logPool('flashcards', { cours: contentPdfs().length, cartes: cards.length, questions: generatedQuestions().length });
    if (empty) {
      empty.hidden = cards.length > 0;
      if (!cards.length && pdfMode) empty.textContent = t('flash.empty.pdf');
    }

    /* Le compteur de l'intro ne doit jamais annoncer l'ancienne banque de 19 cartes. */
    if (byId('flashcards-study')?.classList.contains('is-hidden')) {
      const label = byId('flashcard-progress-label');
      if (label) label.textContent = cards.length ? `1 / ${cards.length}` : `0 / 0`;
      const percent = byId('flashcard-progress-percent');
      if (percent) percent.textContent = '0 %';
      const bar = byId('flashcard-progress-bar');
      if (bar) bar.style.width = '0%';
      byId('flashcard-progress-track')?.setAttribute('aria-valuenow', '0');
    }
    updateCardCounters();
  }

  /**
   * Reconstruit une session de flashcards ouverte après un changement de cours
   * actif, un import ou une réanalyse : la liste suit toujours le contenu PDF.
   */
  function refreshFlashcardSession() {
    const study = byId('flashcards-study');
    if (!study || study.classList.contains('is-hidden')) return;
    const subject = byId('flashcard-subject')?.value || 'all';
    const category = byId('flashcard-category')?.value || 'all';
    const previous = cardState.list[cardState.index];
    const previousKey = previous ? String(cardKey(previous)) : '';
    const cards = allCards().filter((card) => {
      const cardSubject = card.subject || 'Informatique';
      return (subject === 'all' || cardSubject === subject)
        && (category === 'all' || card.category === category);
    });
    if (!cards.length) {
      cardState.list = [];
      study.classList.add('is-hidden');
      byId('flashcards-intro')?.classList.remove('is-hidden');
      const empty = byId('flashcards-empty');
      if (empty) {
        empty.hidden = false;
        empty.textContent = t(pdfCentric() ? 'flash.empty.pdf' : 'flash.empty');
      }
      return;
    }
    cardState.list = cards;
    const found = previousKey
      ? cards.findIndex((card) => String(cardKey(card)) === previousKey)
      : -1;
    cardState.index = found >= 0 ? found : 0;
    renderFlashcard();
  }

  function wireFlashcards() {
    byId('flashcard-category')?.addEventListener('change', () => renderFlashcardHint(flashcardPreview()));
    byId('flashcard-source')?.addEventListener('change', () => renderFlashcardHint(flashcardPreview()));
    byId('start-flashcards')?.addEventListener('click', () => startFlashcards());
    byId('srs-review')?.addEventListener('click', startDueReview);
    $$('#flash-mode-group [data-flash-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        flashMode = button.dataset.flashMode === 'write' ? 'write' : 'classic';
        $$('#flash-mode-group [data-flash-mode]').forEach((other) => other.classList.toggle('is-active', other === button));
        if (!byId('flashcards-study')?.classList.contains('is-hidden')) renderFlashcard();
      });
    });
    byId('flashcard-subject')?.addEventListener('change', () => {
      const label = byId('flashcard-category-label');
      if (!label) return;
      const subject = byId('flashcard-subject')?.value || 'all';
      label.textContent = subject === 'all' ? t(pdfCentric() ? 'source.allPdf' : 'source.all') : subject;
    });
    byId('reset-flashcards')?.addEventListener('click', () => {
      byId('flashcards-study')?.classList.add('is-hidden');
      byId('flashcards-intro')?.classList.remove('is-hidden');
      renderSrsSummary();
    });
    byId('reveal-answer')?.addEventListener('click', revealCard);
    byId('previous-card')?.addEventListener('click', () => moveCard(-1));
    byId('next-card')?.addEventListener('click', () => moveCard(1));
    byId('check-flashcard')?.addEventListener('click', checkWrittenAnswer);
    byId('flashcard-input')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); checkWrittenAnswer(); }
    });
    $$('#flashcard-card [data-confidence]').forEach((button) => {
      button.addEventListener('click', () => markCard(button.dataset.confidence));
    });
  }

  /* ---------------------------------------------------------------
     10. Mes cours
     --------------------------------------------------------------- */
  let editingNoteId = '';

  function getNotes() {
    const all = readJSON(KEYS.notes, {});
    const scope = currentUser()?.id || 'guest';
    return Array.isArray(all[scope]) ? all[scope] : [];
  }

  function saveNotes(notes) {
    const all = readJSON(KEYS.notes, {});
    all[currentUser()?.id || 'guest'] = notes;
    writeJSON(KEYS.notes, all);
  }

  function renderNotes() {
    const list = byId('notes-list');
    if (!list) return;
    const notes = getNotes();

    list.innerHTML = notes.slice().reverse().map((note) => `
      <article class="note-card">
        <h3>${escapeHtml(note.title)}</h3>
        <p>${escapeHtml(note.body)}</p>
        <footer>
          <span class="note-date">${escapeHtml(formatDate(note.updatedAt || note.createdAt))}</span>
          <span class="note-actions">
            <button type="button" data-edit="${escapeHtml(note.id)}">${escapeHtml(t('notes.edit'))}</button>
            <button type="button" class="is-danger" data-delete="${escapeHtml(note.id)}">${escapeHtml(t('notes.delete'))}</button>
          </span>
        </footer>
      </article>`).join('');

    const empty = byId('notes-empty');
    if (empty) empty.hidden = notes.length > 0;
    const cancel = byId('note-cancel');
    if (cancel) cancel.hidden = !editingNoteId;

    $$('[data-edit]', list).forEach((button) => button.addEventListener('click', () => {
      const note = getNotes().find((item) => item.id === button.dataset.edit);
      if (!note) return;
      editingNoteId = note.id;
      const title = byId('note-title');
      const body = byId('note-body');
      if (title) title.value = note.title;
      if (body) body.value = note.body;
      renderNotes();
      byId('note-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));

    $$('[data-delete]', list).forEach((button) => button.addEventListener('click', () => {
      if (!window.confirm(t('notes.confirm'))) return;
      saveNotes(getNotes().filter((note) => note.id !== button.dataset.delete));
      renderNotes();
      renderDashboard();
      toast(t('notes.deleted'));
    }));

    renderPdfs();
    renderFlags();
  }

  function wireNotes() {
    byId('note-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const title = (byId('note-title')?.value || '').trim();
      const body = (byId('note-body')?.value || '').trim();
      const message = byId('note-message');

      if (!title || !body) {
        if (message) {
          message.className = 'form-message is-error';
          message.textContent = t('notes.required');
        }
        return;
      }

      const notes = getNotes();
      if (editingNoteId) {
        const note = notes.find((item) => item.id === editingNoteId);
        if (note) {
          note.title = title;
          note.body = body;
          note.updatedAt = new Date().toISOString();
        }
        editingNoteId = '';
      } else {
        notes.push({
          id: uid('note'),
          title,
          body,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      saveNotes(notes);
      byId('note-form')?.reset();
      if (message) { message.className = 'form-message is-success'; message.textContent = ''; }
      renderNotes();
      toast(t('notes.save'), 'success');
    });

    byId('note-cancel')?.addEventListener('click', () => {
      editingNoteId = '';
      byId('note-form')?.reset();
      renderNotes();
    });
  }

  /* ---- PDF de leçon, rangés par filière (IndexedDB) ---- */
  const PDF_DB_NAME = 'bytequestFiles';
  const PDF_STORE = 'lessonPdfs';
  const TD_STORE = 'tdFiles';
  const PDF_DB_VERSION = 4;
  const CLASS_STORE = 'classFiles';
  const PDF_MAX_BYTES = 15 * 1024 * 1024;
  let pdfDbPromise = null;

  /** Ouvre (une seule fois) la base locale des PDF. */
  function pdfDb() {
    if (pdfDbPromise) return pdfDbPromise;
    pdfDbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('indexedDB'));
        return;
      }
      const request = indexedDB.open(PDF_DB_NAME, PDF_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        const transaction = request.transaction;
        [PDF_STORE, TD_STORE].forEach((name) => {
          const store = db.objectStoreNames.contains(name)
            ? transaction.objectStore(name)
            : db.createObjectStore(name, { keyPath: 'id' });
          /* Les bases créées avant la gestion des comptes n'ont pas cet index :
             sans lui, la liste des TD et la purge d'un compte échouent. */
          if (!store.indexNames.contains('owner')) {
            store.createIndex('owner', 'owner', { unique: false });
          }
        });
        /* Fichiers de classe : cours, TD et copies rendues. */
        if (!db.objectStoreNames.contains(CLASS_STORE)) {
          const classStore = db.createObjectStore(CLASS_STORE, { keyPath: 'id' });
          classStore.createIndex('owner', 'owner', { unique: false });
          classStore.createIndex('classId', 'classId', { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => {
        pdfDbPromise = null;
        reject(request.error || new Error('indexedDB'));
      };
      request.onblocked = () => {
        pdfDbPromise = null;
        reject(new Error('indexedDB blocked'));
      };
    });
    return pdfDbPromise;
  }

  const pdfScope = () => currentUser()?.id || 'guest';

  /** Filières proposées quand le statut ou le niveau ne les définit pas. */
  const DEFAULT_FILIERES = ['Informatique', 'Droit', 'Médecine', 'Gestion', 'Sciences', 'Lettres & langues'];

  /** Statuts proposés à l'inscription : élève, étudiant, formation, professeur. */
  const STATUTS = [
    { id: 'eleve', filieres: ['Sciences', 'Lettres & langues', 'Technologie'] },
    { id: 'etudiant', filieres: ['Informatique', 'Droit', 'Médecine', 'Gestion', 'Sciences', 'Lettres & langues'] },
    { id: 'formation', filieres: ['Développement web', 'Réseaux', 'Bureautique', 'Marketing digital', 'Comptabilité'] },
    { id: 'prof', filieres: ['Informatique', 'Mathématiques', 'Sciences', 'Lettres & langues', 'Technologie'] },
  ];

  /** Niveaux scolaires, uniquement pour les élèves. */
  const NIVEAUX = [
    { id: 'college', filieres: ['Sciences', 'Lettres & langues', 'Technologie'] },
    { id: 'terminale-s', filieres: ['Mathématiques', 'Sciences physiques', 'SVT', 'Informatique'] },
    { id: 'terminale-l', filieres: ['Lettres & langues', 'Philosophie', 'Histoire-Géographie', 'Droit'] },
    /* Conservés pour les comptes créés avant l'ajout des statuts. */
    { id: 'universite', filieres: ['Informatique', 'Droit', 'Médecine', 'Gestion', 'Sciences'] },
    { id: 'ecole', filieres: ['Informatique', 'Réseaux', 'Gestion', 'Génie civil', 'Marketing'] },
  ];

  const NIVEAU_LABELS = {
    college: '3e (collège)',
    'terminale-s': 'Terminale S',
    'terminale-l': 'Terminale L',
    universite: 'Université',
    ecole: 'École / formation',
  };
  const niveauIds = () => NIVEAUX.map((niveau) => niveau.id);

  /** Alimente tous les menus de niveau avec la liste complète. */
  function renderNiveauSelects() {
    $$('[data-niveau-select]').forEach((select) => {
      const current = select.value;
      select.innerHTML = '<option value="">Choisir mon niveau</option>'
        + NIVEAUX.map((niveau) => '<option value="' + niveau.id + '">'
          + escapeHtml(NIVEAU_LABELS[niveau.id] || niveau.id) + '</option>').join('');
      select.value = niveauIds().includes(current) ? current : '';
    });
  }
  const statutIds = () => STATUTS.map((statut) => statut.id);

  /** Statut de l'étudiant connecté (ou du mode invité). */
  function getStatut() {
    const user = currentUser();
    if (user) return STATUTS.some((statut) => statut.id === user.statut) ? user.statut : '';
    const all = readJSON(KEYS.statut, {});
    return STATUTS.some((statut) => statut.id === all.guest) ? all.guest : '';
  }

  function setStatut(value) {
    const clean = statutIds().includes(value) ? value : '';
    const user = currentUser();
    if (user) {
      const participants = getParticipants();
      const record = participants.find((participant) => participant.id === user.id);
      if (record) {
        record.statut = clean;
        writeJSON(KEYS.participants, participants);
      }
    } else {
      const all = readJSON(KEYS.statut, {});
      all.guest = clean;
      writeJSON(KEYS.statut, all);
    }
    renderFiliereSuggestions();
    renderProfileChip();
    return clean;
  }

  function statutLabel(id) {
    if (!id) return '';
    const key = `statut.${id}`;
    const text = t(key);
    /* Un statut inconnu (ancienne sauvegarde) garde son identifiant lisible. */
    return text === key ? id : text;
  }

  /** Niveau de l'étudiant connecté (ou du mode invité). */
  function getNiveau() {
    const user = currentUser();
    if (user) return NIVEAUX.some((niveau) => niveau.id === user.niveau) ? user.niveau : '';
    const all = readJSON(KEYS.niveau, {});
    return NIVEAUX.some((niveau) => niveau.id === all.guest) ? all.guest : '';
  }

  function setNiveau(value) {
    const clean = niveauIds().includes(value) ? value : '';
    const user = currentUser();
    if (user) {
      const participants = getParticipants();
      const record = participants.find((participant) => participant.id === user.id);
      if (record) {
        record.niveau = clean;
        writeJSON(KEYS.participants, participants);
        const session = currentUser();
        if (session) setSession({ ...session, niveau: clean });
      }
    } else {
      const all = readJSON(KEYS.niveau, {});
      all.guest = clean;
      writeJSON(KEYS.niveau, all);
    }
    renderFiliereSuggestions();
    renderProfileChip();
    return clean;
  }

  /** Libellé traduit du niveau ; un niveau inconnu garde son identifiant. */
  function niveauLabel(id) {
    if (!id) return '';
    const key = `niveau.${id}`;
    const text = t(key);
    return text === key ? (NIVEAU_LABELS[id] || id) : text;
  }

  /** Suggestions de filières selon le niveau retenu. */
  function renderFiliereSuggestions() {
    const list = byId('filiere-suggestions');
    if (!list) return;
    const statut = STATUTS.find((item) => item.id === getStatut());
    const niveau = NIVEAUX.find((item) => item.id === getNiveau());
    const values = statut && niveau && statut.id === 'eleve'
      ? niveau.filieres
      : statut ? statut.filieres : DEFAULT_FILIERES;
    list.innerHTML = values.map((value) => `<option value="${escapeHtml(value)}"></option>`).join('');
  }

  /** Filière de l'étudiant connecté (ou du mode invité). */
  function getFiliere() {
    const user = currentUser();
    if (user) return (user.filiere || '').trim();
    const all = readJSON(KEYS.filiere, {});
    return typeof all.guest === 'string' ? all.guest.trim() : '';
  }

  function setFiliere(value) {
    const clean = String(value || '').trim().slice(0, 60);
    const user = currentUser();
    if (user) {
      const participants = getParticipants();
      const record = participants.find((participant) => participant.id === user.id);
      if (record) {
        record.filiere = clean;
        writeJSON(KEYS.participants, participants);
      }
      return true;
    }
    const all = readJSON(KEYS.filiere, {});
    all.guest = clean;
    return writeJSON(KEYS.filiere, all);
  }

  let pdfCache = [];
  const INDEXER = window.BQ_INDEXER || null;

  /* ---------------------------------------------------------------
     Diagnostic de la chaîne « PDF → texte → notions → questions ».
     Chaque étape écrit une ligne préfixée [ByteQuest PDF] dans la console.
     --------------------------------------------------------------- */
  const pdfLog = (step, details) => {
    try {
      /* Un seul argument texte : la console du navigateur reste lisible
         même quand elle n'affiche pas les objets dépliés. */
      console.info(`[ByteQuest PDF] ${step}`, details === undefined ? '' : JSON.stringify(details));
    } catch (error) { /* console indisponible */ }
  };

  /** Chiffres d'un cours, sans le texte ni le blob (logs et instantané). */
  const pdfSummary = (record) => ({
    pdf: (record && (record.name || record.fileName)) || '',
    subject: (record && record.subject) || '(non classé)',
    textLength: (record && (Number(record.textLength) || 0)) || 0,
    notions: (record && record.notions ? record.notions.length : 0),
    cards: (record && record.cards ? record.cards.length : 0),
    questions: (record && record.questions ? record.questions.length : 0),
  });

  function pdfTrace(step, record) {
    const details = pdfSummary(record);
    pdfLog(step, details);
    return details;
  }

  const poolSignatures = new Map();
  /** Journalise le périmètre d'un module uniquement quand il change. */
  function logPool(moduleName, values) {
    const signature = JSON.stringify(values);
    if (poolSignatures.get(moduleName) === signature) return;
    poolSignatures.set(moduleName, signature);
    pdfLog(`sélection ${moduleName}`, values);
  }

  /** Instantané à taper dans la console : BQ_PDF_DEBUG(). */
  window.BQ_PDF_DEBUG = () => ({
    selection: pdfSelection(),
    scope: pdfScope(),
    courses: pdfCache.map((record) => ({ ...pdfSummary(record), analysisError: record.analysisError || '' })),
    pools: {
      cartes: allCards().length,
      questions: generatedQuestions().length,
      quiz: poolForSubject('all').length,
      examen: examSelection().length,
    },
  });

  function listPdfs() {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const request = db.transaction(PDF_STORE, 'readonly')
        .objectStore(PDF_STORE).index('owner').getAll(pdfScope());
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error);
    }));
  }

  function savePdf(record) {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(PDF_STORE, 'readwrite');
      transaction.objectStore(PDF_STORE).put(record);
      transaction.oncomplete = () => resolve(record);
      transaction.onerror = () => reject(transaction.error);
    }));
  }

  function deletePdf(id) {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(PDF_STORE, 'readwrite');
      transaction.objectStore(PDF_STORE).delete(id);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error);
    }));
  }

  /** Recharge en mémoire les PDF du compte courant (classement + contenu généré). */
  function refreshPdfCache() {
    const scope = pdfScope();
    return listPdfs()
      .then((records) => {
        /* Le compte a pu changer pendant la lecture IndexedDB. */
        if (scope !== pdfScope()) return pdfCache;
        /* Les fichiers mis à la corbeille restent stockés mais sortent des vues. */
        pdfCache = Array.isArray(records) ? records.filter((record) => record && !record.trashedAt) : [];
        return pdfCache;
      })
      .catch(() => {
        if (scope === pdfScope()) pdfCache = [];
        return pdfCache;
      });
  }

  function setPdfMessage(text, tone) {
    const message = byId('pdf-message');
    if (!message) return;
    message.className = `form-message${tone ? ` is-${tone}` : ''}`;
    message.textContent = text || '';
  }

  const ALL_PDFS = window.ByteQuestScope?.ALL_PDFS || '__all__';

  function pdfSelection() {
    const all = readJSON(KEYS.activePdf, {});
    return all && typeof all === 'object' && !Array.isArray(all) ? all[pdfScope()] : '';
  }

  function allPdfsSelected() {
    return pdfSelection() === ALL_PDFS;
  }

  function activePdf() {
    const id = pdfSelection();
    if (id === ALL_PDFS) return null;
    return pdfCache.find((record) => record.id === id) || null;
  }

  function setActivePdf(id) {
    const all = readJSON(KEYS.activePdf, {});
    const map = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    map[pdfScope()] = id;
    writeJSON(KEYS.activePdf, map);
    renderPdfViews();
    toast(t('pdf.active.saved'), 'success');
  }

  function setAllPdfs() {
    const all = readJSON(KEYS.activePdf, {});
    const map = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    map[pdfScope()] = ALL_PDFS;
    writeJSON(KEYS.activePdf, map);
    renderPdfViews();
    toast(t('pdf.studyAll.saved'), 'success');
  }

  /** Le cours actif délimite tout le contenu ; le mode global réunit tous les PDF du compte. */
  function contentPdfs() {
    return window.ByteQuestScope
      ? window.ByteQuestScope.selectContentPdfs(pdfCache, pdfSelection())
      : pdfCache;
  }

  /** Flashcards et questions produites par l'indexation des PDF. */
  function generatedCards() {
    return contentPdfs().flatMap((record) => (Array.isArray(record.cards) ? record.cards : []).map((card) => ({
      ...card,
      subject: card.subject || record.subject || 'Général',
      pdfId: record.id,
      source: card.source || record.name,
    })));
  }

  /** Questions des PDF du périmètre courant (cours actif ou tous les cours). */
  function generatedQuestions() {
    const flags = getFlagMap();
    const all = contentPdfs().flatMap((record) => (Array.isArray(record.questions) ? record.questions : []).map((question) => ({
      ...question,
      pdfId: record.id,
      subject: question.subject || record.subject || 'Général',
      source: question.source || record.name,
    })));
    const filtered = all.filter((question) => {
      const selected = flags[question.pdfId];
      if (!Array.isArray(selected) || !selected.length) return true;
      /* Les questions importées avant le découpage restent disponibles. */
      return !question.sectionId || selected.includes(question.sectionId);
    });
    /* Des flags périmés ne doivent jamais vider la sélection : mieux vaut
       toutes les questions du cours qu'un examen à zéro question. */
    return filtered.length ? filtered : all;
  }

  /* ---- Flags : parties de cours choisies pour la révision ---- */
  function getFlagStore() {
    const all = readJSON(KEYS.flags, {});
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  }

  function getFlagMap() {
    const map = getFlagStore()[pdfScope()];
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  }

  const flagCount = () => Object.values(getFlagMap())
    .reduce((total, list) => total + (Array.isArray(list) ? list.length : 0), 0);
  const hasFlags = () => flagCount() > 0;

  function toggleFlag(pdfId, sectionId, checked) {
    const store = getFlagStore();
    const map = { ...(store[pdfScope()] || {}) };
    const list = new Set(Array.isArray(map[pdfId]) ? map[pdfId] : []);
    if (checked) list.add(sectionId);
    else list.delete(sectionId);
    if (list.size) map[pdfId] = Array.from(list);
    else delete map[pdfId];
    store[pdfScope()] = map;
    writeJSON(KEYS.flags, store);
    renderFlags();
    renderQuizSources();
  }

  function clearFlags() {
    const store = getFlagStore();
    delete store[pdfScope()];
    writeJSON(KEYS.flags, store);
    renderFlags();
    renderQuizSources();
    toast('Flags effacés.', 'info');
  }

  /** Retire les flags d'un cours supprimé ou dont les parties ont changé. */
  function clearFlagsForPdf(pdfId) {
    const store = getFlagStore();
    const map = { ...(store[pdfScope()] || {}) };
    if (!Object.prototype.hasOwnProperty.call(map, pdfId)) return;
    delete map[pdfId];
    store[pdfScope()] = map;
    writeJSON(KEYS.flags, store);
    renderFlags();
    renderQuizSources();
  }

  function renderFlags() {
    const list = byId('flags-list');
    if (!list) return;
    const map = getFlagMap();
    const records = pdfCache.filter((record) => sectionsOf(record).length);
    const count = flagCount();
    const badge = byId('flags-count');
    if (badge) badge.textContent = count + (count > 1 ? ' parties' : ' partie');
    const empty = byId('flags-empty');
    if (empty) {
      empty.hidden = records.length > 0;
      empty.textContent = pdfCache.length
        ? 'Ces cours n’ont pas encore de texte découpable. Réanalyse-les depuis « Mes cours ».'
        : 'Importe un cours PDF pour sélectionner les parties à réviser.';
    }
    const clear = byId('flags-clear');
    if (clear) clear.hidden = count === 0;
    const quiz = byId('flags-quiz');
    if (quiz) quiz.hidden = count === 0;

    list.innerHTML = records.map((record) => {
      const selected = Array.isArray(map[record.id]) ? map[record.id] : [];
      const sections = sectionsOf(record);
      return '<details class="flag-course"' + (selected.length ? ' open' : '') + '>'
        + '<summary><strong>' + escapeHtml(record.name) + '</strong>'
        + '<span class="chip chip-indigo">' + escapeHtml(record.subject || 'Général') + '</span>'
        + '<span class="flag-course-count">' + selected.length + ' / ' + sections.length + ' sélectionnée(s)</span>'
        + '</summary>'
        + '<div class="flag-sections">'
        + sections.map((section) => '<label class="flag-section">'
          + '<input type="checkbox" data-flag-pdf="' + escapeHtml(record.id) + '" data-flag-section="' + escapeHtml(section.id) + '"'
          + (selected.includes(section.id) ? ' checked' : '') + ' />'
          + '<span class="flag-section-body"><strong>' + escapeHtml(section.title) + '</strong>'
          + '<small>Partie ' + (section.index + 1) + ' · page ~' + section.page + '</small>'
          + '<span>' + escapeHtml(String(section.text || '').slice(0, 150)) + (String(section.text || '').length > 150 ? '…' : '') + '</span></span>'
          + '</label>').join('')
        + '</div></details>';
    }).join('');
  }

  function wireFlags() {
    byId('flags-list')?.addEventListener('change', (event) => {
      const input = event.target.closest('[data-flag-pdf]');
      if (!input) return;
      toggleFlag(input.dataset.flagPdf, input.dataset.flagSection, input.checked);
      logActivity('Flag de révision', input.checked ? 'Partie ajoutée' : 'Partie retirée');
    });
    byId('flags-clear')?.addEventListener('click', clearFlags);
    byId('flags-quiz')?.addEventListener('click', () => {
      if (!hasFlags()) return;
      byId('quiz-subject') && (byId('quiz-subject').value = 'all');
      renderQuizSources();
      showModule('quiz');
      toast('Quiz ciblé sur tes flags.', 'success');
    });
  }

  /** Dès qu'un cours est importé, les contenus intégrés ne sont plus utilisés. */
  const pdfCentric = () => pdfCache.length > 0;
  const allCards = () => (pdfCentric() ? generatedCards() : flashcardsData.slice());
  const allQuizItems = () => (pdfCentric()
    ? generatedQuestions()
    : quizQuestions.filter((question, index) => !hiddenQuestionIds().has(`base-${index}`)));

  function subjectOptions() {
    if (pdfCentric()) {
      const set = new Set();
      contentPdfs().forEach((record) => {
        set.add(record.subject || 'Général');
      });
      return Array.from(set).sort((first, second) => first.localeCompare(second, 'fr'));
    }
    return ['Informatique'];
  }

  function poolForSubject(subject) {
    if (pdfCentric()) {
      return generatedQuestions().filter((question) => subject === 'all' || question.subject === subject);
    }
    const hidden = hiddenQuestionIds();
    const base = subject === 'all' || subject === 'Informatique'
      ? quizQuestions.filter((question, index) => !hidden.has(`base-${index}`))
      : [];
    return base.slice();
  }

  const analyseStudy = (record, text, subject) => (INDEXER ? INDEXER.buildStudySet(text, {
    pdfId: record.id,
    name: record.name,
    subject,
  }) : { notions: [], cards: [], questions: [] });

  /** Parties du cours, recalculées pour les anciens imports sans découpage. */
  const sectionsOf = (record) => {
    if (!record) return [];
    if (Array.isArray(record.sections) && record.sections.length) return record.sections;
    if (!record.text || !window.BQ_STUDY) return [];
    return window.BQ_STUDY.buildSections(record.text);
  };

  /** Découpe le texte et rattache chaque carte / question à sa partie. */
  function decorateStudy(text, study) {
    const sections = window.BQ_STUDY ? window.BQ_STUDY.buildSections(text) : [];
    const link = (item) => {
      if (!window.BQ_STUDY || !sections.length) return item;
      const section = window.BQ_STUDY.sectionForText(sections, item.explanation || item.q || item.question || '');
      return section
        ? { ...item, sectionId: section.id, sectionTitle: section.title, page: section.page }
        : item;
    };
    return {
      sections,
      notions: study.notions || [],
      cards: (study.cards || []).map(link),
      questions: (study.questions || []).map(link),
    };
  }

  async function analyzePdf(record) {
    if (!record || !record.blob || !INDEXER) return null;
    const buffer = await record.blob.arrayBuffer();
    const text = await INDEXER.extractText(buffer);
    pdfTrace('texte extrait (réanalyse)', { name: record.name, fileName: record.fileName, text, textLength: text.length });
    const subject = INDEXER.detectSubject(text, record.fileName || record.name, record.filiere || getFiliere()) || 'Général';
    const study = decorateStudy(text, analyseStudy(record, text, subject));
    pdfTrace('questions générées (réanalyse)', { name: record.name, subject, notions: study.notions, cards: study.cards, questions: study.questions });
    const updated = {
      ...record,
      text,
      subject,
      sections: study.sections,
      niveau: record.niveau || getNiveau(),
      notions: study.notions,
      cards: study.cards,
      questions: study.questions,
      formulaIds: detectFormulaIds({ name: record.name, subject, text, notions: study.notions }, subject),
      textLength: text.length,
      analyzedAt: new Date().toISOString(),
      analysisError: study.questions.length ? '' : t('pdf.text.low'),
    };
    await savePdf(updated);
    return updated;
  }

  async function reanalyzePdf(id) {
    const record = ownPdf(id);
    if (!record) return;
    setPdfMessage(t('pdf.analyzing', { n: 1 }), 'info');
    try {
      const updated = await analyzePdf(record);
      clearFlagsForPdf(id);
      await refreshPdfCache();
      renderPdfViews();
      if (updated) {
        const lowText = !updated.cards.length && !updated.questions.length;
        setPdfMessage(lowText ? t('pdf.text.low') : t('pdf.analyzed', {
          notions: updated.notions.length,
          cards: updated.cards.length,
          questions: updated.questions.length,
        }), lowText ? 'info' : 'success');
      }
    } catch (error) {
      setPdfMessage(t('pdf.err.analyze'), 'error');
    }
  }

  async function updatePdfSubject(id, subject) {
    const record = ownPdf(id);
    if (!record || !INDEXER) return;
    const nextSubject = INDEXER.SUBJECTS.includes(subject) ? subject : 'Général';
    const study = record.text
      ? decorateStudy(record.text, analyseStudy(record, record.text, nextSubject))
      : { sections: sectionsOf(record), notions: record.notions || [], cards: record.cards || [], questions: record.questions || [] };
    const updated = {
      ...record,
      subject: nextSubject,
      sections: study.sections || sectionsOf(record),
      notions: study.notions,
      cards: study.cards,
      questions: study.questions,
      formulaIds: detectFormulaIds({ ...record, subject: nextSubject, notions: study.notions }, nextSubject),
      analyzedAt: record.analyzedAt || new Date().toISOString(),
    };
    try {
      await savePdf(updated);
      clearFlagsForPdf(id);
      await refreshPdfCache();
      logActivity('Matière PDF modifiée', `${record.name} → ${nextSubject}`);
      renderPdfViews();
      toast(t('pdf.subject.saved', { subject: nextSubject }), 'success');
    } catch (error) {
      setPdfMessage(t('pdf.err.storage'), 'error');
    }
  }

  function renderPdfs() {
    const list = byId('pdf-list');
    if (!list) return;
    const chip = byId('pdf-filiere-chip');
    if (chip) {
      chip.textContent = getFiliere() || t('pdf.noFiliere');
      chip.hidden = false;
    }

    refreshPdfCache().then(() => {
      const sorted = pdfCache.slice().sort((first, second) =>
        String(second.addedAt || '').localeCompare(String(first.addedAt || '')));
      const active = activePdf();
      const allMode = allPdfsSelected();
      const subjects = INDEXER ? INDEXER.SUBJECTS : ['Général'];
      const scopeButton = byId('pdf-study-all');
      if (scopeButton) {
        scopeButton.hidden = sorted.length < 2;
        scopeButton.setAttribute('aria-pressed', String(allMode));
        scopeButton.classList.toggle('is-active', allMode);
        scopeButton.textContent = t(allMode ? 'pdf.studyAll.active' : 'pdf.studyAll');
      }
      const scopeNote = byId('pdf-scope-note');
      if (scopeNote) {
        scopeNote.hidden = !allMode;
        scopeNote.textContent = t('pdf.studyAll.note');
      }

      list.innerHTML = sorted.map((record) => {
        const notionList = Array.isArray(record.notions) ? record.notions : [];
        const notions = notionList.length;
        const cards = Array.isArray(record.cards) ? record.cards.length : 0;
        const questions = Array.isArray(record.questions) ? record.questions.length : 0;
        const sections = sectionsOf(record).length;
        const flagged = (getFlagMap()[record.id] || []).length;
        const isActive = Boolean(active && active.id === record.id);
        const analysed = Boolean(record.analyzedAt && record.subject);
        const isFile = record.kind === 'file';
        const extension = String(record.fileName || record.name || '').split('.').pop() || '';
        const typeLabel = isFile ? (extension.toUpperCase().slice(0, 5) || 'FICHIER') : 'PDF';
        return `
        <article class="pdf-card${isActive ? ' is-active' : ''}">
          <span class="pdf-badge" aria-hidden="true">${escapeHtml(typeLabel)}</span>
          <div class="pdf-meta">
            <strong>${escapeHtml(record.name)}</strong>
            <small>${escapeHtml(record.filiere || t('pdf.noFiliere'))}${record.niveau ? ' · ' + escapeHtml(NIVEAU_LABELS[record.niveau] || record.niveau) : ''} · ${escapeHtml(formatBytes(record.size))} · ${escapeHtml(formatDate(record.addedAt))}</small>
            <div class="pdf-tags">
              <span class="chip chip-indigo">${escapeHtml(record.subject || t('pdf.noSubject'))}</span>
              ${isFile ? '<span class="chip">Fichier déposé</span>' : `
              <span class="chip">${escapeHtml(t('pdf.notions', { n: notions }))}</span>
              <span class="chip">${escapeHtml(t('pdf.questions', { n: questions }))}</span>
              <span class="chip">${sections} partie${sections > 1 ? 's' : ''}</span>`}
              ${flagged ? `<span class="chip chip-mint">${flagged} flag${flagged > 1 ? 's' : ''}</span>` : ''}
              ${isActive ? `<span class="chip chip-mint">${escapeHtml(t('pdf.active'))}</span>` : ''}
              ${analysed || isFile ? '' : `<span class="chip chip-amber">${escapeHtml(t('pdf.toAnalyze'))}</span>`}
            </div>
            ${notionList.length ? `<p class="pdf-notions">${escapeHtml(t('pdf.notionsList', { list: notionList.slice(0, 8).join(' · ') }))}</p>` : ''}
            ${record.analysisError ? `<p class="pdf-notions is-warning">${escapeHtml(record.analysisError)}</p>` : ''}
            <div class="course-edit">
              <input type="text" class="course-name-input" data-pdf-name-input="${escapeHtml(record.id)}" value="${escapeHtml(record.name)}" maxlength="120" aria-label="Nom du cours" />
              <button type="button" class="link-btn" data-pdf-rename="${escapeHtml(record.id)}">Renommer</button>
              <button type="button" class="link-btn" data-pdf-replace="${escapeHtml(record.id)}">Remplacer le fichier</button>
            </div>
            <div class="pdf-analysis-row">
              <label>${escapeHtml(t('pdf.subject'))}
                <select class="select" data-pdf-subject="${escapeHtml(record.id)}">
                  ${subjects.map((subject) => `<option value="${escapeHtml(subject)}"${(record.subject || '') === subject ? ' selected' : ''}>${escapeHtml(subject)}</option>`).join('')}
                </select>
              </label>
              <button type="button" class="link-btn" data-pdf-use="${escapeHtml(record.id)}">${escapeHtml(t('pdf.use'))}</button>
              ${isFile ? '' : `<button type="button" class="link-btn" data-pdf-analyze="${escapeHtml(record.id)}">${escapeHtml(t('pdf.reanalyze'))}</button>`}
            </div>
          </div>
          <span class="pdf-actions">
            <button type="button" data-pdf-open="${escapeHtml(record.id)}">${escapeHtml(t('pdf.open'))}</button>
            <button type="button" data-pdf-download="${escapeHtml(record.id)}">Télécharger</button>
            <button type="button" class="is-danger" data-pdf-delete="${escapeHtml(record.id)}">${escapeHtml(t('pdf.delete'))}</button>
          </span>
        </article>`;
      }).join('');

      const empty = byId('pdf-empty');
      if (empty) empty.hidden = sorted.length > 0;

      $$('[data-pdf-open]', list).forEach((button) => {
        button.addEventListener('click', () => openPdf(button.dataset.pdfOpen));
      });
      $$('[data-pdf-download]', list).forEach((button) => {
        button.addEventListener('click', () => downloadPdfFile(button.dataset.pdfDownload));
      });
      $$('[data-pdf-delete]', list).forEach((button) => {
        button.addEventListener('click', () => removePdf(button.dataset.pdfDelete));
      });
      $$('[data-pdf-use]', list).forEach((button) => {
        button.addEventListener('click', () => setActivePdf(button.dataset.pdfUse));
      });
      $$('[data-pdf-analyze]', list).forEach((button) => {
        button.addEventListener('click', () => reanalyzePdf(button.dataset.pdfAnalyze));
      });
      $$('[data-pdf-subject]', list).forEach((select) => {
        select.addEventListener('change', () => updatePdfSubject(select.dataset.pdfSubject, select.value));
      });
      $$('[data-pdf-rename]', list).forEach((button) => {
        button.addEventListener('click', () => {
          const input = $('[data-pdf-name-input="' + button.dataset.pdfRename + '"]', list);
          renamePdf(button.dataset.pdfRename, input ? input.value : '');
        });
      });
      $$('[data-pdf-replace]', list).forEach((button) => {
        button.addEventListener('click', () => chooseReplacementPdf(button.dataset.pdfReplace));
      });

      syncContentViews();
      renderFlags();
      renderCorrectionOptions();
    }).catch(() => setPdfMessage(t('pdf.err.storage'), 'error'));
  }

  function renderPdfContextBadges() {
    const active = activePdf();
    const label = active
      ? t('pdf.active.badge', { name: active.fileName || active.name || 'PDF' })
      : (pdfCentric() ? t('pdf.active.allBadge', { n: contentPdfs().length }) : '');
    ['quiz-active-pdf', 'flashcards-active-pdf', 'convert-active-pdf'].forEach((id) => {
      const badge = byId(id);
      if (!badge) return;
      badge.hidden = !label;
      badge.textContent = label;
    });
  }

  function syncContentViews() {
    renderQuizSources();
    renderFlashcardSubjects();
    refreshFlashcardSession();
    renderSrsSummary();
    renderExamLauncher();
    renderConvertTools();
    renderDashboard();
    renderNotifications();
    renderPdfContextBadges();
    renderSettingsDataControls();
  }

  const renderPdfViews = () => renderPdfs();

  function openPdf(id, page) {
    listPdfs().then((records) => {
      const record = records.find((item) => item.id === id);
      if (!record || !record.blob) return;
      const url = URL.createObjectURL(record.blob) + (page ? '#page=' + page : '');
      window.open(url, '_blank', 'noopener');
      /* Le lecteur PDF peut recharger des pages bien après l'ouverture :
         on ne libère l'URL qu'après dix minutes. */
      setTimeout(() => URL.revokeObjectURL(url), 600000);
    }).catch(() => toast(t('pdf.err.storage'), 'error'));
  }

  /** Seul le propriétaire d'un cours peut le modifier ou le supprimer. */
  function ownPdf(id) {
    const record = pdfCache.find((item) => item.id === id);
    return record && record.owner === pdfScope() ? record : null;
  }

  async function renamePdf(id, name) {
    const record = ownPdf(id);
    if (!record) return;
    const clean = String(name || '').trim().slice(0, 120);
    if (!clean) {
      setPdfMessage('Le nom du cours ne peut pas être vide.', 'error');
      return;
    }
    try {
      await savePdf({ ...record, name: clean, renamedAt: new Date().toISOString() });
      await refreshPdfCache();
      logActivity('Cours renommé', record.name + ' → ' + clean);
      renderPdfViews();
      renderFlags();
      setPdfMessage('Cours renommé.', 'success');
      toast('Cours renommé.', 'success');
    } catch (error) {
      setPdfMessage(t('pdf.err.storage'), 'error');
    }
  }

  /** Ouvre un sélecteur de fichier et remplace le PDF en réanalysant son texte. */
  function chooseReplacementPdf(id) {
    const record = ownPdf(id);
    if (!record) return;
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'application/pdf,.pdf';
    picker.addEventListener('change', () => {
      const file = picker.files && picker.files[0];
      if (file) replacePdfFile(id, file);
    });
    picker.click();
  }

  async function replacePdfFile(id, file) {
    const record = ownPdf(id);
    if (!record) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) return setPdfMessage(t('pdf.err.type'), 'error');
    if (file.size > PDF_MAX_BYTES) return setPdfMessage(t('pdf.err.size'), 'error');
    setPdfMessage(t('pdf.analyzing', { n: 1 }), 'info');
    try {
      const buffer = await file.arrayBuffer();
      const header = new TextDecoder('latin1').decode(buffer.slice(0, 1024));
      if (!header.includes('%PDF-')) return setPdfMessage(t('pdf.err.corrupt'), 'error');
      const text = INDEXER ? await INDEXER.extractText(buffer) : '';
      if (!String(text || '').trim()) return setPdfMessage(t('pdf.err.empty'), 'error');
      const subject = INDEXER ? (INDEXER.detectSubject(text, file.name, record.filiere || getFiliere()) || 'Général') : 'Général';
      const study = decorateStudy(text, analyseStudy(record, text, subject));
      const updated = {
        ...record,
        fileName: file.name,
        size: file.size,
        blob: file,
        text,
        subject,
        sections: study.sections,
        notions: study.notions,
        cards: study.cards,
        questions: study.questions,
        textLength: text.length,
        analyzedAt: new Date().toISOString(),
        analysisError: study.questions.length ? '' : t('pdf.text.low'),
      };
      await savePdf(updated);
      clearFlagsForPdf(id);
      await refreshPdfCache();
      logActivity('PDF remplacé', record.name + ' · ' + file.name);
      renderPdfViews();
      renderFlags();
      const lowText = !study.cards.length && !study.questions.length;
      setPdfMessage(lowText ? t('pdf.text.low') : t('pdf.analyzed', { notions: study.notions.length, cards: study.cards.length, questions: study.questions.length }), lowText ? 'info' : 'success');
      toast(lowText ? t('pdf.text.low') : 'PDF remplacé et réanalysé.', lowText ? 'info' : 'success');
    } catch (error) {
      setPdfMessage(t('pdf.err.analyze'), 'error');
    }
  }

  function removePdf(id) {
    if (!ownPdf(id)) {
      toast('Tu ne peux supprimer que tes propres cours.', 'error');
      return;
    }
    if (!window.confirm('Déplacer ce cours dans la corbeille ? Tu pourras le restaurer depuis les Paramètres.')) return;
    const removed = pdfCache.find((record) => record.id === id);
    trashPdf(id).then((done) => {
      if (!done) return;
      logActivity('PDF mis à la corbeille', removed ? removed.name : '');
      toast('Cours déplacé dans la corbeille.', 'success');
    }).catch(() => toast(t('pdf.err.storage'), 'error'));
  }

  function importPdfs(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    const filiere = getFiliere();
    setPdfMessage(t('pdf.analyzing', { n: files.length }), 'info');

    (async () => {
      let added = 0;
      let analysed = 0;
      let failure = '';
      const totals = { notions: 0, cards: 0, questions: 0 };

      for (const file of files) {
        if (file.size > PDF_MAX_BYTES) { failure = t('pdf.err.size'); continue; }
        const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

        const record = {
          id: uid('pdf'),
          owner: pdfScope(),
          kind: isPdf ? 'pdf' : 'file',
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 120) || file.name.slice(0, 120),
          fileName: file.name,
          size: file.size,
          filiere,
          niveau: getNiveau(),
          addedAt: new Date().toISOString(),
          subject: '',
          text: '',
          sections: [],
          notions: [],
          cards: [],
          questions: [],
          blob: file,
        };

        /* Tout fichier est accepté. Un format non-PDF est rangé tel quel :
           consultable et téléchargeable, simplement sans questions. */
        if (!isPdf) {
          try {
            await savePdf(record);
            added += 1;
          } catch (error) {
            failure = t('pdf.err.storage');
          }
          continue;
        }

        let buffer;
        try {
          buffer = await file.arrayBuffer();
        } catch (error) {
          failure = t('pdf.err.corrupt');
          continue;
        }

        /* Un simple renommage en .pdf ne suffit pas : vérifier la signature réelle. */
        const header = new TextDecoder('latin1').decode(buffer.slice(0, 1024));
        if (!header.includes('%PDF-')) {
          failure = t('pdf.err.corrupt');
          continue;
        }
        if (!INDEXER) {
          failure = t('pdf.err.analyze');
          continue;
        }

        let text = '';
        try {
          text = await INDEXER.extractText(buffer);
        } catch (error) {
          failure = t('pdf.err.corrupt');
          continue;
        }
        pdfTrace('1. texte extrait', { name: file.name, textLength: text.length });
        if (!String(text || '').trim()) {
          /* Distinguer un scan d'un PDF dont la police n'a pas pu être décodée. */
          const issue = INDEXER.lastTextIssue === 'encoded' ? 'encoded' : 'empty';
          pdfLog('1b. extraction vide', { pdf: file.name, octets: file.size, raison: issue });
          failure = t(issue === 'encoded' ? 'pdf.err.encoded' : 'pdf.err.empty');
          continue;
        }

        try {
          const subject = INDEXER.detectSubject(text, file.name, filiere) || 'Général';
          pdfTrace('2. matière détectée', { name: file.name, subject, textLength: text.length });
          const study = decorateStudy(text, analyseStudy(record, text, subject));
          Object.assign(record, {
            text,
            subject,
            sections: study.sections,
            notions: study.notions,
            cards: study.cards,
            questions: study.questions,
            formulaIds: detectFormulaIds({ name: record.name, subject, text, notions: study.notions }, subject),
            textLength: text.length,
            analyzedAt: new Date().toISOString(),
            analysisError: study.questions.length ? '' : t('pdf.text.low'),
          });
          totals.notions += study.notions.length;
          totals.cards += study.cards.length;
          totals.questions += study.questions.length;
          pdfTrace('3. questions et cartes générées', record);
          if (!study.questions.length) {
            pdfLog('3b. aucune question produite', {
              pdf: file.name,
              textLength: text.length,
              notions: study.notions.length,
              parties: sectionsOf(record).length,
              raison: text.trim().length < 80 ? 'texte trop court (scan ?)' : 'aucune phrase exploitable',
            });
          }
          await savePdf(record);
          added += 1;
          analysed += 1;
        } catch (error) {
          failure = t('pdf.err.analyze');
        }
      }

      await refreshPdfCache();
      if (added) logActivity('Import PDF', `${added} fichier(s) · ${files.map((file) => file.name).join(', ').slice(0, 140)}`);
      if (added && !activePdf() && !allPdfsSelected()) {
        const first = pdfCache.slice().sort((firstRecord, secondRecord) =>
          String(secondRecord.addedAt || '').localeCompare(String(firstRecord.addedAt || '')))[0];
        if (first) {
          const all = readJSON(KEYS.activePdf, {});
          const map = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
          map[pdfScope()] = first.id;
          writeJSON(KEYS.activePdf, map);
        }
      }
      renderPdfViews();
      const lowText = analysed > 0 && totals.cards === 0 && totals.questions === 0;
      const detail = analysed
        ? t('pdf.analyzed', totals)
        : 'Fichier(s) enregistré(s) : consultables et téléchargeables depuis cette liste.';
      const successMessage = added
        ? `${t('pdf.added', { n: added })} ${detail}${lowText ? ` ${t('pdf.text.low')}` : ''}`
        : '';
      if (successMessage || failure) {
        setPdfMessage([successMessage, failure].filter(Boolean).join(' '), failure ? 'error' : (lowText ? 'info' : 'success'));
      }
      if (added) toast(t('pdf.added', { n: added }), 'success');
      if (failure) toast(failure, 'error');
    })();
  }

  function wirePdfs() {
    const input = byId('pdf-input');
    const drop = byId('pdf-drop');

    byId('pdf-choose')?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', () => {
      importPdfs(input.files);
      input.value = '';
    });

    if (drop) {
      ['dragenter', 'dragover'].forEach((type) => {
        drop.addEventListener(type, (event) => {
          event.preventDefault();
          drop.classList.add('is-over');
        });
      });
      drop.addEventListener('dragleave', (event) => {
        if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-over');
      });
      drop.addEventListener('drop', (event) => {
        event.preventDefault();
        drop.classList.remove('is-over');
        const files = event.dataTransfer && event.dataTransfer.files;
        if (files && files.length) importPdfs(files);
      });
    }

    byId('pdf-study-all')?.addEventListener('click', () => {
      if (pdfCache.length < 2 || allPdfsSelected()) return;
      setAllPdfs();
    });

    renderPdfs();
  }

  /* ---------------------------------------------------------------
     10 bis. TD et correction sourcée
     --------------------------------------------------------------- */
  let tdCache = [];

  const setTdMessage = (text, tone) => {
    const message = byId('td-message');
    if (!message) return;
    message.className = 'form-message' + (tone ? ' is-' + tone : '');
    message.textContent = text || '';
  };

  const subjectList = () => (INDEXER && Array.isArray(INDEXER.SUBJECTS) ? INDEXER.SUBJECTS : ['Général']);

  function listTds() {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const request = db.transaction(TD_STORE, 'readonly')
        .objectStore(TD_STORE).index('owner').getAll(pdfScope());
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error);
    }));
  }

  function saveTd(record) {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(TD_STORE, 'readwrite');
      transaction.objectStore(TD_STORE).put(record);
      transaction.oncomplete = () => resolve(record);
      transaction.onerror = () => reject(transaction.error);
    }));
  }

  function deleteTd(id) {
    return pdfDb().then((db) => new Promise((resolve, reject) => {
      const transaction = db.transaction(TD_STORE, 'readwrite');
      transaction.objectStore(TD_STORE).delete(id);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error);
    }));
  }

  function refreshTdCache() {
    const scope = pdfScope();
    return listTds()
      .then((records) => {
        if (scope !== pdfScope()) return tdCache;
        tdCache = Array.isArray(records) ? records.filter((record) => record && !record.trashedAt) : [];
        return tdCache;
      })
      .catch(() => {
        if (scope === pdfScope()) tdCache = [];
        return tdCache;
      });
  }

  const ownTd = (id) => {
    const record = tdCache.find((item) => item.id === id);
    return record && record.owner === pdfScope() ? record : null;
  };

  /** Supprime cours et TD d'un compte effacé (IndexedDB, hors session courante). */
  function purgeOwnerFiles(ownerId) {
    if (!ownerId) return;
    const removeOwned = (store) => pdfDb().then((db) => new Promise((resolve) => {
      const transaction = db.transaction(store, 'readwrite');
      const objectStore = transaction.objectStore(store);
      const request = objectStore.index('owner').openKeyCursor(IDBKeyRange.only(ownerId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        objectStore.delete(cursor.primaryKey);
        cursor.continue();
      };
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
    })).catch(() => false);
    removeOwned(PDF_STORE);
    removeOwned(TD_STORE);
    if (ownerId === pdfScope()) { pdfCache = []; tdCache = []; }
  }

  async function importTds(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    setTdMessage('Analyse de ' + files.length + ' TD…', 'info');
    let added = 0;
    let failure = '';

    let unreadable = 0;
    for (const file of files) {
      if (file.size > PDF_MAX_BYTES) { failure = 'Ce fichier dépasse 15 Mo.'; continue; }
      /* TD, TP, image, archive : tout est accepté. Seul un PDF est lu pour
         la correction ; les autres restent consultables et téléchargeables. */
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      let text = '';
      let subject = 'Général';
      if (isPdf) {
        try {
          const buffer = await file.arrayBuffer();
          const header = new TextDecoder('latin1').decode(buffer.slice(0, 1024));
          if (header.includes('%PDF-') && INDEXER) {
            text = await INDEXER.extractText(buffer);
            subject = INDEXER.detectSubject(text, file.name, getFiliere()) || 'Général';
          }
        } catch (error) {
          text = '';
        }
      }
      try {
        await saveTd({
          id: uid('td'),
          owner: pdfScope(),
          kind: isPdf ? 'pdf' : 'file',
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 120) || file.name.slice(0, 120),
          fileName: file.name,
          size: file.size,
          filiere: getFiliere(),
          niveau: getNiveau(),
          subject,
          text,
          addedAt: new Date().toISOString(),
          blob: file,
        });
        added += 1;
        if (isPdf && !String(text).trim()) unreadable += 1;
      } catch (error) {
        failure = 'Ce fichier n’a pas pu être enregistré.';
      }
    }

    await refreshTdCache();
    renderTds();
    renderCorrectionOptions();
    if (added) {
      logActivity('Import TD', added + ' fichier(s) · ' + files.map((file) => file.name).join(', ').slice(0, 140));
      toast(added + ' TD importé(s).', 'success');
    }
    const notes = [
      added ? added + ' fichier(s) importé(s) et classé(s).' : '',
      unreadable ? 'Texte non extractible pour ' + unreadable + ' PDF : ils restent consultables et téléchargeables.' : '',
      failure,
    ].filter(Boolean);
    setTdMessage(notes.join(' '), failure ? 'error' : 'success');
    if (failure && !added) toast(failure, 'error');
  }

  const tdRow = (record) => {
    const subjects = subjectList();
    const extension = String(record.fileName || '').split('.').pop() || '';
    const typeLabel = record.kind === 'file' ? (extension.toUpperCase().slice(0, 5) || 'FICHIER') : 'TD';
    const readable = Boolean(String(record.text || '').trim());
    return `
      <article class="td-row">
        <span class="pdf-badge" aria-hidden="true">${escapeHtml(typeLabel)}</span>
        <div class="td-meta">
          <strong>${escapeHtml(record.name)}</strong>
          <small>${escapeHtml(record.filiere || 'Filière non renseignée')}${record.niveau ? ' · ' + escapeHtml(NIVEAU_LABELS[record.niveau] || record.niveau) : ''} · ${escapeHtml(formatBytes(record.size))} · ${escapeHtml(formatDate(record.addedAt))}${readable ? '' : ' · consultable seulement'}</small>
          <div class="td-edit">
            <input type="text" class="course-name-input" data-td-name-input="${escapeHtml(record.id)}" value="${escapeHtml(record.name)}" maxlength="120" aria-label="Nom du TD" />
            <button type="button" class="link-btn" data-td-rename="${escapeHtml(record.id)}">Renommer</button>
            <label class="td-subject-label">Matière
              <select class="select select-sm" data-td-subject="${escapeHtml(record.id)}">
                ${subjects.map((subject) => `<option value="${escapeHtml(subject)}"${record.subject === subject ? ' selected' : ''}>${escapeHtml(subject)}</option>`).join('')}
              </select>
            </label>
            ${readable ? `<button type="button" class="link-btn" data-td-correct="${escapeHtml(record.id)}">Corriger ce TD</button>` : ''}
          </div>
        </div>
        <span class="td-actions">
          <button type="button" data-td-open="${escapeHtml(record.id)}">Ouvrir</button>
          <button type="button" data-td-download="${escapeHtml(record.id)}">Télécharger</button>
          <button type="button" class="is-danger" data-td-delete="${escapeHtml(record.id)}">Supprimer</button>
        </span>
      </article>`;
  };

  function renderTds() {
    const list = byId('td-list');
    if (!list) return;
    const count = byId('td-count');
    if (count) count.textContent = tdCache.length + ' TD';
    const empty = byId('td-empty');
    if (empty) empty.hidden = tdCache.length > 0;

    const groups = new Map();
    tdCache.forEach((record) => {
      const subject = record.subject || 'Général';
      if (!groups.has(subject)) groups.set(subject, []);
      groups.get(subject).push(record);
    });

    list.innerHTML = Array.from(groups.entries())
      .sort((first, second) => first[0].localeCompare(second[0], 'fr'))
      .map(([subject, records]) => `
        <section class="td-group">
          <header class="td-group-head">
            <strong>${escapeHtml(subject)}</strong>
            <span class="chip chip-indigo">${records.length} TD</span>
          </header>
          <div class="td-rows">
            ${records
              .sort((first, second) => String(second.addedAt || '').localeCompare(String(first.addedAt || '')))
              .map(tdRow).join('')}
          </div>
        </section>`).join('');

    $$('[data-td-open]', list).forEach((button) => {
      button.addEventListener('click', () => openTd(button.dataset.tdOpen));
    });
    $$('[data-td-download]', list).forEach((button) => {
      button.addEventListener('click', () => downloadTdFile(button.dataset.tdDownload));
    });
    $$('[data-td-delete]', list).forEach((button) => {
      button.addEventListener('click', () => removeTd(button.dataset.tdDelete));
    });
    $$('[data-td-rename]', list).forEach((button) => {
      button.addEventListener('click', () => {
        const input = $('[data-td-name-input="' + button.dataset.tdRename + '"]', list);
        renameTd(button.dataset.tdRename, input ? input.value : '');
      });
    });
    $$('[data-td-subject]', list).forEach((select) => {
      select.addEventListener('change', () => updateTdSubject(select.dataset.tdSubject, select.value));
    });
    $$('[data-td-correct]', list).forEach((button) => {
      button.addEventListener('click', () => {
        const select = byId('correction-td');
        if (select) select.value = button.dataset.tdCorrect;
        runCorrection();
      });
    });
  }

  function openTd(id) {
    const record = ownTd(id);
    if (!record || !record.blob) return;
    const url = URL.createObjectURL(record.blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 600000);
  }

  async function renameTd(id, name) {
    const record = ownTd(id);
    if (!record) return;
    const clean = String(name || '').trim().slice(0, 120);
    if (!clean) return setTdMessage('Le nom du TD ne peut pas être vide.', 'error');
    try {
      await saveTd({ ...record, name: clean });
      await refreshTdCache();
      renderTds();
      renderCorrectionOptions();
      setTdMessage('TD renommé.', 'success');
    } catch (error) {
      setTdMessage('Le TD n’a pas pu être enregistré.', 'error');
    }
  }

  async function updateTdSubject(id, subject) {
    const record = ownTd(id);
    if (!record) return;
    const next = subjectList().includes(subject) ? subject : 'Général';
    try {
      await saveTd({ ...record, subject: next });
      await refreshTdCache();
      renderTds();
      renderCorrectionOptions();
      toast('TD classé dans ' + next + '.', 'success');
    } catch (error) {
      setTdMessage('Le classement n’a pas pu être enregistré.', 'error');
    }
  }

  function removeTd(id) {
    const record = ownTd(id);
    if (!record) {
      toast('Tu ne peux supprimer que tes propres TD.', 'error');
      return;
    }
    if (!window.confirm('Déplacer ce TD dans la corbeille ? Tu pourras le restaurer depuis les Paramètres.')) return;
    trashTd(id).then((done) => {
      if (!done) return;
      logActivity('TD mis à la corbeille', record.name);
      toast('TD déplacé dans la corbeille.', 'success');
    }).catch(() => setTdMessage('Le TD n’a pas pu être supprimé.', 'error'));
  }

  function wireTds() {
    const input = byId('td-input');
    const drop = byId('td-drop');
    byId('td-choose')?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', () => {
      importTds(input.files);
      input.value = '';
    });
    if (drop) {
      ['dragenter', 'dragover'].forEach((type) => {
        drop.addEventListener(type, (event) => {
          event.preventDefault();
          drop.classList.add('is-over');
        });
      });
      drop.addEventListener('dragleave', (event) => {
        if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-over');
      });
      drop.addEventListener('drop', (event) => {
        event.preventDefault();
        drop.classList.remove('is-over');
        const files = event.dataTransfer && event.dataTransfer.files;
        if (files && files.length) importTds(files);
      });
    }
  }

  function renderCorrectionOptions() {
    const tdSelect = byId('correction-td');
    if (!tdSelect) return;
    const previous = tdSelect.value;
    const correctable = tdCache.filter((record) => String(record.text || '').trim());
    tdSelect.innerHTML = correctable.length
      ? correctable.slice()
        .sort((first, second) => String(first.subject || '').localeCompare(String(second.subject || ''), 'fr'))
        .map((record) => '<option value="' + escapeHtml(record.id) + '">'
          + escapeHtml((record.subject || 'Général') + ' · ' + record.name) + '</option>').join('')
      : `<option value="">${tdCache.length ? 'Aucun TD avec du texte à corriger' : 'Aucun TD importé'}</option>`;
    if (correctable.some((record) => record.id === previous)) tdSelect.value = previous;

    const courseSelect = byId('correction-course');
    if (!courseSelect) return;
    const previousCourse = courseSelect.value;
    courseSelect.innerHTML = '<option value="all">Tous mes cours</option>'
      + pdfCache.map((record) => '<option value="' + escapeHtml(record.id) + '">'
        + escapeHtml((record.subject || 'Général') + ' · ' + record.name) + '</option>').join('');
    courseSelect.value = previousCourse === 'all' || pdfCache.some((record) => record.id === previousCourse)
      ? previousCourse
      : 'all';
  }

  /** Efface une correction affichée quand son TD ou son cours disparaît. */
  function resetCorrectionView() {
    lastCorrection = null;
    const result = byId('correction-result');
    if (result) result.innerHTML = '';
    const message = byId('correction-message');
    if (message) {
      message.textContent = '';
      message.className = 'form-message';
    }
  }

  function runCorrection() {
    const message = byId('correction-message');
    const target = byId('correction-result');
    if (!target) return;
    const td = tdCache.find((record) => record.id === byId('correction-td')?.value);
    const setMessage = (text, tone) => {
      if (!message) return;
      message.className = 'form-message' + (tone ? ' is-' + tone : '');
      message.textContent = text || '';
    };

    if (!td) {
      target.innerHTML = '';
      setMessage('Importe d’abord un TD puis choisis-le.', 'error');
      return;
    }
    const courseId = byId('correction-course')?.value || 'all';
    const selected = courseId === 'all' ? pdfCache : pdfCache.filter((record) => record.id === courseId);
    const courses = selected
      .map((record) => ({ ...record, sections: sectionsOf(record) }))
      .filter((record) => record.sections.length);
    if (!courses.length) {
      target.innerHTML = '';
      setMessage('Ajoute un cours PDF dans « Mes cours » : la correction s’appuie sur ton cours.', 'error');
      return;
    }
    if (!String(td.text || '').trim()) {
      target.innerHTML = '';
      setMessage('Aucun texte détecté dans ce TD : impossible de le corriger automatiquement.', 'error');
      return;
    }
    if (!window.BQ_STUDY) {
      target.innerHTML = '';
      setMessage('Le moteur de correction local n’est pas disponible.', 'error');
      return;
    }

    const items = window.BQ_STUDY.buildCorrection(td.text, courses);
    if (!items.length) {
      target.innerHTML = '';
      setMessage('Aucune correspondance trouvée entre ce TD et tes cours. Vérifie la matière du TD.', 'error');
      return;
    }
    lastCorrection = { td, items };
    setMessage(items.length + ' question(s) corrigée(s) à partir de ' + courses.length + ' cours.', 'success');
    target.innerHTML = `
      <div class="correction-head">
        <strong>Correction de « ${escapeHtml(td.name)} »</strong>
        <div class="correction-head-actions">
          <span class="chip chip-indigo">${escapeHtml(td.subject || 'Général')}</span>
          <button type="button" class="btn btn-soft" id="correction-download">Télécharger la correction (PDF)</button>
        </div>
      </div>
      <ol class="correction-list">
        ${items.map((item) => `
          <li class="correction-item">
            <p class="correction-q">${escapeHtml(item.question)}</p>
            <p class="correction-a">${escapeHtml(item.guidance)}</p>
            <div class="correction-source-row">
              <span class="chip chip-mint">Fiabilité ~${item.confidence} %</span>
              <button type="button" class="source-link" data-lesson-pdf="${escapeHtml(item.source.pdfId)}" data-lesson-section="${escapeHtml(item.source.sectionId)}">
                Source : ${escapeHtml(item.source.pdfName)} — ${escapeHtml(item.source.sectionTitle)} (partie ~${item.source.page})
              </button>
            </div>
          </li>`).join('')}
      </ol>`;

    $$('[data-lesson-pdf]', target).forEach((button) => {
      button.addEventListener('click', () => openLessonSection(button.dataset.lessonPdf, button.dataset.lessonSection));
    });
    byId('correction-download')?.addEventListener('click', downloadCorrectionPdf);
  }

  function wireCorrection() {
    byId('correction-run')?.addEventListener('click', runCorrection);
    byId('correction-td')?.addEventListener('change', () => {
      const message = byId('correction-message');
      if (message) message.textContent = '';
    });
  }

  /* ---- Lecture d'une partie du cours, ouverte depuis une source ---- */
  let lessonPdfId = '';
  let lessonPage = 1;

  function openLessonSection(pdfId, sectionId) {
    const record = pdfCache.find((item) => item.id === pdfId);
    if (!record) {
      toast('Cours introuvable. Il a peut-être été supprimé.', 'error');
      return;
    }
    const sections = sectionsOf(record);
    if (!sections.length) {
      openPdf(pdfId);
      return;
    }
    const section = sections.find((item) => item.id === sectionId) || sections[0];
    lessonPdfId = pdfId;
    lessonPage = section.page || 1;
    const modal = byId('lesson-modal');
    const title = byId('lesson-title');
    const meta = byId('lesson-meta');
    const body = byId('lesson-body');
    if (title) title.textContent = record.name;
    if (meta) {
      meta.textContent = 'Partie ' + (section.index + 1) + ' · ' + section.title
        + ' · page ~' + section.page + ' · ' + (record.subject || 'Général');
    }
    if (body) {
      const lines = String(section.text || '').split('\n').filter(Boolean);
      const content = lines[0] === section.title ? lines.slice(1) : lines;
      body.innerHTML = '<h3>' + escapeHtml(section.title) + '</h3>'
        + content.map((line) => '<p>' + escapeHtml(line) + '</p>').join('');
    }
    if (modal) modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeLessonModal() {
    const modal = byId('lesson-modal');
    if (modal) modal.hidden = true;
    const otherOpen = $$('.modal').some((item) => item.id !== 'lesson-modal' && !item.hidden);
    if (!otherOpen) document.body.classList.remove('modal-open');
  }

  function wireLessonModal() {
    $$('#lesson-modal [data-close-modal]').forEach((element) => {
      element.addEventListener('click', closeLessonModal);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !byId('lesson-modal')?.hidden) closeLessonModal();
    });
    byId('lesson-open-pdf')?.addEventListener('click', () => {
      if (lessonPdfId) openPdf(lessonPdfId, lessonPage);
    });
  }

  /* ---------------------------------------------------------------
     11. Statistiques
     --------------------------------------------------------------- */
  const sortResults = (results) => results.slice().sort((first, second) =>
    second.correct - first.correct
    || second.percentage - first.percentage
    || (first.durationSeconds || 0) - (second.durationSeconds || 0));

  function getRankedResults(quizName = 'all') {
    const history = quizName === 'all'
      ? getHistory()
      : getHistory().filter((item) => item.name === quizName);
    return sortResults(history).map((item, index) => Object.assign({}, item, { position: index + 1 }));
  }

  function getQuestionStats() {
    const all = readJSON(KEYS.questionStats, {});
    const scope = currentUser()?.id || 'guest';
    const map = all && typeof all === 'object' ? all[scope] : null;
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  }

  function saveQuestionStats(map) {
    const all = readJSON(KEYS.questionStats, {});
    const next = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    next[currentUser()?.id || 'guest'] = map;
    writeJSON(KEYS.questionStats, next);
  }

  /** Agrège les réponses d'un quiz terminé pour les statistiques par matière. */
  function recordQuestionStats(pool, validated) {
    if (!currentUser()) return;
    const map = getQuestionStats();
    (pool || []).forEach((question, index) => {
      const chosen = validated ? validated[index] : null;
      if (chosen === null || chosen === undefined) return;
      const key = questionKey(question);
      const previous = map[key] || {};
      const isCorrect = chosen === question.answer;
      map[key] = {
        q: question.q || previous.q || '',
        subject: question.subject || previous.subject || 'Informatique',
        attempts: (Number(previous.attempts) || 0) + 1,
        correct: (Number(previous.correct) || 0) + (isCorrect ? 1 : 0),
        wrong: (Number(previous.wrong) || 0) + (isCorrect ? 0 : 1),
        last: new Date().toISOString(),
      };
    });
    saveQuestionStats(map);
  }

  /** Ne jamais mélanger les anciennes statistiques intégrées avec les questions PDF. */
  function scopedQuestionStats() {
    return window.ByteQuestScope
      ? window.ByteQuestScope.scopeQuestionStats(getQuestionStats(), allQuizItems(), questionKey, pdfCentric())
      : getQuestionStats();
  }

  function subjectStatsRows() {
    const rows = new Map();
    const ensure = (subject) => {
      if (!rows.has(subject)) rows.set(subject, { subject, cards: 0, understood: 0, attempts: 0, correct: 0 });
      return rows.get(subject);
    };
    const understood = getUnderstoodCards();

    allCards().forEach((card) => {
      const subject = card.subject || categoryLabel(card.category) || 'Informatique';
      const row = ensure(subject);
      row.cards += 1;
      if (understood.has(String(cardKey(card)))) row.understood += 1;
    });

    Object.values(scopedQuestionStats()).forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const row = ensure(item.subject || 'Informatique');
      row.attempts += Number(item.attempts) || 0;
      row.correct += Number(item.correct) || 0;
    });

    return Array.from(rows.values())
      .sort((first, second) => first.subject.localeCompare(second.subject, 'fr'));
  }

  function renderSubjectStats() {
    const table = byId('subject-stats-table');
    const list = byId('subject-stats-list');
    const empty = byId('subject-stats-empty');
    const weakTable = byId('weak-topics-table');
    const weakList = byId('weak-topics-list');
    const weakEmpty = byId('weak-topics-empty');
    if (!table || !list || !empty || !weakTable || !weakList || !weakEmpty) return;

    if (!currentUser()) {
      table.hidden = true;
      weakTable.hidden = true;
      empty.hidden = false;
      empty.textContent = t('stats.signedOut');
      weakEmpty.hidden = false;
      weakEmpty.textContent = t('stats.signedOut');
      return;
    }

    const rows = subjectStatsRows();
    table.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    empty.textContent = t('stats.subjects.empty');
    list.innerHTML = rows.map((row) => {
      const rate = row.attempts ? `${Math.round((row.correct / row.attempts) * 100)} %` : '—';
      return `
        <tr>
          <td><strong>${escapeHtml(row.subject)}</strong></td>
          <td>${row.attempts || '—'}</td>
          <td>${rate}</td>
          <td>${row.understood} / ${row.cards}</td>
        </tr>`;
    }).join('');

    const weak = Object.entries(scopedQuestionStats())
      .map(([key, item]) => ({ key, ...(item || {}) }))
      .filter((item) => (Number(item.wrong) || 0) > 0)
      .sort((first, second) =>
        (Number(second.wrong) || 0) - (Number(first.wrong) || 0)
        || (Number(first.correct) || 0) / Math.max(1, Number(first.attempts) || 1)
          - (Number(second.correct) || 0) / Math.max(1, Number(second.attempts) || 1)
        || String(first.q || '').localeCompare(String(second.q || ''), 'fr'))
      .slice(0, 8);

    weakTable.hidden = weak.length === 0;
    weakEmpty.hidden = weak.length > 0;
    weakEmpty.textContent = t('stats.weak.empty');
    weakList.innerHTML = weak.map((item) => {
      const attempts = Number(item.attempts) || 0;
      const rate = attempts ? `${Math.round(((Number(item.correct) || 0) / attempts) * 100)} %` : '—';
      return `
        <tr>
          <td title="${escapeHtml(item.q || '')}">${escapeHtml(item.q || '—')}</td>
          <td>${escapeHtml(item.subject || 'Informatique')}</td>
          <td>${Number(item.wrong) || 0}</td>
          <td>${rate}</td>
        </tr>`;
    }).join('');
  }

  const filiereName = (participant) => (participant.filiere || '').trim() || 'Filière non renseignée';

  function groupParticipantsByFiliere(participants) {
    const groups = new Map();
    participants.forEach((participant) => {
      const key = filiereName(participant);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(participant);
    });
    return Array.from(groups.entries()).sort((first, second) => first[0].localeCompare(second[0], 'fr'));
  }

  /** Une table de statistiques et une liste de participants par filière. */
  function renderFiliereStats() {
    const target = byId('filieres-stats');
    if (!target) return;
    const participants = getParticipants();
    if (!participants.length) {
      target.innerHTML = '<p class="empty-state">Aucun participant enregistré.</p>';
      return;
    }
    const history = getHistory();
    target.innerHTML = groupParticipantsByFiliere(participants).map(([filiere, members]) => `
      <section class="filiere-block">
        <header class="filiere-head">
          <strong>${escapeHtml(filiere)}</strong>
          <span class="chip chip-indigo">${members.length} participant${members.length > 1 ? 's' : ''}</span>
        </header>
        <div class="table-wrapper">
          <table class="history-table">
            <thead>
              <tr>
                <th scope="col">N°</th>
                <th scope="col">Participant</th>
                <th scope="col">Niveau</th>
                <th scope="col">Quiz</th>
                <th scope="col">Moyenne</th>
                <th scope="col">Meilleur</th>
              </tr>
            </thead>
            <tbody>
              ${members.map((participant) => {
                const results = history.filter((item) => item.participantId === participant.id);
                const average = results.length
                  ? Math.round(results.reduce((sum, item) => sum + item.percentage, 0) / results.length)
                  : null;
                const best = results.length ? Math.max(...results.map((item) => item.percentage)) : null;
                return '<tr>'
                  + '<td>' + escapeHtml(participant.number) + '</td>'
                  + '<td><strong>' + escapeHtml(participant.name) + '</strong></td>'
                  + '<td>' + escapeHtml(niveauLabel(participant.niveau) || '—') + '</td>'
                  + '<td>' + results.length + '</td>'
                  + '<td>' + (average === null ? '—' : average + ' %') + '</td>'
                  + '<td>' + (best === null ? '—' : best + ' %') + '</td>'
                  + '</tr>';
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`).join('');
  }

  function renderStats() {
    const card = byId('my-statistics');
    const table = byId('participant-statistics-list');
    const message = byId('stats-message');
    const history = getHistory();
    const user = currentUser();
    const mine = myHistory();

    if (message) {
      message.textContent = user
        ? (mine.length ? t('stats.live') : t('stats.startFirst'))
        : t('stats.signedOut');
    }

    if (card) {
      if (!user) {
        card.innerHTML = `<p>${escapeHtml(t('stats.signedOut'))}</p>`;
      } else {
        const average = mine.length
          ? Math.round(mine.reduce((sum, item) => sum + item.percentage, 0) / mine.length)
          : 0;
        const best = mine.length ? Math.max(...mine.map((item) => item.percentage)) : 0;
        card.innerHTML = `
          <div><strong>${escapeHtml(user.name)}</strong><span>${escapeHtml(t('stats.num'))} ${escapeHtml(user.number)}</span></div>
          <div><strong>${mine.length}</strong><span>${escapeHtml(t('stat.quizzes'))}</span></div>
          <div><strong>${average} %</strong><span>${escapeHtml(t('stat.average'))}</span></div>
          <div><strong>${best} %</strong><span>${escapeHtml(t('stat.best'))}</span></div>`;
      }
    }

    if (table) {
      table.innerHTML = history.length
        ? history.slice().reverse().map((item) => `
          <tr>
            <td>${escapeHtml(item.playerName || '—')}</td>
            <td>${escapeHtml(item.participantNumber ?? '—')}</td>
            <td>${escapeHtml(item.name)}</td>
            <td>${item.correct} / ${item.total}</td>
            <td><strong>${item.percentage} %</strong></td>
            <td>${escapeHtml(formatDate(item.date))}</td>
          </tr>`).join('')
        : `<tr><td colspan="6">${escapeHtml(t('stats.none'))}</td></tr>`;
    }

    renderFiliereStats();
    renderSubjectStats();
    updateRankingOptions();
  }

  function updateRankingOptions() {
    const select = byId('ranking-quiz');
    if (!select) return;
    const current = select.value || 'all';
    const names = [...new Set(getHistory().map((item) => item.name))];
    select.innerHTML = `<option value="all">${escapeHtml(t('rank.all'))}</option>`
      + names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    select.value = names.includes(current) ? current : 'all';
  }

  function renderLeaderboard() {
    const target = byId('player-leaderboard');
    if (!target) return;
    const results = getRankedResults(byId('ranking-quiz')?.value || 'all').slice(0, 20);
    target.innerHTML = results.length
      ? results.map((item) => `
        <tr>
          <td><strong>${item.position <= 3 ? ['🥇', '🥈', '🥉'][item.position - 1] : `#${item.position}`}</strong></td>
          <td>${escapeHtml(item.playerName || '—')}</td>
          <td>${item.correct} / ${item.total}</td>
          <td>${item.percentage} %</td>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(formatDuration(item.durationSeconds || 0))}</td>
        </tr>`).join('')
      : `<tr><td colspan="6">${escapeHtml(t('rank.none'))}</td></tr>`;
  }

  function renderParticipants() {
    const target = byId('participants-filieres');
    if (!target) return;
    const participants = getParticipants();
    if (!participants.length) {
      target.innerHTML = '<p class="empty-state">' + escapeHtml(t('participants.none')) + '</p>';
      return;
    }
    const history = getHistory();

    target.innerHTML = groupParticipantsByFiliere(participants).map(([filiere, members]) => `
      <section class="filiere-block">
        <header class="filiere-head">
          <strong>${escapeHtml(filiere)}</strong>
          <span class="chip chip-indigo">${members.length} participant${members.length > 1 ? 's' : ''}</span>
        </header>
        <div class="table-wrapper">
          <table class="history-table">
            <thead>
              <tr>
                <th scope="col">N°</th>
                <th scope="col">Nom</th>
                <th scope="col">Niveau</th>
                <th scope="col">Progression</th>
                <th scope="col">Quiz</th>
                <th scope="col">Score moyen</th>
                <th scope="col">Dernier score</th>
              </tr>
            </thead>
            <tbody>
              ${members.map((participant) => {
                const results = history.filter((item) => item.participantId === participant.id);
                const average = results.length
                  ? Math.round(results.reduce((sum, item) => sum + item.percentage, 0) / results.length)
                  : null;
                const last = results.length ? results[results.length - 1].percentage : null;
                return '<tr>'
                  + '<td>' + escapeHtml(participant.number) + '</td>'
                  + '<td><strong>' + escapeHtml(participant.name) + '</strong></td>'
                  + '<td>' + escapeHtml(niveauLabel(participant.niveau) || '—') + '</td>'
                  + '<td>' + (Number(participant.progress) || 0) + ' %</td>'
                  + '<td>' + results.length + '</td>'
                  + '<td>' + (average === null ? '—' : average + ' %') + '</td>'
                  + '<td>' + (last === null ? '—' : last + ' %') + '</td>'
                  + '</tr>';
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>`).join('');
  }

  /* ---------------------------------------------------------------
     12. Chrono de concentration
     Le temps affiché est le temps réellement écoulé (horodatages),
     jamais un simple compteur incrémenté chaque seconde.
     --------------------------------------------------------------- */
  const CYCLE_MS = 25 * 60 * 1000;

  const timerState = {
    running: false,
    startedAt: 0,
    accumulated: 0,
    lastFinished: false,
    tickId: null,
  };

  function getTimerSessions() {
    const sessions = readJSON(KEYS.timer, []);
    return Array.isArray(sessions) ? sessions : [];
  }

  function saveTimerSessions(sessions) {
    writeJSON(KEYS.timer, sessions.slice(-300));
  }

  const timerElapsed = () => timerState.accumulated
    + (timerState.running ? Date.now() - timerState.startedAt : 0);

  function persistTimerLive() {
    if (!timerState.running && timerState.accumulated === 0) {
      try { localStorage.removeItem(KEYS.timerLive); } catch (error) { /* ignore */ }
      return;
    }
    writeJSON(KEYS.timerLive, {
      running: timerState.running,
      startedAt: timerState.startedAt,
      accumulated: timerState.accumulated,
    });
  }

  function restoreTimer() {
    const live = readJSON(KEYS.timerLive, null);
    if (!live || typeof live !== 'object') return;
    const accumulated = Math.max(0, Number(live.accumulated) || 0);
    if (live.running) {
      /* Session interrompue par un rechargement : on conserve le temps écoulé
         et on demande à l'utilisateur de reprendre explicitement. */
      const startedAt = Number(live.startedAt) || Date.now();
      timerState.accumulated = accumulated + Math.max(0, Date.now() - startedAt);
      timerState.running = false;
    } else {
      timerState.accumulated = accumulated;
    }
  }

  function updateTimerDisplay() {
    const elapsed = timerElapsed();
    const display = byId('timer-display');
    if (display) display.textContent = formatClock(elapsed);

    const ring = byId('timer-ring');
    if (ring) {
      const circumference = 326.726;
      ring.style.strokeDashoffset = String(circumference - (circumference * (elapsed % CYCLE_MS)) / CYCLE_MS);
    }
    $('.timer-panel')?.classList.toggle('is-running', timerState.running);
  }

  function renderTimerButtons() {
    const { running } = timerState;
    const elapsed = timerElapsed();

    const start = byId('timer-start');
    if (start) start.hidden = running || elapsed > 0;
    const pause = byId('timer-pause');
    if (pause) { pause.hidden = !running; pause.disabled = !running; }
    const resume = byId('timer-resume');
    if (resume) resume.hidden = running || elapsed === 0;
    const stop = byId('timer-stop');
    if (stop) stop.disabled = !running && elapsed === 0;
    const reset = byId('timer-reset');
    if (reset) reset.disabled = elapsed === 0;

    const status = byId('timer-status');
    if (status) {
      status.textContent = running
        ? t('timer.status.running')
        : elapsed > 0
          ? t('timer.status.paused')
          : timerState.lastFinished ? t('timer.status.done') : t('timer.ready');
      status.className = `chip${running ? ' chip-mint' : elapsed > 0 ? ' chip-amber' : ''}`;
    }
  }

  const minutesOf = (seconds) => Math.round((seconds / 60) * 10) / 10;

  function timerTotals() {
    const user = currentUser();
    const sessions = getTimerSessions().filter((session) => !user || !session.userId || session.userId === user.id);
    const today = startOfDay();
    const weekStart = startOfDay();
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));

    let todaySeconds = 0;
    let weekSeconds = 0;
    let totalSeconds = 0;
    sessions.forEach((session) => {
      const when = new Date(session.endedAt || session.startedAt);
      if (Number.isNaN(when.getTime())) return;
      totalSeconds += session.seconds;
      if (when >= weekStart) weekSeconds += session.seconds;
      if (when >= today) todaySeconds += session.seconds;
    });

    return {
      today: minutesOf(todaySeconds),
      week: minutesOf(weekSeconds),
      total: minutesOf(totalSeconds),
    };
  }

  function renderTimerHistory() {
    const list = byId('timer-history');
    if (!list) return;
    const sessions = getTimerSessions().slice(-12).reverse();
    list.innerHTML = sessions.length
      ? sessions.map((session) => `
        <li>
          <span>${escapeHtml(formatDate(session.endedAt || session.startedAt))}</span>
          <strong>${escapeHtml(formatClock(session.seconds * 1000))}</strong>
        </li>`).join('')
      : `<li class="timer-history-empty">${escapeHtml(t('timer.none'))}</li>`;
  }

  function renderTimer() {
    updateTimerDisplay();
    renderTimerButtons();

    const totals = timerTotals();
    const set = (id, value) => {
      const el = byId(id);
      if (el) el.textContent = value;
    };
    const formatMinutes = (value) => value.toLocaleString(localeTag(), { maximumFractionDigits: 1 });
    set('timer-today', formatMinutes(totals.today));
    set('timer-week', formatMinutes(totals.week));
    set('timer-total', formatMinutes(totals.total));

    const foot = byId('timer-foot');
    if (foot) {
      foot.textContent = `${formatMinutes(totals.today)} ${t('timer.min.today')} · ${formatMinutes(totals.week)} ${t('timer.min.week')}`;
    }

    renderTimerHistory();
  }

  function startTicking() {
    if (timerState.tickId) clearInterval(timerState.tickId);
    timerState.tickId = setInterval(() => {
      if (timerState.running) updateTimerDisplay();
    }, 250);
  }

  function startTimer() {
    if (timerState.running) return;
    timerState.startedAt = Date.now();
    timerState.accumulated = 0;
    timerState.running = true;
    timerState.lastFinished = false;
    persistTimerLive();
    renderTimer();
    startTicking();
  }

  function pauseTimer() {
    if (!timerState.running) return;
    timerState.accumulated = timerElapsed();
    timerState.running = false;
    persistTimerLive();
    renderTimer();
  }

  function resumeTimer() {
    if (timerState.running) return;
    timerState.startedAt = Date.now();
    timerState.running = true;
    persistTimerLive();
    renderTimer();
    startTicking();
  }

  function resetTimer(silent) {
    timerState.running = false;
    timerState.accumulated = 0;
    timerState.startedAt = 0;
    timerState.lastFinished = false;
    persistTimerLive();
    renderTimer();
    if (!silent) toast(t('timer.reset'));
  }

  function stopTimer() {
    const elapsed = timerElapsed();
    if (elapsed < 1000) {
      resetTimer(true);
      return;
    }
    const seconds = Math.round(elapsed / 1000);
    const user = currentUser();
    const sessions = getTimerSessions();
    sessions.push({
      id: uid('focus'),
      userId: user ? user.id : '',
      startedAt: new Date(Date.now() - elapsed).toISOString(),
      endedAt: new Date().toISOString(),
      seconds,
    });
    saveTimerSessions(sessions);

    timerState.running = false;
    timerState.accumulated = 0;
    timerState.startedAt = 0;
    timerState.lastFinished = true;
    persistTimerLive();
    renderTimer();
    renderDashboard();
    toast(t('timer.saved', { duration: formatDuration(seconds) }), 'success');
  }

  function wireTimer() {
    byId('timer-start')?.addEventListener('click', startTimer);
    byId('timer-pause')?.addEventListener('click', pauseTimer);
    byId('timer-resume')?.addEventListener('click', resumeTimer);
    byId('timer-stop')?.addEventListener('click', stopTimer);
    byId('timer-reset')?.addEventListener('click', () => resetTimer(false));

    /* Revenir sur l'onglet réaffiche le temps réel, pas un compteur figé. */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && timerState.running) updateTimerDisplay();
    });
    window.addEventListener('focus', () => {
      if (timerState.running) updateTimerDisplay();
    });
  }

  /* ---------------------------------------------------------------
     13. Date d'examen
     --------------------------------------------------------------- */
  let calendarMonth = null;

  function calendarCursor() {
    if (!calendarMonth) {
      const now = new Date();
      calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    return calendarMonth;
  }

  function renderCalendar() {
    const grid = byId('cal-grid');
    if (!grid) return;
    const month = calendarCursor();

    const label = byId('cal-month');
    if (label) label.textContent = month.toLocaleDateString(localeTag(), { month: 'long', year: 'numeric' });

    const weekdays = byId('cal-weekdays');
    if (weekdays) {
      const format = new Intl.DateTimeFormat(localeTag(), { weekday: 'narrow' });
      // 1er janvier 2024 = lundi : sert de base pour la semaine commençant le lundi.
      weekdays.innerHTML = Array.from({ length: 7 }, (unused, index) =>
        `<span>${format.format(new Date(2024, 0, 1 + index))}</span>`).join('');
    }

    const saved = localStorage.getItem(KEYS.exam) || '';
    const parsed = saved ? new Date(`${saved}T00:00:00`) : null;
    const exam = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;

    const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const today = new Date();
    const cells = [];

    for (let index = 0; index < offset; index += 1) cells.push('<span class="cal-day is-empty"></span>');
    for (let day = 1; day <= total; day += 1) {
      const isExam = Boolean(exam)
        && exam.getFullYear() === month.getFullYear()
        && exam.getMonth() === month.getMonth()
        && exam.getDate() === day;
      const isToday = today.getFullYear() === month.getFullYear()
        && today.getMonth() === month.getMonth()
        && today.getDate() === day;
      const dayEvents = window.BQ_CLASSES
        ? window.BQ_CLASSES.eventsForDay(new Date(month.getFullYear(), month.getMonth(), day))
        : [];
      const dayLabel = dayEvents.map((item) => item.type + ' · ' + item.title + ' (' + item.className + ')').join(' — ');
      cells.push(`<span class="cal-day${isExam ? ' is-exam' : isToday ? ' is-today' : ''}${dayEvents.length ? ' has-class-event' : ''}"${dayLabel ? ` title="${escapeHtml(dayLabel)}"` : ''}>${day}${dayEvents.length ? '<i class="cal-day-dot" aria-hidden="true"></i>' : ''}</span>`);
    }
    grid.innerHTML = cells.join('');
  }

  function renderExam() {
    const input = byId('exam-date');
    const hint = byId('exam-hint');
    const saved = localStorage.getItem(KEYS.exam) || '';
    if (input && input.value !== saved) input.value = saved;

    const target = saved ? new Date(`${saved}T00:00:00`) : null;
    if (!target || Number.isNaN(target.getTime())) {
      if (hint) hint.textContent = t('exam.empty');
      renderCalendar();
      return;
    }

    const days = Math.ceil((startOfDay(target) - startOfDay()) / 86400000);
    if (hint) {
      hint.textContent = days > 1 ? t('exam.days', { n: days })
        : days === 1 ? t('exam.tomorrow')
          : days === 0 ? t('exam.today')
            : t('exam.past');
    }

    renderCalendar();
  }

  function shiftCalendar(months) {
    const month = calendarCursor();
    calendarMonth = new Date(month.getFullYear(), month.getMonth() + months, 1);
    renderCalendar();
  }

  function wireExam() {
    byId('exam-date')?.addEventListener('change', (event) => {
      const value = event.target.value;
      try {
        if (value) localStorage.setItem(KEYS.exam, value);
        else localStorage.removeItem(KEYS.exam);
      } catch (error) { /* ignore */ }

      const target = value ? new Date(`${value}T00:00:00`) : null;
      if (target && !Number.isNaN(target.getTime())) {
        calendarMonth = new Date(target.getFullYear(), target.getMonth(), 1);
      }
      renderExam();
    });

    byId('cal-prev')?.addEventListener('click', () => shiftCalendar(-1));
    byId('cal-next')?.addEventListener('click', () => shiftCalendar(1));
  }

  /* ---------------------------------------------------------------
     14. Défi du jour & notifications
     --------------------------------------------------------------- */
  function renderNotifications() {
    const list = byId('notif-list');
    if (!list) return;
    const read = readJSON(KEYS.notif, false);
    const mine = myHistory();
    const notifUser = currentUser() ? currentUser().id : (isAdmin() ? adminId : '');
    const classNotifs = window.BQ_CLASSES ? window.BQ_CLASSES.notificationsFor(notifUser) : [];
    const classUnread = window.BQ_CLASSES ? window.BQ_CLASSES.unreadCount(notifUser) : 0;
    const items = [
      { title: t('quiz.title'), sub: `${allQuizItems().length} ${t('quiz.questions')}` },
      { title: t('flash.title'), sub: `${Array.from(cardState.understood).filter((key) => allCards().some((card) => String(cardKey(card)) === String(key))).length} / ${allCards().length}` },
      {
        title: t('stats.title'),
        sub: mine.length ? `${Math.max(...mine.map((item) => item.percentage))} %` : t('progress.tip'),
      },
    ];

    const classRows = classNotifs.map((notif) => `
      <li><button type="button" class="notif-item" data-class-open="${escapeHtml(notif.classId)}">
        <span class="notif-dot is-class"></span>
        <span><strong>${escapeHtml(notif.className)}</strong><small>${escapeHtml(notif.text)}</small></span>
      </button></li>`).join('');

    list.innerHTML = classRows + items.map((item) => `
      <li><span class="notif-dot"></span><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.sub)}</small></span></li>`).join('');

    const badge = byId('notif-badge');
    if (badge) {
      const unreadCount = items.length + classUnread;
      badge.hidden = (Boolean(read) && classUnread === 0) || unreadCount === 0;
      badge.textContent = String(unreadCount);
    }
  }

  function wireNotifications() {
    const button = byId('notif-btn');
    const panel = byId('notif-panel');
    if (!button || !panel) return;

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    });

    document.addEventListener('click', (event) => {
      if (panel.hidden) return;
      if (panel.contains(event.target) || button.contains(event.target)) return;
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    });

    byId('notif-clear')?.addEventListener('click', () => {
      writeJSON(KEYS.notif, true);
      window.BQ_CLASSES?.clearNotifications(currentUser() ? currentUser().id : (isAdmin() ? adminId : ''));
      renderNotifications();
    });
  }

  /* ---------------------------------------------------------------
     15. Recherche & paramètres
     --------------------------------------------------------------- */
  function wireSearch() {
    const input = byId('search-input');
    const results = byId('search-results');
    if (!input || !results) return;

    /* Le libellé vient du menu visible : il reste juste même sans clé de traduction. */
    const items = () => MODULE_ORDER.map((name) => {
      const span = document.querySelector(`.nav-btn[data-module="${name}"] span`);
      const label = (span ? span.textContent : '').trim() || t(`menu.${name}`);
      return { name, label };
    });

    function renderResults(query) {
      /* Champ vidé : le panneau se referme au lieu de lister tous les modules. */
      if (!String(query || '').trim()) {
        results.hidden = true;
        results.innerHTML = '';
        return;
      }
      const needle = query.trim().toLowerCase();
      const matches = needle
        ? items().filter((item) => item.label.toLowerCase().includes(needle))
        : items();
      results.innerHTML = matches.length
        ? matches.map((item) => `<button type="button" data-module="${item.name}">${escapeHtml(item.label)}</button>`).join('')
        : `<p class="search-empty">${escapeHtml(t('search.none'))}</p>`;
      results.hidden = false;
    }

    input.addEventListener('focus', () => renderResults(input.value));
    input.addEventListener('input', () => renderResults(input.value));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { results.hidden = true; input.blur(); }
      if (event.key === 'Enter') $('button', results)?.click();
    });
    document.addEventListener('click', (event) => {
      if (results.contains(event.target) || input === event.target) return;
      results.hidden = true;
    });
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.focus();
      }
    });
  }

  const openModal = () => {
    const modal = byId('settings-modal');
    if (modal) modal.hidden = false;
    applyPrefs();
    renderNiveauSelects();
    renderSettingsIdentity();
    renderSettingsDataControls();
    renderBackupFilePicker();
    renderTrash();
  };

  function showSettingsDataMessage(text, tone) {
    const message = byId('settings-data-message');
    if (!message) return;
    message.className = `form-message${tone ? ` is-${tone}` : ''}`;
    message.textContent = text || '';
  }

  /** Rappelle l'identité choisie à l'inscription, sans champ de ressaisie. */
  function renderSettingsIdentity() {
    const user = currentUser();
    const identity = {
      name: user?.name || (adminActive ? adminName() : ''),
      statut: user ? statutLabel(user.statut) : (adminActive ? 'Professeur' : ''),
      filiere: user?.filiere || getFiliere(),
      niveau: niveauLabel(user?.niveau || getNiveau()),
    };
    Object.entries(identity).forEach(([key, value]) => {
      const element = byId(`settings-id-${key}`);
      if (element) element.textContent = value || '—';
    });
    const edit = byId('profile-edit');
    if (edit) edit.disabled = !identity.name;
  }

  /** Aligne la filière et le niveau de tous les cours / TD du compte. */
  async function syncOwnedFileMetadata(filiere, niveau) {
    const owner = pdfScope();
    try {
      const [pdfs, tds] = await Promise.all([listPdfs(), listTds()]);
      const outdatedPdfs = pdfs.filter((record) => record.filiere !== filiere || record.niveau !== niveau);
      for (const record of outdatedPdfs) {
        await savePdf({ ...record, owner, filiere, niveau });
      }
      const outdatedTds = tds.filter((record) => record.filiere !== filiere || record.niveau !== niveau);
      for (const record of outdatedTds) {
        await saveTd({ ...record, owner, filiere, niveau });
      }
      if (outdatedPdfs.length || outdatedTds.length) {
        await refreshPdfCache();
        await refreshTdCache();
        renderPdfViews();
        renderTds();
        renderCorrectionOptions();
      }
    } catch (error) {
      console.warn('Mise à jour des métadonnées impossible :', error);
    }
  }

  /* ---------------------------------------------------------------
     15 bis. Téléchargement des fichiers et corbeille
     --------------------------------------------------------------- */

  /** Télécharge un cours PDF personnel tel quel. */
  function downloadPdfFile(id) {
    const record = ownPdf(id);
    if (!record || !(record.blob instanceof Blob)) {
      toast('Ce cours est introuvable.', 'error');
      return;
    }
    downloadBlob(record.blob, safeZipName(record.name) + '.pdf');
    toast('Cours téléchargé.', 'success');
  }

  /** Télécharge un TD personnel tel quel. */
  function downloadTdFile(id) {
    const record = ownTd(id);
    if (!record || !(record.blob instanceof Blob)) {
      toast('Ce TD est introuvable.', 'error');
      return;
    }
    downloadBlob(record.blob, safeZipName(record.name) + '.pdf');
    toast('TD téléchargé.', 'success');
  }

  /** Échappe une chaîne pour un flux PDF (encodage WinAnsi). */
  function pdfEscape(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .replace(/[\u00a0\t]/g, ' ')
      .replace(/[\u2018\u2019\u201a]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/[^\x20-\xFF]/g, '?');
  }

  /** Découpe un texte en lignes d'au plus `width` caractères. */
  function pdfWrap(text, width) {
    const lines = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) { lines.push(''); return; }
      let line = '';
      words.forEach((word) => {
        if (!line.length) { line = word; return; }
        if ((line + ' ' + word).length <= width) { line += ' ' + word; return; }
        lines.push(line);
        line = word;
      });
      if (line.length) lines.push(line);
    });
    return lines;
  }

  /** Construit un PDF de texte (Helvetica) sans dépendance externe. */
  function buildTextPdf({ title = 'Document', subtitle = '', lines = [] } = {}) {
    const LEFT = 48;
    const TOP = 793;
    const content = [];
    pdfWrap(title, 58).forEach((line) => content.push({ text: line, font: 'F2', size: 16, lead: 21 }));
    if (subtitle) {
      pdfWrap(subtitle, 92).forEach((line) => content.push({ text: line, font: 'F1', size: 10, lead: 14 }));
    }
    content.push({ text: '', font: 'F1', size: 11, lead: 10 });
    lines.forEach((line) => {
      const parts = pdfWrap(line, 96);
      if (!parts.length) { content.push({ text: '', font: 'F1', size: 11, lead: 11 }); return; }
      parts.forEach((part) => content.push({ text: part, font: 'F1', size: 11, lead: 15 }));
    });

    const pages = [];
    let page = [];
    let height = 0;
    content.forEach((entry) => {
      if (height + entry.lead > TOP - 60 && page.length) {
        pages.push(page);
        page = [];
        height = 0;
      }
      page.push(entry);
      height += entry.lead;
    });
    if (page.length || !pages.length) pages.push(page);

    const objects = [];
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const pageIds = [];
    let nextId = 5;

    pages.forEach((entries, index) => {
      const pageId = nextId++;
      const contentId = nextId++;
      pageIds.push(pageId);
      objects[pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] '
        + '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + contentId + ' 0 R >>';
      let y = TOP;
      const commands = [];
      entries.forEach((entry) => {
        if (entry.text) {
          commands.push('BT /' + entry.font + ' ' + entry.size + ' Tf 1 0 0 1 '
            + LEFT + ' ' + y.toFixed(2) + ' Tm (' + pdfEscape(entry.text) + ') Tj ET');
        }
        y -= entry.lead;
      });
      commands.push('BT /F1 8 Tf 1 0 0 1 ' + LEFT + ' 30 Tm (ByteQuest - page '
        + (index + 1) + '/' + pages.length + ') Tj ET');
      const stream = commands.join('\n');
      objects[contentId] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream';
    });

    objects[2] = '<< /Type /Pages /Kids ['
      + pageIds.map((id) => id + ' 0 R').join(' ') + '] /Count ' + pageIds.length + ' >>';

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    for (let id = 1; id < objects.length; id += 1) {
      offsets[id] = pdf.length;
      pdf += id + ' 0 obj\n' + objects[id] + '\nendobj\n';
    }
    const startxref = pdf.length;
    pdf += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
    for (let id = 1; id < objects.length; id += 1) {
      pdf += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
    }
    pdf += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n'
      + startxref + '\n%%EOF';

    const bytes = new Uint8Array(pdf.length);
    for (let index = 0; index < pdf.length; index += 1) {
      bytes[index] = pdf.charCodeAt(index) & 0xFF;
    }
    return new Blob([bytes], { type: 'application/pdf' });
  }

  /** Reconstruit la correction d'un TD à partir des cours disponibles. */
  function correctionItemsFor(record) {
    if (!window.BQ_STUDY || !record || !String(record.text || '').trim()) return [];
    const courses = pdfCache
      .map((item) => ({ ...item, sections: sectionsOf(item) }))
      .filter((item) => item.sections.length);
    if (!courses.length) return [];
    try {
      return window.BQ_STUDY.buildCorrection(record.text, courses) || [];
    } catch (error) {
      return [];
    }
  }

  /** PDF lisible de la correction d'un TD. */
  function correctionPdfBlob(record, items) {
    const lines = [
      'TD : ' + (record.name || 'Sans titre'),
      'Matière : ' + (record.subject || 'Général')
        + ' · Filière : ' + (record.filiere || 'non renseignée'),
      'Correction générée depuis tes cours PDF de ByteQuest.',
      '',
    ];
    items.forEach((item, index) => {
      lines.push((index + 1) + '. ' + item.question);
      lines.push('Réponse / méthode : ' + item.guidance);
      if (item.source) {
        lines.push('Source : ' + item.source.pdfName + ' — ' + item.source.sectionTitle
          + ' (partie ~' + item.source.page + ')');
      }
      lines.push('Fiabilité : ~' + item.confidence + ' %');
      lines.push('');
    });
    return buildTextPdf({
      title: 'Correction — ' + (record.name || 'TD'),
      subtitle: 'ByteQuest · ' + (record.subject || 'Général') + ' · '
        + new Date().toLocaleDateString('fr-FR'),
      lines,
    });
  }

  let lastCorrection = null;

  /** Télécharge la correction affichée dans l'espace TD & Corrections. */
  function downloadCorrectionPdf() {
    if (!lastCorrection) {
      toast('Aucune correction affichée : lance d’abord « Corriger ce TD ».', 'error');
      return;
    }
    downloadBlob(
      correctionPdfBlob(lastCorrection.td, lastCorrection.items),
      'correction-' + safeZipName(lastCorrection.td.name) + '.pdf',
    );
    logActivity('Correction téléchargée', lastCorrection.td.name);
    toast('Correction téléchargée.', 'success');
  }

  /** Liste les cours et TD présents dans la corbeille. */
  async function trashItems() {
    try {
      const [pdfs, tds] = await Promise.all([listPdfs(), listTds()]);
      return [
        ...pdfs.filter((record) => record && record.trashedAt)
          .map((record) => ({ ...record, kind: 'pdf' })),
        ...tds.filter((record) => record && record.trashedAt)
          .map((record) => ({ ...record, kind: 'td' })),
      ].sort((first, second) => String(second.trashedAt).localeCompare(String(first.trashedAt)));
    } catch (error) {
      return [];
    }
  }

  function showTrashMessage(text, tone) {
    const message = byId('trash-message');
    if (!message) return;
    message.className = 'form-message' + (tone ? ' is-' + tone : '');
    message.textContent = text || '';
  }

  /** Déplace un cours dans la corbeille. */
  async function trashPdf(id) {
    const record = ownPdf(id);
    if (!record) return false;
    await savePdf({ ...record, trashedAt: new Date().toISOString() });
    const all = readJSON(KEYS.activePdf, {});
    if (all && typeof all === 'object' && all[pdfScope()] === id) {
      delete all[pdfScope()];
      writeJSON(KEYS.activePdf, all);
    }
    clearFlagsForPdf(id);
    await refreshPdfCache();
    renderPdfViews();
    renderFlags();
    renderCorrectionOptions();
    resetCorrectionView();
    renderTrash();
    return true;
  }

  /** Déplace un TD dans la corbeille. */
  async function trashTd(id) {
    const record = ownTd(id);
    if (!record) return false;
    await saveTd({ ...record, trashedAt: new Date().toISOString() });
    await refreshTdCache();
    renderTds();
    renderCorrectionOptions();
    resetCorrectionView();
    renderTrash();
    return true;
  }

  /** Restaure un élément de la corbeille exactement à sa place d'origine. */
  async function restoreTrashItem(kind, id) {
    try {
      const records = kind === 'td' ? await listTds() : await listPdfs();
      const record = records.find((item) => item && item.id === id && item.trashedAt);
      if (!record) {
        showTrashMessage('Élément introuvable dans la corbeille.', 'error');
        return;
      }
      const restored = { ...record };
      delete restored.trashedAt;
      if (kind === 'td') await saveTd(restored);
      else await savePdf(restored);
      await refreshPdfCache();
      await refreshTdCache();
      renderPdfViews();
      renderTds();
      renderCorrectionOptions();
      renderTrash();
      logActivity('Restauration depuis la corbeille', record.name || '');
      showTrashMessage(kind === 'td'
        ? 'TD restauré dans « TD ».'
        : 'Cours restauré dans « Mes cours ».', 'success');
      toast('Élément restauré.', 'success');
    } catch (error) {
      showTrashMessage('Restauration impossible.', 'error');
    }
  }

  /** Efface définitivement un élément de la corbeille (irréversible). */
  async function purgeTrashItem(kind, id) {
    if (!window.confirm('Supprimer définitivement cet élément ? Il sera impossible de le récupérer.')) return;
    try {
      if (kind === 'td') {
        await deleteTd(id);
      } else {
        await deletePdf(id);
        clearFlagsForPdf(id);
      }
      await refreshPdfCache();
      await refreshTdCache();
      renderPdfViews();
      renderTds();
      renderCorrectionOptions();
      renderTrash();
      logActivity('Suppression définitive', kind === 'td' ? 'TD' : 'Cours');
      showTrashMessage('Élément supprimé définitivement.', 'success');
    } catch (error) {
      showTrashMessage('Suppression impossible.', 'error');
    }
  }

  async function emptyTrash() {
    const items = await trashItems();
    if (!items.length) {
      showTrashMessage('La corbeille est déjà vide.', 'info');
      return;
    }
    if (!window.confirm('Vider la corbeille ? Les ' + items.length
      + ' élément(s) seront effacés définitivement et ne pourront plus être récupérés.')) return;
    try {
      for (const item of items) {
        if (item.kind === 'td') {
          await deleteTd(item.id);
        } else {
          await deletePdf(item.id);
          clearFlagsForPdf(item.id);
        }
      }
      await refreshPdfCache();
      await refreshTdCache();
      renderPdfViews();
      renderTds();
      renderCorrectionOptions();
      renderTrash();
      logActivity('Corbeille vidée', items.length + ' élément(s)');
      showTrashMessage('Corbeille vidée définitivement.', 'success');
      toast('Corbeille vidée.', 'success');
    } catch (error) {
      showTrashMessage('Suppression impossible.', 'error');
    }
  }

  /** Affiche la corbeille dans les paramètres. */
  async function renderTrash() {
    const list = byId('trash-list');
    if (!list) return;
    const items = await trashItems();
    const count = byId('trash-count');
    if (count) count.textContent = items.length + ' élément' + (items.length > 1 ? 's' : '');
    const empty = byId('trash-empty');
    if (empty) empty.hidden = items.length > 0;
    const emptyButton = byId('trash-empty-btn');
    if (emptyButton) emptyButton.disabled = !items.length;

    list.innerHTML = items.map((item) => {
      const date = new Date(item.trashedAt);
      const when = Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleDateString(localeTag(), { day: '2-digit', month: 'short', year: 'numeric' });
      const kind = item.kind === 'td' ? 'td' : 'pdf';
      return `
        <article class="trash-item">
          <span class="trash-badge${kind === 'td' ? ' is-td' : ''}" aria-hidden="true">${kind === 'td' ? 'TD' : 'PDF'}</span>
          <div class="trash-meta">
            <strong>${escapeHtml(item.name || 'Sans titre')}</strong>
            <small>${escapeHtml(item.subject || 'Général')} · supprimé le ${escapeHtml(when)}</small>
          </div>
          <div class="trash-actions-inline">
            <button type="button" class="link-btn" data-trash-restore="${escapeHtml(item.id)}" data-trash-kind="${kind}">Restaurer</button>
            <button type="button" class="link-btn is-danger" data-trash-purge="${escapeHtml(item.id)}" data-trash-kind="${kind}">Supprimer définitivement</button>
          </div>
        </article>`;
    }).join('');

    $$('[data-trash-restore]', list).forEach((button) => {
      button.addEventListener('click', () => restoreTrashItem(button.dataset.trashKind, button.dataset.trashRestore));
    });
    $$('[data-trash-purge]', list).forEach((button) => {
      button.addEventListener('click', () => purgeTrashItem(button.dataset.trashKind, button.dataset.trashPurge));
    });
  }

  function renderSettingsDataControls() {
    const user = currentUser();
    const pdfButton = byId('settings-clear-pdfs');
    const scoreButton = byId('settings-clear-scores');
    const message = byId('settings-data-message');
    if (pdfButton) pdfButton.disabled = !user || pdfCache.length === 0;
    if (scoreButton) scoreButton.disabled = !user;
    if (message && !user) {
      message.className = 'form-message';
      message.textContent = t('settings.personal.login');
    } else if (message && message.textContent === t('settings.personal.login')) {
      message.textContent = '';
    }
  }

  async function clearMyPdfs() {
    const user = currentUser();
    if (!user) return;
    if (!window.confirm(t('settings.personal.pdfs.confirm'))) return;
    try {
      const records = await listPdfs();
      if (!records.length) {
        showSettingsDataMessage(t('settings.personal.pdfs.none'), 'info');
        return;
      }
      for (const record of records.filter((item) => item && !item.trashedAt)) {
        /* Suppression réversible : le cours part dans la corbeille. */
        await savePdf({ ...record, trashedAt: new Date().toISOString() });
      }
      const flagStore = getFlagStore();
      delete flagStore[pdfScope()];
      writeJSON(KEYS.flags, flagStore);
      const active = readJSON(KEYS.activePdf, {});
      if (active && typeof active === 'object' && !Array.isArray(active)) {
        delete active[pdfScope()];
        writeJSON(KEYS.activePdf, active);
      }
      pdfCache = [];
      await refreshPdfCache();
      renderPdfViews();
      renderCorrectionOptions();
      resetCorrectionView();
      logActivity('Suppression de mes PDF', `${records.length} PDF · ${user.name} (corbeille)`);
      renderTrash();
      showSettingsDataMessage(`${records.length} cours déplacé(s) dans la corbeille.`, 'success');
      toast(`${records.length} cours déplacé(s) dans la corbeille.`, 'success');
    } catch (error) {
      showSettingsDataMessage(t('settings.personal.error'), 'error');
    }
  }

  function resetMyScores() {
    const user = currentUser();
    if (!user) return;
    if (!window.confirm(t('settings.personal.scores.confirm'))) return;

    writeJSON(KEYS.history, getHistory().filter((item) => item.participantId !== user.id));

    const stats = readJSON(KEYS.questionStats, {});
    if (stats && typeof stats === 'object' && !Array.isArray(stats)) {
      delete stats[user.id];
      writeJSON(KEYS.questionStats, stats);
    }
    const srs = readJSON(KEYS.srs, {});
    if (srs && typeof srs === 'object' && !Array.isArray(srs)) {
      delete srs[user.id];
      writeJSON(KEYS.srs, srs);
    }
    const cards = readJSON(KEYS.cards, {});
    if (cards && typeof cards === 'object' && !Array.isArray(cards)) {
      delete cards[user.id];
      writeJSON(KEYS.cards, cards);
    }
    saveTimerSessions(getTimerSessions().filter((session) => session.userId !== user.id));

    resetPrivateViews();
    renderTimer();
    renderSettingsDataControls();
    logActivity('Réinitialisation des scores', user.name);
    showSettingsDataMessage(t('settings.personal.scores.done'), 'success');
    toast(t('settings.personal.scores.done'), 'success');
  }

  const closeModal = () => {
    const modal = byId('settings-modal');
    if (modal) modal.hidden = true;
  };

  function wireSettings() {
    byId('settings-btn')?.addEventListener('click', openModal);
    $$('[data-close-modal]').forEach((element) => element.addEventListener('click', closeModal));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeModal();
    });

    ['lang-select', 'gate-lang-select'].forEach((id) => {
      byId(id)?.addEventListener('change', (event) => {
        applyLanguage(event.target.value);
        toast(t('settings.language'), 'success');
      });
    });

    $$('#theme-group button').forEach((button) => {
      button.addEventListener('click', () => {
        savePrefs({ theme: button.dataset.theme });
        toast(t('settings.theme'), 'success');
      });
    });
    byId('contrast-toggle')?.addEventListener('change', (event) => savePrefs({ contrast: event.target.checked }));
    byId('serif-toggle')?.addEventListener('change', (event) => savePrefs({ serif: event.target.checked }));
    byId('admin-timeout')?.addEventListener('change', (event) => {
      savePrefs({ timeout: Number(event.target.value) });
      restartIdleWatch();
    });
    byId('settings-clear-pdfs')?.addEventListener('click', clearMyPdfs);
    byId('settings-clear-scores')?.addEventListener('click', resetMyScores);
    byId('profile-edit')?.addEventListener('click', openOnboarding);

    /* Téléchargement sélectif : uniquement les fichiers cochés. */
    byId('backup-file-list')?.addEventListener('change', updateBackupSelection);
    byId('backup-select-all')?.addEventListener('click', () => {
      $$('#backup-file-list [data-backup-file]').forEach((input) => { input.checked = true; });
      updateBackupSelection();
    });
    byId('backup-select-none')?.addEventListener('click', () => {
      $$('#backup-file-list [data-backup-file]').forEach((input) => { input.checked = false; });
      updateBackupSelection();
    });
    byId('backup-download-selection')?.addEventListener('click', downloadBackupSelection);

    /* Bloc Sauvegarde des paramètres : mêmes actions que le tableau de bord. */
    byId('settings-export')?.addEventListener('click', () => downloadBackup());
    byId('settings-import')?.addEventListener('click', () => byId('settings-import-file')?.click());
    byId('settings-export-zip')?.addEventListener('click', () => downloadZipBackup());
    byId('settings-import-zip')?.addEventListener('click', () => byId('settings-zip-file')?.click());
    byId('settings-import-file')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) restoreBackup(file);
      event.target.value = '';
    });
    byId('settings-zip-file')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) restoreZipBackup(file);
      event.target.value = '';
    });
    byId('trash-empty-btn')?.addEventListener('click', emptyTrash);
  }

  /* ---------------------------------------------------------------
     Guide d'utilisation : sommaires, sections dépliables et recherche
     --------------------------------------------------------------- */
  function wireHelpGuide() {
    const modal = byId('guide-modal');
    if (!modal) return;
    const search = byId('guide-search');
    const status = byId('guide-search-status');
    const empty = byId('guide-empty');
    const sections = $$('.guide-section', modal);
    const defaultOpen = new Map(sections.map((section) => [section, section.open]));
    let previousQuery = '';

    const normalise = (value) => String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    /** Affiche les sections qui contiennent la recherche et ouvre leurs réponses. */
    function filterSections(raw) {
      const needle = normalise(raw).trim();
      const searching = needle.length > 0;
      let matches = 0;
      sections.forEach((section) => {
        const match = !searching || normalise(section.textContent).includes(needle);
        section.hidden = !match;
        if (!match) {
          section.open = false;
          return;
        }
        matches += 1;
        section.open = searching ? true : (previousQuery ? defaultOpen.get(section) : section.open);
      });
      if (empty) empty.hidden = !searching || matches > 0;
      if (status) {
        status.textContent = searching
          ? (matches ? matches + ' section(s) pour « ' + raw.trim() + ' »' : 'Aucune section ne correspond à cette recherche.')
          : '';
      }
      previousQuery = needle;
    }

    function openGuide() {
      modal.hidden = false;
      document.body.classList.add('modal-open');
      if (search) search.value = '';
      filterSections('');
      window.requestAnimationFrame(() => search?.focus({ preventScroll: true }));
    }

    function closeGuide() {
      modal.hidden = true;
      const otherOpen = $$('.modal').some((item) => item.id !== 'guide-modal' && !item.hidden);
      if (!otherOpen) document.body.classList.remove('modal-open');
      byId('help-guide-open')?.focus({ preventScroll: true });
    }

    byId('help-guide-open')?.addEventListener('click', openGuide);
    $$('[data-guide-close]', modal).forEach((element) => element.addEventListener('click', closeGuide));

    if (search) {
      search.addEventListener('input', () => filterSections(search.value));
      search.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !search.value) return;
        event.stopPropagation();
        search.value = '';
        filterSections('');
      });
    }

    modal.addEventListener('click', (event) => {
      const jump = event.target.closest('[data-guide-jump]');
      if (!jump) return;
      const target = byId(jump.dataset.guideJump);
      if (!target || !target.classList.contains('guide-section')) return;
      if (search) search.value = '';
      filterSections('');
      target.hidden = false;
      target.open = true;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.hidden) closeGuide();
    });
  }

  /* Verrouillage de session après inactivité */
  let idleTimer = null;

  function restartIdleWatch() {
    if (idleTimer) clearTimeout(idleTimer);
    restartAdminIdleWatch();
    const minutes = Number(getPrefs().timeout) || 0;
    if (!minutes || !currentUser()) return;
    idleTimer = setTimeout(() => {
      if (!currentUser()) return;
      setSession(null);
      resetPrivateViews();
      lockToGate(true);
      toast(t('toast.sessionEnd'), 'error');
    }, minutes * 60000);
  }

  function wireIdleWatch() {
    ['click', 'keydown', 'touchstart', 'scroll'].forEach((eventName) => {
      document.addEventListener(eventName, restartIdleWatch, { passive: true });
    });
    restartIdleWatch();
  }

  /* ---------------------------------------------------------------
     16. Sauvegarde / restauration
     --------------------------------------------------------------- */
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let value = 0; value < 256; value += 1) {
      let current = value;
      for (let bit = 0; bit < 8; bit += 1) {
        current = current & 1 ? 0xEDB88320 ^ (current >>> 1) : current >>> 1;
      }
      table[value] = current >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let index = 0; index < bytes.length; index += 1) {
      crc = CRC_TABLE[(crc ^ bytes[index]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  const safeZipName = (value) => String(value || 'cours')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'cours';

  /** Construit une archive ZIP « store » minimale, sans dépendance externe. */
  function makeZip(files) {
    const chunks = [];
    const central = [];
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9)
      | ((now.getMonth() + 1) << 5) | now.getDate();
    let offset = 0;

    files.forEach((file) => {
      const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
      const name = new TextEncoder().encode(file.name);
      const crc = crc32(data);

      const local = new Uint8Array(30 + name.length);
      const localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034B50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, dosTime, true);
      localView.setUint16(12, dosDate, true);
      localView.setUint32(14, crc, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, name.length, true);
      localView.setUint16(28, 0, true);
      local.set(name, 30);
      chunks.push(local, data);

      const entry = new Uint8Array(46 + name.length);
      const entryView = new DataView(entry.buffer);
      entryView.setUint32(0, 0x02014B50, true);
      entryView.setUint16(4, 20, true);
      entryView.setUint16(6, 20, true);
      entryView.setUint16(8, 0x0800, true);
      entryView.setUint16(10, 0, true);
      entryView.setUint16(12, dosTime, true);
      entryView.setUint16(14, dosDate, true);
      entryView.setUint32(16, crc, true);
      entryView.setUint32(20, data.length, true);
      entryView.setUint32(24, data.length, true);
      entryView.setUint16(28, name.length, true);
      entryView.setUint16(30, 0, true);
      entryView.setUint16(32, 0, true);
      entryView.setUint16(34, 0, true);
      entryView.setUint16(36, 0, true);
      entryView.setUint32(38, 0, true);
      entryView.setUint32(42, offset, true);
      entry.set(name, 46);
      central.push(entry);
      offset += local.length + data.length;
    });

    const centralSize = central.reduce((sum, entry) => sum + entry.length, 0);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054B50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, offset, true);
    endView.setUint16(20, 0, true);
    chunks.push(...central, end);
    return new Blob(chunks, { type: 'application/zip' });
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** Lit les entrées d'une archive ZIP (store ou deflate). */
  async function readZip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    let eocd = -1;
    const stop = Math.max(0, bytes.length - 65557);
    for (let index = bytes.length - 22; index >= stop; index -= 1) {
      if (view.getUint32(index, true) === 0x06054B50) { eocd = index; break; }
    }
    if (eocd < 0) throw new Error('zip-end');

    const total = view.getUint16(eocd + 10, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    const entries = {};
    let cursor = centralOffset;

    for (let index = 0; index < total; index += 1) {
      if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014B50) {
        throw new Error('zip-entry');
      }
      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      if (flags & 0x1) throw new Error('zip-encrypted');

      const name = new TextDecoder('utf-8').decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034B50) {
        throw new Error('zip-local');
      }
      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      if (start + compressedSize > bytes.length) throw new Error('zip-data');
      const raw = bytes.subarray(start, start + compressedSize);
      entries[name] = method === 0 ? raw.slice() : method === 8 ? await inflateRaw(raw) : null;
      if (!entries[name]) throw new Error('zip-method');
      cursor += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }

  /* Clés strictement réservées à l'administration : jamais dans une sauvegarde d'élève. */
  const BACKUP_ADMIN_KEYS = new Set([
    KEYS.admins, KEYS.adminKey, KEYS.adminSession, KEYS.activity,
    KEYS.hiddenQuestions, KEYS.session, KEYS.timerLive, KEYS.authLock,
  ]);

  const backupMaps = () => [
    KEYS.notes, KEYS.cards, KEYS.srs, KEYS.questionStats, KEYS.flags,
    KEYS.activePdf, KEYS.filiere, KEYS.niveau, KEYS.statut,
  ];

  /** Sauvegarde complète (admin / page d'accueil) ou limitée au compte connecté. */
  function collectBackup(full = false) {
    const data = {};
    Object.values(KEYS).forEach((key) => {
      const raw = localStorage.getItem(key);
      if (raw !== null) data[key] = raw;
    });
    const scope = currentUser()?.id || '';
    if (full || !scope) {
      return { app: 'ByteQuest', version: 3, exportedAt: new Date().toISOString(), data };
    }

    const maps = backupMaps();
    const personal = {};
    Object.entries(data).forEach(([key, raw]) => {
      if (BACKUP_ADMIN_KEYS.has(key)) return;
      if (key === KEYS.participants) {
        try {
          const list = JSON.parse(raw);
          personal[key] = JSON.stringify(Array.isArray(list) ? list.filter((item) => item && item.id === scope) : []);
        } catch (error) { /* entrée illisible : ignorée */ }
        return;
      }
      if (key === KEYS.history || key === KEYS.timer) {
        try {
          const list = JSON.parse(raw);
          const field = key === KEYS.history ? 'participantId' : 'userId';
          personal[key] = JSON.stringify(Array.isArray(list) ? list.filter((item) => item && item[field] === scope) : []);
        } catch (error) { /* entrée illisible : ignorée */ }
        return;
      }
      if (maps.includes(key)) {
        try {
          const map = JSON.parse(raw);
          if (!map || typeof map !== 'object' || Array.isArray(map)) return;
          if (!Object.prototype.hasOwnProperty.call(map, scope)) return;
          personal[key] = JSON.stringify({ [scope]: map[scope] });
        } catch (error) { /* entrée illisible : ignorée */ }
        return;
      }
      personal[key] = raw;
    });
    return { app: 'ByteQuest', version: 3, exportedAt: new Date().toISOString(), data: personal };
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function downloadBackup(admin = false) {
    const blob = new Blob([JSON.stringify(collectBackup(admin || isAdmin()), null, 2)], { type: 'application/json' });
    downloadBlob(blob, `bytequest-sauvegarde-${todayKey()}.json`);
    toast(t('toast.exported'), 'success');
    if (admin) logActivity('Export sauvegarde', 'Base locale complète');
  }

  async function downloadZipBackup() {
    try {
      const records = (await listPdfs()).filter((record) => record && !record.trashedAt);
      const tds = (await listTds()).filter((record) => record && !record.trashedAt);
      const pdfs = [];
      const tdFiles = [];
      const corrections = [];
      const files = [];
      for (const [index, record] of records.entries()) {
        if (!record || !(record.blob instanceof Blob)) continue;
        const path = `pdfs/${String(index + 1).padStart(2, '0')}-${safeZipName(record.name)}.pdf`;
        const metadata = { ...record, zipPath: path };
        delete metadata.blob;
        pdfs.push(metadata);
        files.push({ name: path, data: new Uint8Array(await record.blob.arrayBuffer()) });
      }
      for (const [index, record] of tds.entries()) {
        if (!record || !(record.blob instanceof Blob)) continue;
        const path = `tds/${String(index + 1).padStart(2, '0')}-${safeZipName(record.name)}.pdf`;
        const metadata = { ...record, zipPath: path };
        delete metadata.blob;
        tdFiles.push(metadata);
        files.push({ name: path, data: new Uint8Array(await record.blob.arrayBuffer()) });
      }

      /* Corrections des TD : PDF lisibles, inclus dans l'archive. */
      for (const record of tds) {
        const items = correctionItemsFor(record);
        if (!items.length) continue;
        const path = `corrections/${safeZipName(record.name)}-correction.pdf`;
        const blob = correctionPdfBlob(record, items);
        corrections.push({ tdId: record.id, tdName: record.name, zipPath: path });
        files.push({ name: path, data: new Uint8Array(await blob.arrayBuffer()) });
      }

      const payload = collectBackup(isAdmin());
      payload.pdfs = pdfs;
      payload.tds = tdFiles;
      payload.corrections = corrections;
      files.unshift({
        name: 'bytequest-sauvegarde.json',
        data: new TextEncoder().encode(JSON.stringify(payload, null, 2)),
      });
      downloadBlob(makeZip(files), `bytequest-sauvegarde-${todayKey()}.zip`);
      toast(t('toast.exportedZip', { n: pdfs.length }), 'success');
    } catch (error) {
      console.warn('Export ZIP impossible :', error);
      toast(t('toast.zipError'), 'error');
    }
  }

  /* ---- Téléchargement sélectif des fichiers ---- */
  let backupFileCache = [];

  const CLASS_FILE_LABELS = { course: 'Cours du professeur', td: 'TD du professeur', submission: 'Ma copie rendue' };

  /** Décrit un fichier récupérable dans l'archive de la sélection. */
  const selectableEntry = (record, folder, meta) => ({
    key: `${folder}:${record.id}`,
    folder,
    label: record.name || record.fileName || 'Fichier',
    fileName: record.fileName || `${record.name || 'fichier'}.pdf`,
    meta,
    size: record.size,
    blob: record.blob,
  });

  /** Liste les fichiers que l'utilisateur peut récupérer un par un. */
  async function collectSelectableFiles() {
    const [pdfs, tds, classFiles] = await Promise.all([
      listPdfs().catch(() => []),
      listTds().catch(() => []),
      (window.BQ_CLASSES && typeof window.BQ_CLASSES.filesForViewer === 'function'
        ? window.BQ_CLASSES.filesForViewer().catch(() => [])
        : Promise.resolve([])),
    ]);
    const usable = (records) => (Array.isArray(records) ? records : [])
      .filter((record) => record && !record.trashedAt && record.blob instanceof Blob);
    return [
      ...usable(pdfs).map((record) => selectableEntry(record, 'mes-cours', `Mes cours · ${record.subject || 'PDF'}`)),
      ...usable(tds).map((record) => selectableEntry(record, 'mes-td', `Mes TD · ${record.subject || 'PDF'}`)),
      ...usable(classFiles).map((record) => selectableEntry(
        record,
        `classes/${safeZipName(record.className || 'classe')}`,
        `${CLASS_FILE_LABELS[record.kind] || 'Fichier de classe'} · ${record.className || 'Classe'}`,
      )),
    ];
  }

  async function renderBackupFilePicker() {
    const list = byId('backup-file-list');
    if (!list) return;
    const message = byId('backup-selection-message');
    if (message) { message.className = 'form-message'; message.textContent = ''; }
    backupFileCache = await collectSelectableFiles();
    backupFileCache.sort((first, second) => first.folder.localeCompare(second.folder)
      || first.label.localeCompare(second.label, 'fr'));
    const empty = byId('backup-files-empty');
    if (empty) empty.hidden = backupFileCache.length > 0;
    list.innerHTML = backupFileCache.map((file) => `
      <label class="backup-file">
        <input type="checkbox" data-backup-file="${escapeHtml(file.key)}" />
        <span class="backup-file-body">
          <strong>${escapeHtml(file.label)}</strong>
          <small>${escapeHtml(file.meta)} · ${escapeHtml(formatBytes(file.size))}</small>
        </span>
      </label>`).join('');
    updateBackupSelection();
  }

  function updateBackupSelection() {
    const inputs = $$('#backup-file-list [data-backup-file]');
    const count = inputs.filter((input) => input.checked).length;
    const chip = byId('backup-selection-count');
    if (chip) chip.textContent = `${count} fichier${count > 1 ? 's' : ''}`;
    const button = byId('backup-download-selection');
    if (button) button.disabled = count === 0;
  }

  async function downloadBackupSelection() {
    const keys = new Set($$('#backup-file-list [data-backup-file]:checked')
      .map((input) => input.dataset.backupFile));
    const chosen = backupFileCache.filter((file) => keys.has(file.key) && file.blob instanceof Blob);
    const message = byId('backup-selection-message');
    const say = (text, tone) => {
      if (!message) return;
      message.className = `form-message${tone ? ` is-${tone}` : ''}`;
      message.textContent = text;
    };
    if (!chosen.length) {
      say('Sélectionne au moins un fichier à télécharger.', 'error');
      return;
    }
    try {
      const files = [];
      for (const [index, file] of chosen.entries()) {
        const path = `${file.folder}/${String(index + 1).padStart(2, '0')}-${safeZipName(file.fileName || file.label)}`;
        files.push({ name: path, data: new Uint8Array(await file.blob.arrayBuffer()) });
      }
      downloadBlob(makeZip(files), `bytequest-fichiers-${todayKey()}.zip`);
      const text = `${chosen.length} fichier${chosen.length > 1 ? 's' : ''} téléchargé${chosen.length > 1 ? 's' : ''} en ZIP.`;
      say(text, 'success');
      toast(text, 'success');
    } catch (error) {
      say('Téléchargement impossible pour cette sélection.', 'error');
      toast('Téléchargement impossible pour cette sélection.', 'error');
    }
  }

  function applyBackupData(payload, full = false) {
    const data = payload && payload.data ? payload.data : payload;
    if (!data || typeof data !== 'object') throw new Error('invalid');

    const known = Object.values(KEYS);
    const scope = currentUser()?.id || '';
    const allowFull = full || !scope;
    const maps = backupMaps();
    let restored = 0;

    Object.entries(data).forEach(([key, value]) => {
      if (!known.includes(key) || typeof value !== 'string') return;
      let next = value;

      if (!allowFull) {
        /* Un élève ne peut ni modifier les comptes, ni les identifiants admin,
           ni écraser les données d'un autre participant. */
        if (BACKUP_ADMIN_KEYS.has(key)) return;
        if (key === KEYS.participants) {
          try {
            const list = JSON.parse(value);
            const mine = Array.isArray(list) ? list.find((item) => item && item.id === scope) : null;
            /* On ne remplace que la fiche du compte connecté : les autres
               comptes enregistrés sur l'appareil restent intacts. */
            if (!mine) return;
            const existing = readJSON(KEYS.participants, []);
            const others = Array.isArray(existing)
              ? existing.filter((item) => item && item.id !== scope)
              : [];
            next = JSON.stringify([...others, mine]);
          } catch (error) { return; }
        } else if (key === KEYS.history || key === KEYS.timer) {
          try {
            const list = JSON.parse(value);
            const field = key === KEYS.history ? 'participantId' : 'userId';
            next = JSON.stringify(Array.isArray(list) ? list.filter((item) => item && item[field] === scope) : []);
          } catch (error) { return; }
        } else if (maps.includes(key)) {
          try {
            const map = JSON.parse(value);
            if (!map || typeof map !== 'object' || Array.isArray(map)) return;
            if (!Object.prototype.hasOwnProperty.call(map, scope)) return;
            next = JSON.stringify({ [scope]: map[scope] });
          } catch (error) { return; }
        }
      }

      localStorage.setItem(key, next);
      restored += 1;
    });
    if (!restored) throw new Error('empty');
    return restored;
  }

  function restoreBackup(file, admin = false) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result));
        applyBackupData(payload, admin || isAdmin());
        restoreSession();
        restoreTimer();
        applyLanguage(localStorage.getItem(KEYS.lang) || 'fr');
        refreshPdfCache().then(syncContentViews);
        refreshTdCache().then(() => { renderTds(); renderCorrectionOptions(); });
        renderAll();
        toast(t('toast.imported'), 'success');
        if (admin) logActivity('Restauration sauvegarde', 'Base locale restaurée');
      } catch (error) {
        toast(t('toast.importError'), 'error');
      }
    };
    reader.onerror = () => toast(t('toast.importError'), 'error');
    reader.readAsText(file);
  }

  function restoreZipBackup(file, admin = false) {
    (async () => {
      try {
        const entries = await readZip(await file.arrayBuffer());
        const jsonName = entries['bytequest-sauvegarde.json']
          ? 'bytequest-sauvegarde.json'
          : Object.keys(entries).find((name) => /^[^/]+\.json$/i.test(name));
        if (!jsonName) throw new Error('zip-json');
        const payload = JSON.parse(new TextDecoder().decode(entries[jsonName]));
        applyBackupData(payload, admin || isAdmin());
        restoreSession();
        restoreTimer();

        let pdfs = 0;
        for (const metadata of Array.isArray(payload.pdfs) ? payload.pdfs : []) {
          if (!metadata || typeof metadata !== 'object' || !metadata.zipPath) continue;
          const bytes = entries[metadata.zipPath];
          if (!bytes) continue;
          const record = { ...metadata, owner: pdfScope(), blob: new Blob([bytes], { type: 'application/pdf' }) };
          delete record.zipPath;
          delete record.trashedAt;
          await savePdf(record);
          pdfs += 1;
        }

        let tds = 0;
        for (const metadata of Array.isArray(payload.tds) ? payload.tds : []) {
          if (!metadata || typeof metadata !== 'object' || !metadata.zipPath) continue;
          const bytes = entries[metadata.zipPath];
          if (!bytes) continue;
          const record = { ...metadata, owner: pdfScope(), blob: new Blob([bytes], { type: 'application/pdf' }) };
          delete record.zipPath;
          delete record.trashedAt;
          await saveTd(record);
          tds += 1;
        }

        await refreshPdfCache();
        await refreshTdCache();
        applyLanguage(localStorage.getItem(KEYS.lang) || 'fr');
        renderPdfs();
        renderTds();
        renderFlags();
        renderCorrectionOptions();
        renderTrash();
        toast(t('toast.importedZip', { n: pdfs }), 'success');
        if (admin) logActivity('Restauration ZIP', `${pdfs} PDF et ${tds} TD restauré(s)`);
      } catch (error) {
        console.warn('Restauration ZIP impossible :', error);
        toast(t('toast.zipError'), 'error');
      }
    })();
  }

  function wireBackup() {
    /* Le tableau de bord n'a plus son propre bloc de sauvegarde :
       seules la porte d'entrée et la section Paramètres le proposent. */
    byId('gate-export')?.addEventListener('click', () => downloadBackup());
    byId('gate-import')?.addEventListener('click', () => byId('gate-import-file')?.click());
    byId('gate-import-file')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) restoreBackup(file);
      event.target.value = '';
    });
  }

  /* ---------------------------------------------------------------
     17. Porte d'entrée & démarrage
     --------------------------------------------------------------- */
  function lockToGate(locked = true) {
    document.body.classList.add('is-gate');
    if (locked) {
      gateAuthMode = 'signup';
      setAuthLocked(true);
    } else {
      setAuthLocked(false);
    }
    window.scrollTo({ top: 0 });
    const select = byId('gate-lang-select');
    if (select) select.value = currentLang;
  }

  /** Affiche le formulaire de connexion / inscription sur la page d'accueil. */
  function openGateAuth(mode = 'signup') {
    gateAuthMode = mode === 'signup' ? 'signup' : 'login';
    document.body.classList.add('is-gate');
    const panel = byId('gate-session');
    if (!panel) return;
    panel.hidden = false;
    renderGateSession();
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const focus = byId(gateAuthMode === 'signup' ? 'gate-session-name' : 'gate-session-email');
    if (focus) setTimeout(() => focus.focus({ preventScroll: true }), 300);
  }

  /** Ouvre le tableau de bord uniquement pour un compte connecté (ou l'admin). */
  function enterApp() {
    if (isAuthLocked()) {
      lockToGate(true);
      return;
    }
    if (!currentUser() && !isAdmin()) {
      openGateAuth('signup');
      return;
    }
    document.body.classList.remove('is-gate');
    window.scrollTo({ top: 0 });
    showModule('dashboard');
    renderAll();
    renderFiliereSuggestions();
    /* L'onboarding étudiant ne concerne pas l'accès enseignant. */
    if (currentUser()) maybeShowOnboarding();
  }

  function wireGate() {
    byId('start-app')?.addEventListener('click', () => enterApp());
    byId('gate-auth')?.addEventListener('click', () => openGateAuth('signup'));

    /* Accès administrateur : prénom, nom, fonction et code ADMIN-AAAA-0000. */
    const teacherToggle = byId('gate-teacher-toggle');
    const teacherForm = byId('gate-teacher-form');
    const teacherLead = byId('gate-teacher-lead');
    const teacherSubmit = byId('gate-teacher-submit');

    const renderTeacherGate = () => {
      const setup = getAdmins().length === 0;
      if (teacherLead) teacherLead.textContent = t(setup ? 'admin.gate.leadSetup' : 'admin.gate.lead');
      if (teacherSubmit) teacherSubmit.textContent = t(setup ? 'admin.gate.create' : 'admin.enter');
    };
    refreshTeacherGate = renderTeacherGate;

    teacherToggle?.addEventListener('click', () => {
      if (!teacherForm) return;
      teacherForm.hidden = !teacherForm.hidden;
      teacherToggle.setAttribute('aria-expanded', String(!teacherForm.hidden));
      if (!teacherForm.hidden) { renderTeacherGate(); byId('gate-teacher-firstname')?.focus(); }
    });
    teacherForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const firstInput = byId('gate-teacher-firstname');
      const lastInput = byId('gate-teacher-lastname');
      const fonctionInput = byId('gate-teacher-fonction');
      const codeInput = byId('gate-teacher-code');
      const message = byId('gate-teacher-message');
      const fail = (text, focus) => {
        if (message) { message.className = 'form-message is-error'; message.textContent = text; }
        focus?.focus();
      };

      const first = (firstInput?.value || '').trim();
      const last = (lastInput?.value || '').trim();
      const fonction = (fonctionInput?.value || '').trim();
      const code = parseAdminCode(codeInput?.value || '');

      if (!validAdminName(first)) return fail(t('admin.gate.badName'), firstInput);
      if (!validAdminName(last)) return fail(t('admin.gate.badName'), lastInput);
      if (!fonction) return fail(t('admin.gate.badFonction'), fonctionInput);
      if (!code) return fail(t('admin.gate.badCode'), codeInput);

      const fullName = `${first} ${last}`;
      const login = normalizeAdminLogin(fullName.replace(/\s+/g, '.'));
      const admins = getAdmins();
      const found = admins.find((admin) => normalizeAdminLogin(admin.login) === login
        || normalizeAdminName(admin.name).toLowerCase() === fullName.toLowerCase()
        || normalizeAdminName(`${admin.firstName || ''} ${admin.lastName || ''}`).toLowerCase() === fullName.toLowerCase());

      if (found) {
        /* Profil connu : on rafraîchit son identité avant la connexion. */
        found.firstName = first;
        found.lastName = last;
        found.fonction = fonction;
        found.role = 'admin';
        saveAdmins(admins);
      } else {
        /* Champs et code valides : on crée directement le profil Admin. */
        const record = {
          id: uid('admin'),
          firstName: first,
          lastName: last,
          name: fullName,
          fonction,
          role: 'admin',
          login,
          createdAt: new Date().toISOString(),
          lastLoginAt: '',
        };
        await applyAdminPassword(record, code);
        admins.push(record);
        saveAdmins(admins);
      }

      const identifier = found ? found.login : login;
      if (!(await adminSignIn(identifier, code))) return fail(t('admin.gate.wrongCode'), codeInput);

      [firstInput, lastInput, fonctionInput, codeInput].forEach((field) => { if (field) field.value = ''; });
      if (message) { message.className = 'form-message'; message.textContent = ''; }
      if (teacherForm) teacherForm.hidden = true;
      teacherToggle?.setAttribute('aria-expanded', 'false');
      setAuthLocked(false);
      document.body.classList.remove('is-gate');
      showModule('admin');
      renderAll();
      toast(t(found ? 'admin.gate.welcome' : 'admin.gate.created'), 'success');
    });

    if (teacherForm && getAdmins().length === 0) {
      teacherForm.hidden = false;
      teacherToggle?.setAttribute('aria-expanded', 'true');
      renderTeacherGate();
    }
    byId('gate-session-form')?.addEventListener('submit', handleGateSession);
    byId('gate-session-filiere')?.addEventListener('change', syncGateSignupFields);
    byId('gate-session-toggle')?.addEventListener('click', () => {
      gateAuthMode = gateAuthMode === 'signup' ? 'login' : 'signup';
      renderGateSession();
      const focus = byId(gateAuthMode === 'signup' ? 'gate-session-name' : 'gate-session-email');
      focus?.focus();
    });

    /* Boutons afficher / masquer des mots de passe de la porte d'entrée. */
    $$('.password-toggle').forEach((button) => {
      button.addEventListener('click', () => {
        const input = byId(button.dataset.target);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        button.setAttribute('aria-pressed', String(show));
        button.classList.toggle('is-active', show);
        button.setAttribute('aria-label', t(show ? 'gate.password.hide' : 'gate.password.show'));
      });
    });

    /* Vidéo d'inscription : poster + image de repli si échec, mode économie ou mouvement réduit. */
    const signupVideo = byId('gate-signup-video');
    const signupMedia = signupVideo?.closest('.gate-signup-media');
    if (signupVideo && signupMedia) {
      const markFailed = () => {
        signupMedia.classList.add('is-video-failed');
        signupMedia.classList.remove('is-video-ready');
        signupVideo.pause();
      };
      signupVideo.addEventListener('error', markFailed);
      signupVideo.querySelector('source')?.addEventListener('error', markFailed);
      signupVideo.addEventListener('playing', () => signupMedia.classList.add('is-video-ready'));
      document.addEventListener('pointerdown', () => {
        if (!byId('welcome-screen')?.classList.contains('is-auth') || signupMedia.classList.contains('is-video-failed')) return;
        const attempt = signupVideo.play();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => { /* repli image */ });
      }, { passive: true });
      signupVideo.addEventListener('loadeddata', () => {
        if (!signupMedia.classList.contains('is-video-failed')) signupMedia.classList.add('is-video-ready');
      });
      if (signupVideo.readyState >= 2) signupMedia.classList.add('is-video-ready');
      if (signupMediaFallback()) {
        signupMedia.classList.add('is-video-off');
        signupVideo.removeAttribute('autoplay');
        signupVideo.preload = 'none';
        signupVideo.querySelectorAll('source').forEach((source) => source.remove());
        signupVideo.pause();
      }
    }
  }

  function wireTypewriter() {
    const root = $('.gate-typewriter');
    const text = byId('gate-typewriter-text');
    const live = byId('gate-typewriter-live');
    const cursor = $('.gate-typewriter-cursor');
    if (!root || !text) return;

    const phrases = [
      'Bienvenue sur ByteQuest, ton nouveau compagnon de réussite.',
      'Importe tes leçons en PDF et transforme-les instantanément en quiz interactifs !',
      'Du collège à l’université : révise, calcule et progresse à ton propre rythme.',
      '100% privé, 100% sécurisé : tes données restent uniquement sur ton appareil.',
    ];
    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let phraseIndex = 0;
    let timer = null;

    const announce = (phrase) => {
      if (live) live.textContent = phrase;
    };

    const schedule = (callback, delay) => {
      clearTimeout(timer);
      timer = setTimeout(callback, delay);
    };

    /* Réserve juste la hauteur de la phrase la plus longue au rendu courant. */
    const fitLine = () => {
      const line = text.parentElement;
      if (!line) return;
      const meas = document.createElement('span');
      meas.className = 'gate-typewriter-measure';
      meas.setAttribute('aria-hidden', 'true');
      line.appendChild(meas);
      let tallest = 0;
      phrases.forEach((phrase) => {
        meas.textContent = phrase;
        tallest = Math.max(tallest, meas.getBoundingClientRect().height);
      });
      meas.remove();
      if (tallest) line.style.minHeight = `${Math.ceil(tallest) + 2}px`;
    };

    fitLine();
    let fitTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(fitTimer);
      fitTimer = setTimeout(fitLine, 160);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLine).catch(() => {});

    const nextPhrase = () => {
      root.classList.add('is-fading');
      schedule(() => {
        phraseIndex = (phraseIndex + 1) % phrases.length;
        text.textContent = '';
        root.classList.remove('is-fading');
        typePhrase();
      }, 620);
    };

    const typePhrase = () => {
      const phrase = phrases[phraseIndex];
      let character = 0;
      announce(phrase);
      text.textContent = '';

      const step = () => {
        character += 1;
        text.textContent = phrase.slice(0, character);
        if (character < phrase.length) {
          schedule(step, 145 + Math.round(Math.random() * 60));
        } else {
          /* Temps de lecture confortable, proportionné à la longueur de la phrase. */
          schedule(nextPhrase, 10000 + phrase.length * 35);
        }
      };
      step();
    };

    if (reduced) {
      text.textContent = phrases[0];
      if (cursor) cursor.hidden = true;
      announce(phrases[0]);
      return;
    }

    typePhrase();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearTimeout(timer);
      } else {
        root.classList.remove('is-fading');
        typePhrase();
      }
    });
  }

  /* Pont exposé au module « Espace Professeur » (teacher.js). */
  window.BQ_APP = {
    user: () => currentUser(),
    isAdmin,
    adminId: () => adminId,
    adminName,
    adminIds: () => getAdmins().map((admin) => admin.id),
    participants: getParticipants,
    escapeHtml,
    t,
    toast,
    logActivity,
    formatDate,
    formatBytes,
    pdfDb,
    extractText: (buffer) => (INDEXER ? INDEXER.extractText(buffer) : Promise.resolve('')),
    detectSubject: (text, fileName, filiere) => (INDEXER ? INDEXER.detectSubject(text, fileName, filiere) : ''),
    refreshNotifications: renderNotifications,
    refreshDashboard: renderDashboard,
    renderCalendar,
    openModule: showModule,
  };

  function init() {
    captureFrench();
    applyPrefs();
    renderNiveauSelects();
    restoreSession();
    restoreAdminSession();
    restoreTimer();

    $$('.module').forEach((module) => module.removeAttribute('hidden'));
    showModule('dashboard', { silent: true });

    wireGate();
    wireTypewriter();
    wireNavigation();
    wireOnboarding();
    wireAuth();
    wireAdmin();
    wireConverter();
    wireQuizSources();
    wireFormulaTools();
    wireFlashcards();
    wireNotes();
    wirePdfs();
    wireFlags();
    wireTds();
    wireCorrection();
    wireLessonModal();
    refreshPdfCache().then(syncContentViews);
    refreshTdCache().then(() => { renderTds(); renderCorrectionOptions(); });
    wireTimer();
    wireExam();
    wireNotifications();
    window.BQ_CLASSES?.init();
    wireSearch();
    wireSettings();
    wireHelpGuide();
    wireIdleWatch();
    wireBackup();
    byId('ranking-quiz')?.addEventListener('change', renderLeaderboard);

    startClock();
    startTicking();

    const savedLang = localStorage.getItem(KEYS.lang) || 'fr';
    applyLanguage(LANGUAGES[savedLang] ? savedLang : 'fr');

    if (isAuthLocked()) {
      if (sessionUserId) setSession(null);
      adminActive = false;
      adminId = '';
      try { sessionStorage.removeItem(KEYS.adminSession); } catch (error) { /* ignore */ }
      lockToGate(true);
      renderAll();
    } else if (currentUser() || isAdmin()) {
      enterApp();
    }

    renderAll();
    renderTimer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
