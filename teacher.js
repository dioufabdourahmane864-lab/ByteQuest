/* =====================================================================
   ByteQuest — Espace Professeur & classes
     1. Données et permissions      2. Notifications
     3. Fichiers de classe          4. Rendu (professeur / étudiant)
     5. Actions                     6. Démarrage
   Chaque classe appartient à l'enseignant qui l'a créée. Les étudiants
   inscrits la consultent en lecture seule ; ils peuvent rendre leurs
   devoirs et répondre sur le forum. Tout reste dans ce navigateur.
   ===================================================================== */
(() => {
  'use strict';

  const CLASS_KEY = 'bytequestClasses';
  const NOTIF_KEY = 'bytequestClassNotifs';
  const ALERT_KEY = 'bytequestAdminAlerts';
  const CLASS_STORE = 'classFiles';
  const MAX_FILE_BYTES = 15 * 1024 * 1024;
  const MAX_NAME = 80;
  const MAX_BODY = 2000;

  let selectedClassId = '';
  let replyTarget = '';
  let pendingAssignmentId = '';
  let currentFiles = [];
  let filesClassId = '';
  let notice = { text: '', tone: '' };
  let wired = false;

  const app = () => window.BQ_APP || null;
  const byId = (id) => document.getElementById(id);
  const esc = (value) => {
    const host = app();
    const text = value == null ? '' : String(value);
    return host ? host.escapeHtml(text) : text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const pad2 = (value) => String(value).padStart(2, '0');
  const ymd = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const todayYmd = () => ymd(new Date());
  /** Date « AAAA-MM-JJ » -> Date locale, ou null si la valeur est invalide. */
  const parseYmd = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const dayLabel = (value) => {
    const date = parseYmd(value);
    return date
      ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : 'date inconnue';
  };
  const toast = (text, tone) => { const host = app(); if (host) host.toast(text, tone); };
  const log = (action, detail) => { const host = app(); if (host) host.logActivity(action, detail); };
  /** Traduction depuis le dictionnaire de l'application, avec repli français. */
  const tr = (key, fallback, vars) => {
    const host = app();
    let text = host && host.t ? host.t(key) : '';
    if (!text || text === key) text = fallback || key;
    if (vars) {
      Object.keys(vars).forEach((name) => { text = text.split(`{${name}}`).join(vars[name]); });
    }
    return text;
  };

  /* ---------------------------------------------------------------
     1. Données et permissions
     --------------------------------------------------------------- */
  function readClasses() {
    try {
      const raw = JSON.parse(localStorage.getItem(CLASS_KEY) || '[]');
      return Array.isArray(raw)
        ? raw.filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
        : [];
    } catch (error) {
      return [];
    }
  }

  function writeClasses(list) {
    try {
      localStorage.setItem(CLASS_KEY, JSON.stringify(list));
      return true;
    } catch (error) {
      toast('Mémoire du navigateur pleine : la classe n’a pas été enregistrée.', 'error');
      return false;
    }
  }

  /** Forme complète d'une classe, y compris les anciennes incomplètes. */
  function normalizeClass(raw) {
    const cls = raw && typeof raw === 'object' ? raw : {};
    return {
      id: cls.id || uid('class'),
      name: typeof cls.name === 'string' ? cls.name : 'Classe',
      code: typeof cls.code === 'string' ? cls.code : '',
      filiere: typeof cls.filiere === 'string' ? cls.filiere : '',
      description: typeof cls.description === 'string' ? cls.description : '',
      ownerType: cls.ownerType === 'participant' ? 'participant' : 'admin',
      ownerId: typeof cls.ownerId === 'string' ? cls.ownerId : '',
      ownerName: typeof cls.ownerName === 'string' ? cls.ownerName : '',
      createdAt: typeof cls.createdAt === 'string' ? cls.createdAt : '',
      members: Array.isArray(cls.members) ? cls.members.filter((id) => typeof id === 'string' && id) : [],
      delegateId: typeof cls.delegateId === 'string' ? cls.delegateId : '',
      delegateName: typeof cls.delegateName === 'string' ? cls.delegateName : '',
      delegateSince: typeof cls.delegateSince === 'string' ? cls.delegateSince : '',
      codeSharedAt: typeof cls.codeSharedAt === 'string' ? cls.codeSharedAt : '',
      rollcalls: Array.isArray(cls.rollcalls) ? cls.rollcalls : [],
      announcements: Array.isArray(cls.announcements) ? cls.announcements : [],
      schedule: Array.isArray(cls.schedule) ? cls.schedule : [],
      assignments: Array.isArray(cls.assignments) ? cls.assignments : [],
      forum: Array.isArray(cls.forum) ? cls.forum : [],
      grades: Array.isArray(cls.grades) ? cls.grades : [],
      gradesSentAt: typeof cls.gradesSentAt === 'string' ? cls.gradesSentAt : '',
    };
  }

  function updateClass(id, mutate) {
    const list = readClasses();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return null;
    const draft = normalizeClass(list[index]);
    mutate(draft);
    list[index] = { ...list[index], ...draft };
    return writeClasses(list) ? draft : null;
  }

  /** Rôle de la personne connectée : professeur (admin ou statut prof) ou étudiant. */
  function viewer() {
    const host = app();
    if (!host) return { role: 'guest', id: '', name: '', type: '' };
    if (host.isAdmin()) {
      return { role: 'teacher', id: host.adminId(), name: host.adminName(), type: 'admin' };
    }
    const user = host.user();
    if (user && user.statut === 'prof') {
      return { role: 'teacher', id: user.id, name: user.name, type: 'participant' };
    }
    if (user) return { role: 'student', id: user.id, name: user.name, type: 'participant' };
    return { role: 'guest', id: '', name: '', type: '' };
  }

  const canManage = (cls, v = viewer()) => Boolean(cls && v.role === 'teacher'
    && cls.ownerType === v.type && cls.ownerId === v.id);
  const isMember = (cls, v = viewer()) => Boolean(cls && v.id && cls.members.includes(v.id));
  /* L'administration supervise toutes les classes en lecture seule ; un professeur
     ne voit que les classes qu'il a créées (ou celles dont il est membre). */
  const canView = (cls, v = viewer()) => canManage(cls, v) || isMember(cls, v)
    || (v.role === 'teacher' && v.type === 'admin');
  /** Responsable de classe désigné par le professeur. */
  const isDelegate = (cls, v = viewer()) => Boolean(cls && v.id && cls.delegateId && cls.delegateId === v.id);
  /** Seuls le professeur et le responsable de classe gèrent l'appel. */
  const canMarkAttendance = (cls, v = viewer()) => canManage(cls, v) || isDelegate(cls, v);

  function visibleClasses(v = viewer()) {
    return readClasses()
      .map(normalizeClass)
      .filter((cls) => canView(cls, v))
      .sort((first, second) => first.name.localeCompare(second.name, 'fr'));
  }

  function currentClass() {
    const raw = readClasses().find((item) => item.id === selectedClassId);
    return raw ? normalizeClass(raw) : null;
  }

  function makeCode(list) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    } while (list.some((cls) => normalizeClass(cls).code === code));
    return code;
  }

  /** Inscription d'un étudiant avec le code de la classe. */
  function joinByCode(code) {
    const v = viewer();
    if (!v.id) return { status: 'login' };
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (clean.length < 4) return { status: 'code' };
    const list = readClasses();
    const index = list.findIndex((cls) => normalizeClass(cls).code === clean);
    if (index < 0) return { status: 'notfound' };
    const cls = normalizeClass(list[index]);
    if (cls.ownerType === v.type && cls.ownerId === v.id) return { status: 'owner', cls };
    if (cls.members.includes(v.id)) return { status: 'already', cls };
    cls.members.push(v.id);
    list[index] = cls;
    if (!writeClasses(list)) return { status: 'storage' };
    selectedClassId = cls.id;
    log('Inscription à une classe', `${cls.name} · ${v.name}`);
    app()?.refreshNotifications();
    return { status: 'joined', cls };
  }

  /* ---------------------------------------------------------------
     2. Notifications de classe
     --------------------------------------------------------------- */
  function readNotifs() {
    try {
      const raw = JSON.parse(localStorage.getItem(NOTIF_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((item) => item && typeof item.userId === 'string') : [];
    } catch (error) {
      return [];
    }
  }

  function writeNotifs(list) {
    try {
      localStorage.setItem(NOTIF_KEY, JSON.stringify(list.slice(-500)));
    } catch (error) { /* stockage plein : la notification est ignorée */ }
  }

  /** L'identité qui reçoit les notifications (compte élève ou session admin). */
  function notifUserId() {
    const host = app();
    if (!host) return '';
    const user = host.user();
    if (user) return user.id;
    return host.isAdmin() ? host.adminId() : '';
  }

  function pushNotif(userIds, cls, text) {
    const clean = Array.from(new Set(userIds.filter(Boolean)));
    if (!clean.length) return;
    const list = readNotifs();
    const at = new Date().toISOString();
    clean.forEach((userId) => {
      list.push({
        id: uid('cnotif'),
        userId,
        classId: cls.id,
        className: cls.name,
        text: String(text || '').slice(0, 180),
        at,
        read: false,
      });
    });
    writeNotifs(list);
    app()?.refreshNotifications();
  }

  function notifyMembers(cls, text, extraIds = []) {
    const v = viewer();
    const recipients = [...cls.members, ...extraIds]
      .filter((id) => id && !(v.type === cls.ownerType && id === v.id));
    pushNotif(recipients, cls, text);
  }

  function notificationsFor(userId) {
    if (!userId) return [];
    return readNotifs().filter((item) => item.userId === userId).slice(-10).reverse();
  }

  function unreadCount(userId) {
    if (!userId) return 0;
    return readNotifs().filter((item) => item.userId === userId && !item.read).length;
  }

  function clearNotifications(userId) {
    if (!userId) return;
    writeNotifs(readNotifs().filter((item) => item.userId !== userId));
    app()?.refreshNotifications();
  }

  /* ---------------------------------------------------------------
     2 ter. Alertes internes envoyées à l'administration (journal + notifications)
     --------------------------------------------------------------- */
  /**
   * Journal lu par l'espace Administration : chaque programmation, report ou
   * envoi de notes y laisse une trace (classe, module, date, heure, professeur).
   * L'alerte est aussi poussée dans les notifications des administrateurs.
   */
  function readAlerts() {
    try {
      const raw = JSON.parse(localStorage.getItem(ALERT_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((item) => item && typeof item.id === 'string') : [];
    } catch (error) {
      return [];
    }
  }

  function writeAlerts(list) {
    try {
      localStorage.setItem(ALERT_KEY, JSON.stringify(list.slice(-300)));
    } catch (error) { /* stockage plein : l'alerte est ignorée */ }
  }

  function adminIds() {
    const host = app();
    return host && host.adminIds ? host.adminIds() : [];
  }

  /** Enregistre l'alerte, prévient les administrateurs et le journal d'activité. */
  function raiseAdminAlert(entry) {
    const at = new Date().toISOString();
    const alert = { id: uid('alert'), at, status: 'À traiter', ...entry };
    const list = readAlerts();
    list.push(alert);
    writeAlerts(list);
    const ids = adminIds();
    if (ids.length && alert.className) {
      const where = [alert.className, alert.module || alert.title, alert.date, alert.time]
        .filter(Boolean).join(' · ');
      pushNotif(ids, { id: alert.classId || '', name: alert.className },
        tr('teacher.alert.notif', `Alerte interne administration : ${alert.status} — ${where}`, { status: alert.status, where }));
    }
    log(tr('teacher.alert.log', `Alerte interne administration · ${alert.status}`, { status: alert.status }), [alert.className, alert.module || alert.title, alert.date, alert.time]
      .filter(Boolean).join(' · '));
    return alert;
  }

  /* ---------------------------------------------------------------
     2 bis. Absences : les appels des classes en sont la seule source
     --------------------------------------------------------------- */
  /**
   * Journal lu par l'administration, calculé à la demande depuis les appels.
   * Marquer présent, supprimer un appel ou une classe retire donc l'absence
   * automatiquement, sans copie séparée à maintenir.
   */
  function readAbsences() {
    const list = [];
    readClasses().forEach((cls) => {
      (cls.rollcalls || []).forEach((call) => {
        (call.records || []).forEach((record) => {
          if (!record || record.status !== 'absent') return;
          const date = parseYmd(call.date);
          list.push({
            id: `${cls.id}:${call.id}:${record.studentId}`,
            classId: cls.id,
            rollcallId: call.id,
            className: cls.name,
            filiere: record.filiere || cls.filiere || '',
            studentId: record.studentId,
            studentName: record.studentName,
            module: call.module,
            weekday: date ? date.toLocaleDateString('fr-FR', { weekday: 'long' }) : '',
            date: call.date,
            time: call.time,
            markedByName: record.byName || call.by || '',
            markedAt: record.at || call.createdAt || '',
          });
        });
      });
    });
    return list.slice(-1000);
  }

  /* ---------------------------------------------------------------
     3. Fichiers de classe (IndexedDB)
     --------------------------------------------------------------- */
  const ownerKey = (classId) => `class:${classId}`;

  function db() {
    const host = app();
    return host ? host.pdfDb() : Promise.reject(new Error('db'));
  }

  function requestPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function listClassFiles(classId) {
    return db()
      .then((database) => requestPromise(
        database.transaction(CLASS_STORE, 'readonly').objectStore(CLASS_STORE)
          .index('owner').getAll(ownerKey(classId)),
      ))
      .then((records) => (Array.isArray(records) ? records : []));
  }

  function saveClassFile(record) {
    return db().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(CLASS_STORE, 'readwrite');
      transaction.objectStore(CLASS_STORE).put(record);
      transaction.oncomplete = () => resolve(record);
      transaction.onerror = () => reject(transaction.error);
    }));
  }

  function deleteClassFile(id) {
    return db().then((database) => new Promise((resolve) => {
      const transaction = database.transaction(CLASS_STORE, 'readwrite');
      transaction.objectStore(CLASS_STORE).delete(id);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => resolve(false);
    }));
  }

  function getClassFile(id) {
    return db()
      .then((database) => requestPromise(
        database.transaction(CLASS_STORE, 'readonly').objectStore(CLASS_STORE).get(id),
      ))
      .then((record) => record || null);
  }

  function openStoredFile(id) {
    getClassFile(id).then((record) => {
      if (!record || !(record.blob instanceof Blob)) {
        toast('Fichier introuvable sur cet appareil.', 'error');
        return;
      }
      const url = URL.createObjectURL(record.blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 600000);
    }).catch(() => toast('Le fichier n’a pas pu être ouvert.', 'error'));
  }

  /** Valide un fichier, détecte sa matière et l'enregistre dans la classe. */
  async function ingestFile(file, cls, kind, extra = {}) {
    const name = String(file.name || '');
    if (file.size > MAX_FILE_BYTES) throw new Error('size');
    let text = '';
    if (/\.pdf$/i.test(name) || file.type === 'application/pdf') {
      const buffer = await file.arrayBuffer();
      const header = new TextDecoder('latin1').decode(buffer.slice(0, 1024));
      if (!header.includes('%PDF-')) throw new Error('corrupt');
      const host = app();
      if (host && host.extractText) {
        try { text = await host.extractText(buffer); } catch (error) { text = ''; }
      }
    }
    const host = app();
    const subject = (host && host.detectSubject
      ? host.detectSubject(text, name, cls.filiere)
      : '') || 'Général';
    const record = {
      id: uid(kind === 'submission' ? 'sub' : 'cf'),
      owner: ownerKey(cls.id),
      classId: cls.id,
      kind,
      name: name.replace(/\.[^.]+$/, '').slice(0, 120) || name,
      fileName: name,
      size: file.size,
      subject,
      filiere: cls.filiere,
      addedAt: new Date().toISOString(),
      uploadedBy: viewer().name,
      text,
      blob: file,
      ...extra,
    };
    await saveClassFile(record);
    return record;
  }

  function fileErrorText(error) {
    if (error && error.message === 'size') return 'Ce fichier dépasse 15 Mo.';
    if (error && error.message === 'corrupt') return 'Ce fichier n’est pas un PDF valide.';
    return 'Ce fichier n’a pas pu être enregistré.';
  }

  /* ---------------------------------------------------------------
     4. Rendu
     --------------------------------------------------------------- */
  function syncIdentity(v = viewer()) {
    const label = v.role === 'teacher' ? 'Espace Professeur' : 'Mes classes';
    const navLabel = byId('nav-classes-label');
    if (navLabel) navLabel.textContent = label;
    const badge = byId('classes-badge');
    if (badge) badge.textContent = v.role === 'teacher' ? 'Espace professeur' : 'Mes classes';
    const title = byId('classes-title');
    if (title) title.textContent = label;
    const lead = byId('classes-lead');
    if (lead) {
      lead.textContent = v.role !== 'teacher'
        ? 'Retrouve les cours, TD, devoirs et annonces de tes classes. Tu peux rendre tes copies et échanger sur le forum ; seul ton professeur ajoute ou modifie les ressources.'
        : v.type === 'admin'
          ? 'Vue globale de toutes les classes, de leurs professeurs et de leurs effectifs. Un professeur ne gère que ses propres classes ; l’administration supervise l’ensemble en lecture seule.'
          : 'Crée tes classes, dépose cours et TD, programme devoirs et examens, publie des annonces et modère le forum. Toi seul gères les classes que tu as créées.';
    }
    const createToggle = byId('class-create-toggle');
    if (createToggle) createToggle.hidden = v.role !== 'teacher';
    const createForm = byId('class-create-form');
    if (createForm && v.role !== 'teacher') createForm.hidden = true;
    const joinForm = byId('class-join-form');
    if (joinForm) joinForm.hidden = v.role !== 'student';
  }

  function setNotice(text, tone = '') {
    notice = { text: text || '', tone: tone || '' };
    const message = byId('classes-message');
    if (message) {
      message.className = `form-message${notice.tone ? ` is-${notice.tone}` : ''}`;
      message.textContent = notice.text;
    }
  }

  function formatDay(value) {
    const date = value ? new Date(`${value}T00:00:00`) : null;
    if (!date || Number.isNaN(date.getTime())) return { day: '--', month: '---', full: 'Date à définir' };
    return {
      day: pad2(date.getDate()),
      month: date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
      full: date.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' }),
    };
  }

  const hostFormatDate = (value) => {
    const host = app();
    if (host && host.formatDate) return host.formatDate(value);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  };

  const hostFormatBytes = (value) => {
    const host = app();
    if (host && host.formatBytes) return host.formatBytes(value);
    return `${Math.round((Number(value) || 0) / 1024)} Ko`;
  };

  function render() {
    const host = app();
    if (!host) return;
    const v = viewer();
    syncIdentity(v);

    const guest = byId('classes-guest');
    const shell = byId('classes-app');
    if (!v.id) {
      if (guest) guest.hidden = false;
      if (shell) shell.hidden = true;
      return;
    }
    if (guest) guest.hidden = true;
    if (shell) shell.hidden = false;

    const classes = visibleClasses(v);
    if (selectedClassId && !classes.some((cls) => cls.id === selectedClassId)) selectedClassId = '';
    if (!selectedClassId && classes.length) selectedClassId = classes[0].id;

    renderToolbar(classes, v);
    renderDetail(classes.find((cls) => cls.id === selectedClassId) || null, v);
  }

  function renderToolbar(classes, v) {
    const select = byId('class-select');
    if (select) {
      select.innerHTML = classes.length
        ? classes.map((cls) => `<option value="${esc(cls.id)}"${cls.id === selectedClassId ? ' selected' : ''}>${esc(cls.name)}</option>`).join('')
        : '<option value="">Aucune classe pour le moment</option>';
      select.disabled = classes.length === 0;
    }
    const count = byId('class-count');
    if (count) count.textContent = `${classes.length} classe${classes.length > 1 ? 's' : ''}`;

    const createWrap = byId('class-create-toggle');
    if (createWrap) createWrap.hidden = v.role !== 'teacher';
    const joinForm = byId('class-join-form');
    if (joinForm) joinForm.hidden = v.role !== 'student';

    const message = byId('classes-message');
    if (message) {
      message.className = `form-message${notice.tone ? ` is-${notice.tone}` : ''}`;
      message.textContent = notice.text;
    }
  }

  /** Recharge les fichiers de la classe sélectionnée puis redessine. */
  function ensureFiles(classId) {
    if (filesClassId === classId) return;
    filesClassId = classId;
    currentFiles = [];
    listClassFiles(classId)
      .then((records) => {
        if (filesClassId !== classId) return;
        currentFiles = records;
        render();
      })
      .catch(() => {
        if (filesClassId !== classId) return;
        currentFiles = [];
        render();
      });
  }

  function groupBySubject(records) {
    const map = new Map();
    records.forEach((record) => {
      const key = record.subject || 'Général';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(record);
    });
    return Array.from(map.entries())
      .sort((first, second) => first[0].localeCompare(second[0], 'fr'));
  }

  function fileRow(record, manage) {
    return `
      <div class="class-file">
        <span class="pdf-badge" aria-hidden="true">${record.kind === 'td' ? 'TD' : 'PDF'}</span>
        <span class="class-file-text">
          <strong>${esc(record.name)}</strong>
          <small>${esc(record.subject || 'Général')} · ${esc(hostFormatBytes(record.size))} · ${esc(hostFormatDate(record.addedAt))}${record.uploadedBy ? ` · ${esc(record.uploadedBy)}` : ''}</small>
        </span>
        <span class="class-file-actions">
          <button type="button" data-class-action="open-file" data-file-id="${esc(record.id)}">Ouvrir</button>
          ${manage ? `<button type="button" data-class-action="rename-file" data-file-id="${esc(record.id)}">Renommer</button>` : ''}
          ${manage ? `<button type="button" class="is-danger" data-class-action="delete-file" data-file-id="${esc(record.id)}">Supprimer</button>` : ''}
        </span>
      </div>`;
  }

  function resourceBlock(title, kind, records, manage, cls) {
    const groups = groupBySubject(records);
    const body = records.length
      ? `<div class="class-groups">${groups.map(([subject, list]) => `
          <div class="class-subject">
            <div class="class-subject-head">
              <strong>${esc(subject)}</strong>
              <span class="chip chip-indigo">${list.length}</span>
            </div>
            ${list.slice().sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt))).map((record) => fileRow(record, manage)).join('')}
          </div>`).join('')}</div>`
      : `<p class="empty-state">${cls && manage ? 'Aucun document déposé pour le moment.' : 'Aucun document déposé par le professeur.'}</p>`;

    return `
      <div class="class-resource">
        <div class="class-group-title"><span>${escapeText(title)}</span><span class="chip chip-indigo">${records.length}</span></div>
        ${body}
        ${manage ? `
          <label class="class-upload">
            <input type="file" data-class-upload="${esc(kind)}" multiple hidden />
            <span class="pdf-badge" aria-hidden="true">+</span>
            <span class="class-upload-text">
              <strong>Déposer ${kind === 'td' ? 'un TD' : 'un cours'}</strong>
              <small>Tous formats · 15 Mo maximum · classement automatique par matière</small>
            </span>
            <span class="btn btn-soft">Choisir ${kind === 'td' ? 'un TD' : 'un cours'}</span>
          </label>` : ''}
      </div>`;
  }

  function escapeText(value) {
    return esc(value);
  }

  function renderDetail(cls, v) {
    const box = byId('class-detail');
    if (!box) return;

    if (!cls) {
      const teacher = v.role === 'teacher';
      box.innerHTML = `
        <div class="panel class-empty-state">
          <strong>${teacher ? 'Crée ta première classe' : 'Rejoins une classe'}</strong>
          <p>${teacher
            ? 'Donne-lui un nom (ex. « Informatique L3 »), puis dépose tes cours et TD, programme les devoirs et publie tes annonces.'
            : 'Saisis le code fourni par ton professeur pour accéder aux cours, TD et devoirs de la classe.'}</p>
          ${teacher
            ? '<button type="button" class="btn btn-primary" data-class-action="focus-create">Nouvelle classe</button>'
            : '<button type="button" class="btn btn-primary" data-class-action="focus-join">Saisir un code</button>'}
        </div>`;
      return;
    }

    ensureFiles(cls.id);
    const manage = canManage(cls, v);
    const courses = currentFiles.filter((record) => record.kind === 'course');
    const tds = currentFiles.filter((record) => record.kind === 'td');
    const schedule = cls.schedule.slice().sort((first, second) => String(first.date).localeCompare(String(second.date)));
    const announcements = cls.announcements.slice().reverse();
    const assignments = cls.assignments.slice().sort((first, second) => String(first.date).localeCompare(String(second.date)));
    const members = cls.members
      .map((id) => (app().participants() || []).find((participant) => participant.id === id))
      .filter(Boolean);
    const staff = canMarkAttendance(cls, v);
    const delegateName = cls.delegateId
      ? (members.find((student) => student.id === cls.delegateId) || {}).name
        || cls.delegateName || 'Responsable'
      : '';

    const codeBlock = `
      <section class="panel class-section" aria-labelledby="class-code-title">
        <div class="panel-head">
          <span class="panel-title" id="class-code-title">Code d’accès &amp; responsable</span>
          <span class="chip chip-indigo">${esc(cls.code || '—')}</span>
        </div>
        <p class="class-note">Chaque classe garde son propre code. Le professeur l’envoie au responsable de classe, qui le repartage ensuite aux étudiants.</p>
        ${delegateName
          ? `<p class="class-delegate-line"><span class="chip chip-violet">Responsable</span> <strong>${esc(delegateName)}</strong>${cls.delegateSince ? ` <small>Depuis le ${esc(hostFormatDate(cls.delegateSince))}</small>` : ''}</p>`
          : '<p class="class-note">Aucun responsable désigné pour le moment.</p>'}
        ${isDelegate(cls, v)
          ? `<div class="class-delegate-share">
              <span class="class-delegate-code">${esc(cls.code || '—')}</span>
              <div>
                <strong>Tu es le responsable de cette classe.</strong>
                <small>Partage ce code avec les étudiants pour qu’ils rejoignent la classe et reçoivent les annonces.</small>
              </div>
              <button type="button" class="btn btn-primary" data-class-action="share-code">Partager le code à la classe</button>
              ${cls.codeSharedAt ? `<small>Dernier partage : ${esc(hostFormatDate(cls.codeSharedAt))}</small>` : ''}
            </div>`
          : ''}
        ${manage
          ? `<form class="class-form" data-class-form="delegate" novalidate>
              <div class="field field-wide"><label for="class-delegate-select">Responsable de classe</label>
                <select id="class-delegate-select" class="select" name="delegate"${members.length ? '' : ' disabled'}>
                  <option value="">${members.length ? 'Choisir un étudiant inscrit…' : 'Aucun étudiant inscrit pour le moment'}</option>
                  ${members.map((student) => `<option value="${esc(student.id)}"${student.id === cls.delegateId ? ' selected' : ''}>${esc(student.name)}</option>`).join('')}
                </select>
                <small class="class-note">L’étudiant doit d’abord avoir rejoint la classe. Choisir quelqu’un d’autre remplace le responsable actuel ; le code de la classe ne change pas.</small>
              </div>
              <button type="submit" class="btn btn-primary"${members.length ? '' : ' disabled'}>Envoyer le code ${cls.delegateId ? 'au nouveau responsable' : 'au responsable'}</button>
              ${cls.delegateId ? '<button type="button" class="link-btn is-danger" data-class-action="clear-delegate">Retirer le responsable</button>' : ''}
            </form>`
          : ''}
      </section>`;

    const rollcalls = cls.rollcalls
      .slice()
      .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)))
      .slice(0, 6);
    const rollcallRows = rollcalls.length
      ? rollcalls.map((call) => {
        const records = Array.isArray(call.records) ? call.records : [];
        const rows = cls.members
          .map((id) => members.find((student) => student.id === id))
          .filter(Boolean)
          .filter((student) => staff || student.id === v.id)
          .map((student) => {
            const record = records.find((entry) => entry.studentId === student.id);
            const status = record ? record.status : '';
            const label = status === 'present' ? 'Présent' : status === 'absent' ? 'Absent' : 'Non appelé';
            const tone = status === 'present' ? 'chip-mint' : status === 'absent' ? 'chip-rose' : '';
            return `
              <li class="rollcall-row">
                <span class="rollcall-name"><strong>${esc(student.name)}</strong><small>${esc(student.filiere || cls.filiere || 'Filière non renseignée')}</small></span>
                <span class="chip ${tone}">${label}</span>
                ${staff
                  ? `<span class="rollcall-actions">
                      <button type="button" class="link-btn" data-class-action="mark-attendance" data-rollcall-id="${esc(call.id)}" data-student-id="${esc(student.id)}" data-status="present"${status === 'present' ? ' disabled' : ''}>Présent</button>
                      <button type="button" class="link-btn is-danger" data-class-action="mark-attendance" data-rollcall-id="${esc(call.id)}" data-student-id="${esc(student.id)}" data-status="absent"${status === 'absent' ? ' disabled' : ''}>Absent</button>
                    </span>`
                  : ''}
                ${!staff && status === 'absent'
                  ? '<span class="rollcall-lock">Absence validée : tu ne peux pas te remettre présent pour ce module et ce créneau.</span>'
                  : ''}
              </li>`;
          }).join('');
        return `
          <article class="rollcall">
            <div class="rollcall-head">
              <strong>${esc(call.module || 'Module non précisé')}</strong>
              <small>${esc(dayLabel(call.date))} · ${esc(call.time || '—')}${call.by ? ` · appel ouvert par ${esc(call.by)}` : ''}</small>
              ${staff ? `<button type="button" class="link-btn is-danger" data-class-action="delete-rollcall" data-rollcall-id="${esc(call.id)}">Supprimer l’appel</button>` : ''}
            </div>
            ${rows ? `<ul class="rollcall-list">${rows}</ul>` : '<p class="class-note">Aucun étudiant inscrit à cette classe.</p>'}
          </article>`;
      }).join('')
      : '<p class="empty-state">Aucun appel enregistré. Ouvre l’appel du jour pour marquer les présents et les absents.</p>';

    const attendanceBlock = `
      <section class="panel class-section" aria-labelledby="class-attendance-title">
        <div class="panel-head">
          <span class="panel-title" id="class-attendance-title">Appel &amp; émargement</span>
          <span class="chip chip-mint">${cls.rollcalls.length} appel(s)</span>
        </div>
        <p class="class-note">${staff
          ? 'Marque chaque étudiant présent ou absent. Chaque absence validée remonte automatiquement dans l’espace Administration avec le nom, la classe, le module, le jour, la date et l’heure.'
          : 'Ton professeur ou le responsable de classe tient l’appel. Une absence validée ne peut pas être annulée par l’étudiant.'}</p>
        ${staff
          ? `<form class="class-form" data-class-form="rollcall" novalidate>
              <div class="field"><label for="class-call-module">Module</label>
                <input id="class-call-module" type="text" name="module" maxlength="80" placeholder="Ex. : Programmation en C" required />
              </div>
              <div class="field"><label for="class-call-date">Date</label>
                <input id="class-call-date" type="date" name="date" value="${esc(todayYmd())}" required />
              </div>
              <div class="field"><label for="class-call-time">Heure du cours</label>
                <input id="class-call-time" type="time" name="time" value="${esc(new Date().toTimeString().slice(0, 5))}" required />
              </div>
              <button type="submit" class="btn btn-primary">Ouvrir l’appel</button>
            </form>`
          : ''}
        ${rollcallRows}
      </section>`;

    const scheduleRows = schedule.length
      ? schedule.map((item) => {
        const day = formatDay(item.date);
        const past = item.date < todayYmd();
        const typeLabel = item.type === 'examen' ? 'Examen' : 'Devoir';
        const detail = [typeLabel, item.time || '', item.note || ''].filter(Boolean).join(' · ');
        return `
          <li class="sched-item is-${item.type === 'examen' ? 'examen' : 'devoir'}${past ? ' is-past' : ''}">
            <span class="sched-date"><strong>${day.day}</strong><small>${esc(day.month)}</small></span>
            <span class="sched-text"><strong>${esc(item.title)}</strong><small>${esc(detail)}${past ? ' · passé' : ''}</small></span>
            ${manage ? `<span class="sched-actions">
              <button type="button" class="link-btn" data-class-action="reschedule-schedule" data-schedule-id="${esc(item.id)}">${esc(tr('teacher.reschedule', 'Reporter'))}</button>
              <button type="button" class="link-btn is-danger" data-class-action="delete-schedule" data-schedule-id="${esc(item.id)}">Retirer</button>
            </span>` : ''}
          </li>`;
      }).join('')
      : '<p class="empty-state">Aucun devoir ni examen programmé.</p>';

    const announcementRows = announcements.length
      ? announcements.map((item) => `
        <article class="class-post">
          <div class="class-post-head">
            <strong>${esc(item.title || 'Annonce')}</strong>
            <small>${esc(item.authorName || cls.ownerName)} · ${esc(hostFormatDate(item.at))}</small>
          </div>
          <p>${esc(item.body)}</p>
          ${manage ? `<div class="class-post-actions"><button type="button" class="link-btn is-danger" data-class-action="delete-announcement" data-announcement-id="${esc(item.id)}">Supprimer</button></div>` : ''}
        </article>`).join('')
      : '<p class="empty-state">Aucune annonce pour le moment.</p>';

    const assignmentRows = assignments.length
      ? assignments.map((item) => {
        const day = formatDay(item.date);
        const submissions = (Array.isArray(item.submissions) ? item.submissions : [])
          .slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
        const mine = submissions.find((entry) => entry.studentId === v.id);
        const submissionRows = submissions.length
          ? `<ul class="submissions">${submissions.map((entry) => `
              <li>
                <span><strong>${esc(entry.studentName || 'Étudiant')}</strong> · ${esc(entry.fileName)} · ${esc(hostFormatDate(entry.at))}</span>
                <button type="button" class="link-btn" data-class-action="open-file" data-file-id="${esc(entry.fileId)}">Consulter</button>
              </li>`).join('')}</ul>`
          : '<p class="class-note">Aucune copie rendue.</p>';
        return `
          <article class="assignment">
            <div class="assignment-head">
              <strong>${esc(item.title)}</strong>
              <span class="chip chip-amber">${esc(day.full)}</span>
            </div>
            ${item.instructions ? `<p>${esc(item.instructions)}</p>` : ''}
            ${manage
              ? `<div class="assignment-actions"><span class="chip chip-indigo">${submissions.length} copie(s)</span><button type="button" class="link-btn" data-class-action="reschedule-assignment" data-assignment-id="${esc(item.id)}">${esc(tr('teacher.reschedule', 'Reporter'))}</button><button type="button" class="link-btn is-danger" data-class-action="delete-assignment" data-assignment-id="${esc(item.id)}">Supprimer le devoir</button></div>${submissionRows}`
              : `<div class="assignment-actions">
                  ${mine
                    ? `<span class="chip chip-mint">Copie rendue · ${esc(mine.fileName)}</span>
                       <button type="button" class="btn btn-soft" data-class-action="submit-assignment" data-assignment-id="${esc(item.id)}">Remplacer ma copie</button>`
                    : `<button type="button" class="btn btn-primary" data-class-action="submit-assignment" data-assignment-id="${esc(item.id)}">Déposer ma copie</button>`}
                </div>`}
          </article>`;
      }).join('')
      : '<p class="empty-state">Aucun devoir ni examen à rendre pour le moment.</p>';

    const grades = cls.grades.slice().sort((first, second) => String(second.at).localeCompare(String(first.at)));
    const gradeRows = grades.length
      ? `<ul class="grade-list">${grades.map((grade) => `
          <li class="grade-row">
            <span><strong>${esc(grade.studentName || 'Élève')}</strong> · ${esc(grade.module || 'Module')} · <span class="chip chip-mint">${esc(String(Number(grade.value)))}/20</span>${grade.comment ? `<small>${esc(grade.comment)}</small>` : ''}</span>
            <span class="grade-meta">${grade.sentAt ? esc(tr('teacher.grades.sentOn', `Envoyée le ${hostFormatDate(grade.sentAt)}`, { date: hostFormatDate(grade.sentAt) })) : esc(tr('teacher.grades.pending', 'Pas encore envoyée'))}</span>
          </li>`).join('')}</ul>`
      : `<p class="empty-state">${esc(tr('teacher.grades.empty', 'Aucune note enregistrée pour le moment.'))}</p>`;

    const threads = cls.forum.filter((post) => !post.parentId);
    const forumRows = threads.length
      ? threads.slice().reverse().map((post) => {
        const replies = cls.forum.filter((entry) => entry.parentId === post.id);
        const replyHtml = replies.length
          ? `<div class="forum-replies">${replies.map((reply) => `
              <article class="forum-post">
                <div class="forum-head">
                  <strong>${esc(reply.authorName)}</strong>
                  <span class="chip ${reply.role === 'teacher' ? 'chip-violet' : 'chip-indigo'}">${reply.role === 'teacher' ? 'Professeur' : 'Étudiant'}</span>
                  <span>${esc(hostFormatDate(reply.at))}</span>
                </div>
                <div class="forum-body">${esc(reply.body)}</div>
                <div class="forum-actions">
                  <button type="button" class="link-btn" data-class-action="reply" data-post-id="${esc(post.id)}">Répondre</button>
                  ${manage || reply.authorId === v.id ? `<button type="button" class="link-btn is-danger" data-class-action="delete-post" data-post-id="${esc(reply.id)}">Supprimer</button>` : ''}
                </div>
              </article>`).join('')}</div>`
          : '';
        return `
          <article class="forum-post">
            <div class="forum-head">
              <strong>${esc(post.authorName)}</strong>
              <span class="chip ${post.role === 'teacher' ? 'chip-violet' : 'chip-indigo'}">${post.role === 'teacher' ? 'Professeur' : 'Étudiant'}</span>
              <span>${esc(hostFormatDate(post.at))}</span>
            </div>
            <div class="forum-body">${esc(post.body)}</div>
            <div class="forum-actions">
              <button type="button" class="link-btn" data-class-action="reply" data-post-id="${esc(post.id)}">Répondre</button>
              ${manage || post.authorId === v.id ? `<button type="button" class="link-btn is-danger" data-class-action="delete-post" data-post-id="${esc(post.id)}">Supprimer</button>` : ''}
            </div>
            ${replyHtml}
          </article>`;
      }).join('')
      : '<p class="empty-state">Aucune question pour le moment. Lance la discussion !</p>';

    const replyPost = replyTarget ? cls.forum.find((post) => post.id === replyTarget) : null;

    box.innerHTML = `
      <article class="panel class-hero">
        <div class="class-hero-main">
          <span class="chip ${manage ? 'chip-violet' : 'chip-indigo'}">${manage ? 'Professeur de la classe' : 'Lecture seule'}</span>
          <h3>${esc(cls.name)}</h3>
          <p class="class-meta">${esc(cls.filiere || 'Filière non renseignée')} · ${esc(cls.ownerName || 'Enseignant')} · ${cls.members.length} étudiant(s)</p>
          ${cls.description ? `<p class="class-desc">${esc(cls.description)}</p>` : ''}
        </div>
        <div class="class-hero-side">
          <span class="class-code" title="Code d’inscription à partager">${esc(cls.code || '—')}</span>
          <small>Code à partager avec les étudiants</small>
          ${manage ? `<div class="class-hero-actions">
            <button type="button" class="link-btn" data-class-action="rename-class">Renommer</button>
                          <button type="button" class="link-btn is-danger" data-class-action="delete-class">Supprimer la classe</button>
          </div>` : ''}
        </div>
      </article>

      ${codeBlock}

      ${attendanceBlock}

      <section class="panel class-section" aria-labelledby="class-schedule-title">
        <div class="panel-head">
          <span class="panel-title" id="class-schedule-title">Emploi du temps</span>
          <span class="chip chip-amber">${schedule.length} échéance(s)</span>
        </div>
        <p class="class-note">Devoirs et examens programmés pour la classe. Ils apparaissent aussi dans le calendrier du tableau de bord.</p>
        <ul class="sched-list">${scheduleRows}</ul>
        ${manage ? `
          <form class="class-form" data-class-form="schedule" novalidate>
            <div class="field"><label for="class-sched-type">Type</label>
              <select id="class-sched-type" class="select" name="type">
                <option value="devoir">Devoir</option>
                <option value="examen">Examen</option>
              </select>
            </div>
            <div class="field"><label for="class-sched-title">Intitulé</label>
              <input id="class-sched-title" type="text" name="title" maxlength="120" placeholder="Ex. : Devoir n°2 — algorithmes" required />
            </div>
            <div class="field"><label for="class-sched-date">Date</label>
              <input id="class-sched-date" type="date" name="date" required />
            </div>
            <div class="field"><label for="class-sched-time">Heure (facultatif)</label>
              <input id="class-sched-time" type="time" name="time" />
            </div>
            <div class="field field-wide"><label for="class-sched-note">Précision (facultatif)</label>
              <input id="class-sched-note" type="text" name="note" maxlength="160" placeholder="Ex. : salle B12, documents autorisés" />
            </div>
            <button type="submit" class="btn btn-primary">Programmer</button>
          </form>` : ''}
      </section>

      <section class="panel class-section" aria-labelledby="class-announces-title">
        <div class="panel-head">
          <span class="panel-title" id="class-announces-title">Annonces</span>
          <span class="chip chip-violet">${announcements.length}</span>
        </div>
        ${manage ? `
          <form class="class-form" data-class-form="announcement" novalidate>
            <div class="field field-wide"><label for="class-announce-title">Titre</label>
              <input id="class-announce-title" type="text" name="title" maxlength="120" placeholder="Ex. : Devoir reporté" />
            </div>
            <div class="field field-wide"><label for="class-announce-body">Message</label>
              <textarea id="class-announce-body" name="body" rows="3" maxlength="2000" placeholder="Ex. : Le devoir est reporté au lundi 30 novembre." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Publier l’annonce</button>
          </form>` : ''}
        <div class="class-feed">${announcementRows}</div>
      </section>

      <section class="panel class-section" aria-labelledby="class-resources-title">
        <div class="panel-head">
          <span class="panel-title" id="class-resources-title">Cours et TD</span>
          <span class="chip chip-indigo">${courses.length + tds.length} document(s)</span>
        </div>
        <p class="class-note">Chaque document est classé automatiquement par matière.${manage ? ' Tu peux renommer, remplacer ou supprimer n’importe quel document de cette classe.' : ''}</p>
        ${resourceBlock('Cours', 'course', courses, manage, cls)}
        ${resourceBlock('TD', 'td', tds, manage, cls)}
      </section>

      <section class="panel class-section" aria-labelledby="class-assignments-title">
        <div class="panel-head">
          <span class="panel-title" id="class-assignments-title">Devoirs & remises</span>
          <span class="chip chip-amber">${assignments.length}</span>
        </div>
        ${manage ? `
          <form class="class-form" data-class-form="assignment" novalidate>
            <div class="field"><label for="class-assign-title">Devoir</label>
              <input id="class-assign-title" type="text" name="title" maxlength="120" placeholder="Ex. : Exercices chapitre 3" required />
            </div>
            <div class="field"><label for="class-assign-date">À rendre le</label>
              <input id="class-assign-date" type="date" name="date" required />
            </div>
            <div class="field field-wide"><label for="class-assign-instructions">Consignes (facultatif)</label>
              <textarea id="class-assign-instructions" name="instructions" rows="2" maxlength="1000" placeholder="Ex. : Dépose un PDF, une copie par étudiant."></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Programmer le devoir</button>
          </form>` : ''}
        <div class="class-assignments">${assignmentRows}</div>
      </section>

      <section class="panel class-section" aria-labelledby="class-grades-title">
        <div class="panel-head">
          <span class="panel-title" id="class-grades-title">${esc(tr('teacher.grades.title', 'Notes de la classe'))}</span>
          <span class="chip chip-mint">${grades.length}</span>
        </div>
        <p class="class-note">${esc(tr('teacher.grades.lead', "Saisis une note sur 20, puis envoie celles de la classe à l’administration : elles deviennent visibles dans l’espace Admin."))}</p>
        ${manage ? `
          <form class="class-form" data-class-form="grade" novalidate>
            <div class="field"><label for="class-grade-student">${esc(tr('teacher.grades.student', 'Étudiant'))}</label>
              <select id="class-grade-student" class="select" name="student"${members.length ? '' : ' disabled'}>
                <option value="">${members.length ? esc(tr('teacher.grades.chooseStudent', 'Choisir un étudiant…')) : esc(tr('teacher.grades.noStudent', 'Aucun étudiant inscrit'))}</option>
                ${members.map((student) => `<option value="${esc(student.id)}">${esc(student.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label for="class-grade-module">${esc(tr('teacher.grades.module', 'Module / matière'))}</label>
              <input id="class-grade-module" type="text" name="module" maxlength="80" placeholder="Ex. : Algorithmique" required />
            </div>
            <div class="field"><label for="class-grade-value">${esc(tr('teacher.grades.value', 'Note / 20'))}</label>
              <input id="class-grade-value" type="number" name="value" min="0" max="20" step="0.25" required />
            </div>
            <div class="field"><label for="class-grade-comment">${esc(tr('teacher.grades.comment', 'Appréciation (facultatif)'))}</label>
              <input id="class-grade-comment" type="text" name="comment" maxlength="160" />
            </div>
            <button type="submit" class="btn btn-primary"${members.length ? '' : ' disabled'}>${esc(tr('teacher.grades.save', 'Enregistrer la note'))}</button>
          </form>
          <div class="class-grade-actions">
            <button type="button" class="btn btn-soft" data-class-action="send-grades">${esc(tr('teacher.grades.send', "Envoyer les notes à l’administration"))}</button>
            <small class="class-note">${cls.gradesSentAt ? esc(tr('teacher.grades.lastSent', `Dernier envoi : ${hostFormatDate(cls.gradesSentAt)}`, { date: hostFormatDate(cls.gradesSentAt) })) : esc(tr('teacher.grades.neverSent', 'Aucun envoi pour le moment.'))}</small>
          </div>` : ''}
        ${gradeRows}
      </section>

      <section class="panel class-section" aria-labelledby="class-forum-title">
        <div class="panel-head">
          <span class="panel-title" id="class-forum-title">Forum de classe</span>
          <span class="chip chip-indigo">${cls.forum.length} message(s)</span>
        </div>
        <p class="class-note">${manage ? 'Tu modères ce forum : tu peux supprimer n’importe quel message.' : 'Pose tes questions sur les cours : ton professeur et les autres étudiants peuvent répondre.'}</p>
        <div class="class-forum">${forumRows}</div>
        <form class="class-form" data-class-form="forum" novalidate>
          ${replyPost ? `<p class="forum-reply-to field-wide">Réponse à ${esc(replyPost.authorName)}<button type="button" class="link-btn" data-class-action="cancel-reply">Annuler</button></p>` : ''}
          <div class="field field-wide"><label for="class-forum-body">Ton message</label>
            <textarea id="class-forum-body" name="body" rows="2" maxlength="2000" placeholder="Écris ta question ou ta réponse…" required></textarea>
          </div>
          <button type="submit" class="btn btn-primary">Envoyer</button>
        </form>
      </section>

      <section class="panel class-section" aria-labelledby="class-members-title">
        <div class="panel-head">
          <span class="panel-title" id="class-members-title">Étudiants inscrits</span>
          <span class="chip chip-mint">${cls.members.length}</span>
        </div>
        ${members.length
          ? `<ul class="class-members">${members.map((student) => `
              <li><span class="avatar avatar-sm" aria-hidden="true">${esc((student.name || '?').trim().charAt(0).toUpperCase())}</span>
                <span><strong>${esc(student.name)}</strong><small>${esc(student.filiere || 'Filière non renseignée')}${student.niveau ? ` · ${esc(student.niveau)}` : ''}</small></span>
              </li>`).join('')}</ul>`
          : '<p class="empty-state">Aucun étudiant inscrit : partage le code de la classe.</p>'}
      </section>`;
  }

  /* ---------------------------------------------------------------
     5. Actions
     --------------------------------------------------------------- */
  function createClass(name, filiere, description) {
    const v = viewer();
    if (v.role !== 'teacher') return { status: 'forbidden' };
    const clean = String(name || '').trim().slice(0, MAX_NAME);
    if (clean.length < 3) return { status: 'name' };
    const list = readClasses();
    const duplicate = list
      .map(normalizeClass)
      .some((cls) => cls.ownerType === v.type && cls.ownerId === v.id
        && cls.name.toLowerCase() === clean.toLowerCase());
    if (duplicate) return { status: 'duplicate' };
    const cls = {
      id: uid('class'),
      name: clean,
      code: makeCode(list),
      filiere: String(filiere || '').trim().slice(0, 60),
      description: String(description || '').trim().slice(0, 160),
      ownerType: v.type,
      ownerId: v.id,
      ownerName: v.name,
      createdAt: new Date().toISOString(),
      members: [],
      announcements: [],
      schedule: [],
      assignments: [],
      forum: [],
    };
    list.push(cls);
    if (!writeClasses(list)) return { status: 'storage' };
    selectedClassId = cls.id;
    log('Classe créée', `${cls.name} · ${v.name}`);
    return { status: 'ok', cls };
  }

  async function uploadFiles(kind, files) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      setNotice('Seul le professeur de la classe peut déposer des documents.', 'error');
      return;
    }
    const list = Array.from(files || []).filter(Boolean);
    if (!list.length) return;
    let added = 0;
    let failure = '';
    for (const file of list) {
      try {
        await ingestFile(file, cls, kind);
        added += 1;
      } catch (error) {
        failure = fileErrorText(error);
      }
    }
    if (added) {
      notifyMembers(cls, `${added} nouveau(x) ${kind === 'td' ? 'TD' : 'cours'} dans ${cls.name}.`);
      log(kind === 'td' ? 'TD déposé' : 'Cours déposé', `${added} fichier(s) · ${cls.name}`);
      toast(`${added} ${kind === 'td' ? 'TD' : 'cours'} ajouté(s) à la classe.`, 'success');
    }
    if (failure) toast(failure, 'error');
    setNotice(failure || '', failure ? 'error' : '');
    filesClassId = '';
    currentFiles = [];
    render();
  }

  async function submitAssignment(file) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !v.id) return;
    /* Un professeur ne rend pas de copie dans sa propre classe. */
    if (canManage(cls, v)) return;
    const assignment = cls.assignments.find((item) => item.id === pendingAssignmentId);
    if (!assignment) return;
    let record;
    try {
      record = await ingestFile(file, cls, 'submission', {
        assignmentId: assignment.id,
        studentId: v.id,
        studentName: v.name,
      });
    } catch (error) {
      toast(fileErrorText(error), 'error');
      return;
    }
    const previous = assignment.submissions.find((entry) => entry.studentId === v.id);
    if (previous) await deleteClassFile(previous.fileId);
    const submission = {
      id: uid('submission'),
      fileId: record.id,
      studentId: v.id,
      studentName: v.name,
      fileName: record.fileName,
      size: record.size,
      at: record.addedAt,
    };
    updateClass(cls.id, (draft) => {
      const target = draft.assignments.find((item) => item.id === assignment.id);
      if (!target) return;
      target.submissions = target.submissions.filter((entry) => entry.studentId !== v.id);
      target.submissions.push(submission);
    });
    const message = `Copie rendue pour « ${assignment.title} » par ${v.name}.`;
    pushNotif([cls.ownerId], cls, message);
    log('Copie rendue', `${assignment.title} · ${v.name}`);
    toast('Ta copie a bien été déposée.', 'success');
    pendingAssignmentId = '';
    filesClassId = '';
    render();
  }

  async function removeClass(cls) {
    try {
      const records = await listClassFiles(cls.id);
      await Promise.all(records.map((record) => deleteClassFile(record.id)));
    } catch (error) { /* les fichiers restent, la classe disparaît */ }
    writeClasses(readClasses().filter((item) => item.id !== cls.id));
    writeNotifs(readNotifs().filter((item) => item.classId !== cls.id));
    selectedClassId = '';
    filesClassId = '';
    currentFiles = [];
    log('Classe supprimée', cls.name);
    setNotice('Classe supprimée.', 'success');
    toast('Classe supprimée.', 'success');
    app()?.refreshNotifications();
    app()?.refreshDashboard();
    render();
  }

  function addSchedule(form) {
    const cls = currentClass();
    if (!cls || !canManage(cls)) return;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim().slice(0, 120);
    const date = String(data.get('date') || '');
    const type = data.get('type') === 'examen' ? 'examen' : 'devoir';
    if (!title) return setNotice('Donne un intitulé au devoir ou à l’examen.', 'error');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setNotice('Choisis une date valide.', 'error');
    const item = {
      id: uid('sched'),
      type,
      title,
      date,
      time: String(data.get('time') || '').slice(0, 5),
      note: String(data.get('note') || '').trim().slice(0, 160),
      createdAt: new Date().toISOString(),
    };
    updateClass(cls.id, (draft) => draft.schedule.push(item));
    notifyMembers(cls, `${type === 'examen' ? 'Examen' : 'Devoir'} programmé : ${title} — ${date}.`);
    raiseAdminAlert({
      kind: 'schedule',
      type,
      title,
      module: title,
      date,
      time: item.time,
      className: cls.name,
      classId: cls.id,
      teacherName: cls.ownerName || viewer().name,
      status: `${type === 'examen' ? 'Examen' : 'Devoir'} programmé`,
    });
    toast(tr('teacher.alert.scheduleAdded', 'Échéance ajoutée : l’administration reçoit une alerte interne.'), 'success');
    setNotice('', '');
    app()?.renderCalendar();
    render();
  }

  function addAnnouncement(form) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls)) return;
    const data = new FormData(form);
    const body = String(data.get('body') || '').trim().slice(0, MAX_BODY);
    const title = String(data.get('title') || '').trim().slice(0, 120);
    if (!body) return setNotice('Écris le texte de l’annonce.', 'error');
    updateClass(cls.id, (draft) => draft.announcements.push({
      id: uid('ann'),
      title,
      body,
      authorName: v.name,
      at: new Date().toISOString(),
    }));
    notifyMembers(cls, `Nouvelle annonce : ${title || body.slice(0, 60)}`);
    log('Annonce publiée', `${cls.name} · ${title || body.slice(0, 40)}`);
    form.reset();
    setNotice('Annonce publiée.', 'success');
    toast('Annonce publiée.', 'success');
    render();
  }

  function addAssignment(form) {
    const cls = currentClass();
    if (!cls || !canManage(cls)) return;
    const data = new FormData(form);
    const title = String(data.get('title') || '').trim().slice(0, 120);
    const date = String(data.get('date') || '');
    if (!title) return setNotice('Donne un titre au devoir.', 'error');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setNotice('Choisis une date de remise valide.', 'error');
    updateClass(cls.id, (draft) => draft.assignments.push({
      id: uid('assign'),
      title,
      date,
      instructions: String(data.get('instructions') || '').trim().slice(0, 1000),
      createdAt: new Date().toISOString(),
      submissions: [],
    }));
    notifyMembers(cls, `Nouveau devoir à rendre : ${title} — ${date}.`);
    raiseAdminAlert({
      kind: 'assignment',
      type: 'devoir',
      title,
      module: title,
      date,
      time: '',
      className: cls.name,
      classId: cls.id,
      teacherName: cls.ownerName || viewer().name,
      status: 'Devoir programmé',
    });
    toast(tr('teacher.alert.assignmentAdded', 'Devoir programmé : l’administration reçoit une alerte interne.'), 'success');
    setNotice('', '');
    app()?.renderCalendar();
    render();
  }

  /** Reporte un devoir ou un examen de l'emploi du temps et alerte l'administration. */
  function rescheduleSchedule(scheduleId) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      toast('Seul le professeur de la classe peut reporter une échéance.', 'error');
      return;
    }
    const item = cls.schedule.find((entry) => entry.id === scheduleId);
    if (!item) return;
    const value = window.prompt(`Nouvelle date (AAAA-MM-JJ) pour « ${item.title} »`, item.date);
    if (value == null) return;
    const date = value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setNotice('Date invalide : utilise le format AAAA-MM-JJ.', 'error');
    const timeValue = window.prompt('Nouvelle heure (HH:MM, vide pour conserver l’actuelle)', item.time || '');
    if (timeValue == null) return;
    const time = timeValue.trim().slice(0, 5);
    if (time && !/^\d{2}:\d{2}$/.test(time)) return setNotice('Heure invalide : utilise le format HH:MM.', 'error');
    const previous = `${item.date}${item.time ? ` ${item.time}` : ''}`;
    updateClass(cls.id, (draft) => {
      const target = draft.schedule.find((entry) => entry.id === scheduleId);
      if (!target) return;
      target.date = date;
      target.time = time;
      target.previousDate = item.date;
      target.previousTime = item.time || '';
      target.rescheduledAt = new Date().toISOString();
    });
    notifyMembers(cls, `${item.type === 'examen' ? 'Examen' : 'Devoir'} reporté : ${item.title} — ${date}${time ? ` ${time}` : ''}.`);
    raiseAdminAlert({
      kind: 'reschedule',
      type: item.type,
      title: item.title,
      module: item.title,
      date,
      time,
      previous,
      className: cls.name,
      classId: cls.id,
      teacherName: v.name,
      status: `${item.type === 'examen' ? 'Examen' : 'Devoir'} reporté`,
    });
    toast(tr('teacher.alert.scheduleMoved', 'Échéance reportée : l’administration reçoit une alerte interne.'), 'success');
    setNotice('', '');
    app()?.renderCalendar();
    render();
  }

  /** Reporte la date de remise d'un devoir et alerte l'administration. */
  function rescheduleAssignment(assignmentId) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      toast('Seul le professeur de la classe peut reporter un devoir.', 'error');
      return;
    }
    const assignment = cls.assignments.find((entry) => entry.id === assignmentId);
    if (!assignment) return;
    const value = window.prompt(`Nouvelle date de remise (AAAA-MM-JJ) pour « ${assignment.title} »`, assignment.date);
    if (value == null) return;
    const date = value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setNotice('Date invalide : utilise le format AAAA-MM-JJ.', 'error');
    const previous = assignment.date;
    updateClass(cls.id, (draft) => {
      const target = draft.assignments.find((entry) => entry.id === assignmentId);
      if (!target) return;
      target.date = date;
      target.previousDate = previous;
      target.rescheduledAt = new Date().toISOString();
    });
    notifyMembers(cls, `Devoir reporté : ${assignment.title} — ${date}.`);
    raiseAdminAlert({
      kind: 'reschedule',
      type: 'devoir',
      title: assignment.title,
      module: assignment.title,
      date,
      time: '',
      previous,
      className: cls.name,
      classId: cls.id,
      teacherName: v.name,
      status: 'Devoir reporté',
    });
    toast(tr('teacher.alert.assignmentMoved', 'Devoir reporté : l’administration reçoit une alerte interne.'), 'success');
    setNotice('', '');
    app()?.renderCalendar();
    render();
  }

  /** Enregistre une note sur 20 pour un étudiant inscrit à la classe. */
  function addGrade(form) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      toast(tr('teacher.grades.teacherOnly', 'Seul le professeur de la classe peut saisir des notes.'), 'error');
      return;
    }
    const data = new FormData(form);
    const studentId = String(data.get('student') || '');
    const module = String(data.get('module') || '').trim().slice(0, 80);
    const raw = String(data.get('value') || '').trim().replace(',', '.');
    if (!raw) return setNotice(tr('teacher.grades.badValue', 'Saisis la note sur 20.'), 'error');
    const value = Number(raw);
    const student = (app()?.participants() || [])
      .find((participant) => participant.id === studentId && cls.members.includes(participant.id));
    if (!student) return setNotice(tr('teacher.grades.badStudent', 'Choisis un étudiant inscrit à la classe.'), 'error');
    if (!module) return setNotice(tr('teacher.grades.badModule', 'Indique le module ou la matière de la note.'), 'error');
    if (!Number.isFinite(value) || value < 0 || value > 20) {
      return setNotice(tr('teacher.grades.badRange', 'La note doit être comprise entre 0 et 20.'), 'error');
    }
    updateClass(cls.id, (draft) => draft.grades.push({
      id: uid('grade'),
      studentId,
      studentName: student.name,
      module,
      value: Math.round(value * 100) / 100,
      comment: String(data.get('comment') || '').trim().slice(0, 160),
      at: new Date().toISOString(),
      teacherName: v.name,
      sentAt: '',
    }));
    form.reset();
    setNotice('', '');
    toast(tr('teacher.grades.added', `Note enregistrée pour ${student.name} : ${Math.round(value * 100) / 100}/20.`, { name: student.name, value: Math.round(value * 100) / 100 }), 'success');
    render();
  }

  /** Envoie à l'administration toutes les notes non encore transmises. */
  function sendGrades() {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      toast(tr('teacher.grades.teacherOnly', 'Seul le professeur de la classe peut envoyer les notes.'), 'error');
      return;
    }
    if (!cls.grades.length) return setNotice(tr('teacher.grades.noneToSend', 'Aucune note à envoyer pour le moment.'), 'error');
    const pending = cls.grades.filter((grade) => !grade.sentAt);
    if (!pending.length) return setNotice(tr('teacher.grades.alreadySent', 'Toutes les notes ont déjà été envoyées à l’administration.'), 'info');
    const at = new Date().toISOString();
    updateClass(cls.id, (draft) => {
      draft.grades.forEach((grade) => { if (!grade.sentAt) grade.sentAt = at; });
      draft.gradesSentAt = at;
    });
    raiseAdminAlert({
      kind: 'grades',
      type: 'notes',
      title: `Notes de ${cls.name}`,
      module: `${pending.length} note(s) · ${Array.from(new Set(pending.map((grade) => grade.module))).join(', ')}`,
      date: at.slice(0, 10),
      time: at.slice(11, 16),
      className: cls.name,
      classId: cls.id,
      teacherName: v.name,
      status: 'Notes envoyées',
      count: pending.length,
    });
    toast(tr('teacher.grades.toastSent', `${pending.length} note(s) envoyée(s) à l’administration.`, { n: pending.length }), 'success');
    setNotice(tr('teacher.grades.noticeSent', `Notes envoyées à l’administration : ${pending.length}.`, { n: pending.length }), 'success');
    render();
  }

  function addForumPost(form) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !v.id) return;
    const data = new FormData(form);
    const body = String(data.get('body') || '').trim().slice(0, MAX_BODY);
    if (!body) return setNotice('Ton message est vide.', 'error');
    const parent = replyTarget ? cls.forum.find((post) => post.id === replyTarget) : null;
    const post = {
      id: uid('post'),
      parentId: parent ? parent.id : '',
      authorId: v.id,
      authorName: v.name,
      role: canManage(cls, v) ? 'teacher' : 'student',
      body,
      at: new Date().toISOString(),
    };
    updateClass(cls.id, (draft) => draft.forum.push(post));

    if (parent && parent.authorId !== v.id) {
      pushNotif([parent.authorId], cls, `Réponse de ${v.name} sur le forum de ${cls.name}.`);
    } else if (!parent && v.role === 'student') {
      pushNotif([cls.ownerId], cls, `Nouvelle question de ${v.name} sur le forum de ${cls.name}.`);
    }
    replyTarget = '';
    form.reset();
    setNotice('', '');
    render();
  }

  function deleteForumPost(postId) {
    const cls = currentClass();
    const v = viewer();
    if (!cls) return;
    const post = cls.forum.find((item) => item.id === postId);
    if (!post) return;
    if (!canManage(cls, v) && post.authorId !== v.id) {
      toast('Seul l’auteur ou le professeur peut supprimer ce message.', 'error');
      return;
    }
    if (!window.confirm('Supprimer ce message et ses réponses ?')) return;
    updateClass(cls.id, (draft) => {
      draft.forum = draft.forum.filter((item) => item.id !== postId && item.parentId !== postId);
    });
    render();
  }

  /** Désigne (ou remplace) le responsable de classe et lui envoie le code. */
  function assignDelegate(form) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canManage(cls, v)) {
      return setNotice('Seul le professeur de la classe peut désigner le responsable.', 'error');
    }
    const studentId = String(new FormData(form).get('delegate') || '');
    const student = (app()?.participants() || [])
      .find((participant) => participant.id === studentId && cls.members.includes(participant.id));
    if (!student) return setNotice('Choisis un étudiant déjà inscrit à la classe.', 'error');
    pushNotif([student.id], cls, student.id === cls.delegateId
      ? `Code de ${cls.name} : ${cls.code}.`
      : `Tu es responsable de ${cls.name}. Code de la classe : ${cls.code}.`);
    if (student.id !== cls.delegateId) {
      const previousId = cls.delegateId;
      const previousName = cls.delegateName;
      updateClass(cls.id, (draft) => {
        draft.delegateId = student.id;
        draft.delegateName = student.name;
        draft.delegateSince = new Date().toISOString();
      });
      if (previousId) pushNotif([previousId], cls, `${student.name} devient responsable de ${cls.name} à ta place.`);
      log(previousId ? 'Responsable remplacé' : 'Code de classe envoyé',
        `${cls.name} · ${previousName ? `${previousName} → ` : ''}${student.name}`);
    }
    toast(`Code ${cls.code} envoyé à ${student.name}.`, 'success');
    setNotice('', '');
    render();
  }

  /** Retire le responsable : le professeur redevient seul maître de l'appel. */
  function clearDelegate() {
    const cls = currentClass();
    const v = viewer();
    if (!cls) return;
    if (!canManage(cls, v)) {
      toast('Seul le professeur de la classe peut retirer le responsable.', 'error');
      return;
    }
    if (!cls.delegateId) return;
    if (!window.confirm(`Retirer ${cls.delegateName || 'le responsable'} de son rôle de responsable ? Le code de la classe ne change pas.`)) return;
    const previousId = cls.delegateId;
    updateClass(cls.id, (draft) => {
      draft.delegateId = '';
      draft.delegateName = '';
      draft.delegateSince = '';
    });
    pushNotif([previousId], cls, `Tu n’es plus responsable de ${cls.name}. Le professeur reprend la main.`);
    log('Responsable retiré', cls.name);
    toast('Responsable retiré : le professeur gère seul la classe.', 'success');
    render();
  }

  /** Le responsable (ou le professeur) repartage le code à tous les étudiants. */
  function shareClassCode() {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canMarkAttendance(cls, v)) {
      toast('Seul le professeur ou le responsable peut partager le code.', 'error');
      return;
    }
    const at = new Date().toISOString();
    updateClass(cls.id, (draft) => { draft.codeSharedAt = at; });
    const recipients = cls.members.filter((id) => id !== v.id);
    pushNotif(recipients, cls, `${v.name} partage le code de ${cls.name} : ${cls.code}.`);
    log('Code de classe partagé', `${cls.name} · ${v.name}`);
    toast(recipients.length
      ? 'Code partagé avec les étudiants de la classe.'
      : 'Aucun autre étudiant inscrit pour le moment.', recipients.length ? 'success' : 'info');
    render();
  }

  /** Ouvre un appel (module, date, heure) pour la classe. */
  function addRollcall(form) {
    const cls = currentClass();
    const v = viewer();
    if (!cls || !canMarkAttendance(cls, v)) {
      return setNotice('Seul le professeur ou le responsable peut ouvrir l’appel.', 'error');
    }
    const data = new FormData(form);
    const module = String(data.get('module') || '').trim().slice(0, 80);
    const date = String(data.get('date') || '');
    const time = String(data.get('time') || '').slice(0, 5);
    if (!module) return setNotice('Indique le module de l’appel.', 'error');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setNotice('Choisis la date de l’appel.', 'error');
    if (!/^\d{2}:\d{2}$/.test(time)) return setNotice('Choisis l’heure du cours.', 'error');
    const call = {
      id: uid('rollcall'),
      module,
      date,
      time,
      createdAt: new Date().toISOString(),
      byId: v.id,
      by: v.name,
      records: [],
    };
    updateClass(cls.id, (draft) => draft.rollcalls.push(call));
    log('Appel ouvert', `${cls.name} · ${module} · ${date} ${time}`);
    setNotice('', '');
    toast('Appel ouvert : marque les présents et les absents.', 'success');
    render();
  }

  /** Marque un étudiant présent ou absent (professeur et responsable uniquement). */
  function markStudentAttendance(rollcallId, studentId, status) {
    const cls = currentClass();
    const v = viewer();
    if (!cls) return;
    if (!canMarkAttendance(cls, v)) {
      toast('Seul le professeur ou le responsable de classe peut modifier la présence.', 'error');
      return;
    }
    if (status !== 'present' && status !== 'absent') return;
    const participants = app()?.participants() || [];
    const student = participants.find((participant) => participant.id === studentId);
    const studentName = student ? student.name : 'Étudiant';
    const at = new Date().toISOString();
    const updated = updateClass(cls.id, (draft) => {
      const call = draft.rollcalls.find((item) => item.id === rollcallId);
      if (!call) return;
      if (!Array.isArray(call.records)) call.records = [];
      const record = call.records.find((entry) => entry.studentId === studentId);
      const next = { studentId, studentName, filiere: student ? student.filiere || '' : '', status, at, byId: v.id, byName: v.name };
      if (record) Object.assign(record, next);
      else call.records.push(next);
    });
    const call = updated ? updated.rollcalls.find((item) => item.id === rollcallId) : null;
    if (!call) return;
    if (status === 'absent') {
      log('Absence enregistrée', `${studentName} · ${call.module} · ${call.date} ${call.time} · ${updated.name}`);
      toast(`${studentName} marqué absent : l’administration est prévenue.`, 'info');
    } else {
      toast(`${studentName} marqué présent.`, 'success');
    }
    render();
  }

  function deleteRollcall(rollcallId) {
    const cls = currentClass();
    const v = viewer();
    if (!cls) return;
    if (!canMarkAttendance(cls, v)) {
      toast('Seul le professeur ou le responsable de classe peut supprimer un appel.', 'error');
      return;
    }
    if (!window.confirm('Supprimer cet appel ? Les absences associées seront retirées de l’administration.')) return;
    updateClass(cls.id, (draft) => {
      draft.rollcalls = draft.rollcalls.filter((item) => item.id !== rollcallId);
    });
    toast('Appel supprimé.', 'success');
    render();
  }

  /* ---------------------------------------------------------------
     6. Démarrage et événements
     --------------------------------------------------------------- */
  function onDetailClick(event) {
    const trigger = event.target.closest('[data-class-action]');
    if (!trigger) return;
    const action = trigger.dataset.classAction;
    const cls = currentClass();

    if (action === 'focus-create') {
      const form = byId('class-create-form');
      if (form) {
        form.hidden = false;
        byId('class-name')?.focus();
      }
      return;
    }
    if (action === 'focus-join') {
      const form = byId('class-join-form');
      if (form) {
        form.hidden = false;
        byId('class-join-code')?.focus();
      }
      return;
    }
    if (!cls) return;

    if (action === 'open-file') {
      openStoredFile(trigger.dataset.fileId);
      return;
    }
    if (action === 'rename-class') {
      if (!canManage(cls)) return;
      const value = window.prompt('Nouveau nom de la classe', cls.name);
      if (value == null) return;
      const clean = value.trim().slice(0, MAX_NAME);
      if (clean.length < 3) return setNotice('Le nom doit contenir au moins 3 caractères.', 'error');
      updateClass(cls.id, (draft) => { draft.name = clean; });
      toast('Classe renommée.', 'success');
      render();
      return;
    }
    if (action === 'delete-class') {
      if (!canManage(cls)) return;
      if (!window.confirm(`Supprimer la classe « ${cls.name} » ? Cours, TD, devoirs et forum seront définitivement effacés.`)) return;
      removeClass(cls);
      return;
    }
    if (action === 'share-code') {
      shareClassCode();
      return;
    }
    if (action === 'clear-delegate') {
      clearDelegate();
      return;
    }
    if (action === 'mark-attendance') {
      markStudentAttendance(trigger.dataset.rollcallId, trigger.dataset.studentId, trigger.dataset.status);
      return;
    }
    if (action === 'delete-rollcall') {
      deleteRollcall(trigger.dataset.rollcallId);
      return;
    }
    if (!canManage(cls) && !['reply', 'cancel-reply', 'submit-assignment', 'delete-post'].includes(action)) {
      toast('Action réservée au professeur de la classe.', 'error');
      return;
    }

    if (action === 'delete-announcement') {
      if (!window.confirm('Supprimer cette annonce ?')) return;
      updateClass(cls.id, (draft) => {
        draft.announcements = draft.announcements.filter((item) => item.id !== trigger.dataset.announcementId);
      });
      render();
      return;
    }
    if (action === 'reschedule-schedule') {
      rescheduleSchedule(trigger.dataset.scheduleId);
      return;
    }
    if (action === 'reschedule-assignment') {
      rescheduleAssignment(trigger.dataset.assignmentId);
      return;
    }
    if (action === 'send-grades') {
      sendGrades();
      return;
    }
    if (action === 'delete-schedule') {
      if (!window.confirm('Retirer cette échéance de l’emploi du temps ?')) return;
      updateClass(cls.id, (draft) => {
        draft.schedule = draft.schedule.filter((item) => item.id !== trigger.dataset.scheduleId);
      });
      app()?.renderCalendar();
      render();
      return;
    }
    if (action === 'delete-assignment') {
      const assignment = cls.assignments.find((item) => item.id === trigger.dataset.assignmentId);
      if (!assignment) return;
      if (!window.confirm('Supprimer ce devoir et toutes les copies rendues ?')) return;
      assignment.submissions.forEach((entry) => deleteClassFile(entry.fileId));
      updateClass(cls.id, (draft) => {
        draft.assignments = draft.assignments.filter((item) => item.id !== assignment.id);
      });
      filesClassId = '';
      render();
      return;
    }
    if (action === 'rename-file') {
      const record = currentFiles.find((item) => item.id === trigger.dataset.fileId);
      if (!record) return;
      const value = window.prompt('Nouveau nom du document', record.name);
      if (value == null) return;
      const clean = value.trim().slice(0, 120);
      if (!clean) return toast('Le nom ne peut pas être vide.', 'error');
      saveClassFile({ ...record, name: clean }).then(() => {
        filesClassId = '';
        render();
        toast('Document renommé.', 'success');
      });
      return;
    }
    if (action === 'delete-file') {
      const record = currentFiles.find((item) => item.id === trigger.dataset.fileId);
      if (!record) return;
      if (!window.confirm('Supprimer ce document de la classe ?')) return;
      deleteClassFile(record.id).then(() => {
        filesClassId = '';
        render();
        toast('Document supprimé.', 'success');
      });
      return;
    }
    if (action === 'reply') {
      replyTarget = trigger.dataset.postId;
      render();
      byId('class-forum-body')?.focus();
      return;
    }
    if (action === 'cancel-reply') {
      replyTarget = '';
      render();
      return;
    }
    if (action === 'delete-post') {
      deleteForumPost(trigger.dataset.postId);
      return;
    }
    if (action === 'submit-assignment') {
      if (canManage(cls)) return;
      pendingAssignmentId = trigger.dataset.assignmentId;
      const input = byId('class-submit-input');
      if (input) {
        input.value = '';
        input.click();
      }
    }
  }

  function onDetailSubmit(event) {
    const form = event.target.closest('[data-class-form]');
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.classForm;
    if (kind === 'schedule') addSchedule(form);
    else if (kind === 'announcement') addAnnouncement(form);
    else if (kind === 'assignment') addAssignment(form);
    else if (kind === 'grade') addGrade(form);
    else if (kind === 'forum') addForumPost(form);
    else if (kind === 'delegate') assignDelegate(form);
    else if (kind === 'rollcall') addRollcall(form);
  }

  function onDetailChange(event) {
    const input = event.target.closest('[data-class-upload]');
    if (!input) return;
    const kind = input.dataset.classUpload === 'td' ? 'td' : 'course';
    /* Copier la liste avant de vider le champ, sinon elle se vide avec lui. */
    const files = Array.from(input.files || []);
    input.value = '';
    uploadFiles(kind, files);
  }

  function joinFromForm(inputId, messageId, after) {
    const input = byId(inputId);
    const result = joinByCode(input ? input.value : '');
    const messages = {
      login: 'Connecte-toi pour rejoindre une classe.',
      code: 'Saisis le code à 6 caractères fourni par ton professeur.',
      notfound: 'Aucune classe ne correspond à ce code.',
      owner: 'Tu es le professeur de cette classe.',
      already: 'Tu es déjà inscrit à cette classe.',
      storage: 'La classe n’a pas pu être enregistrée.',
      joined: 'Tu es inscrit à la classe.',
    };
    const tone = result.status === 'joined' ? 'success' : result.status === 'notfound' || result.status === 'code' ? 'error' : 'info';
    const text = messages[result.status] || '';
    if (messageId === 'classes-message') {
      /* Le rendu suivant réécrit ce message : il doit passer par l'état local. */
      setNotice(text, tone);
    } else {
      const message = byId(messageId);
      if (message) {
        message.className = `form-message${tone ? ` is-${tone}` : ''}`;
        message.textContent = text;
      }
    }
    if (input) input.value = '';
    if (result.status === 'joined' || result.status === 'already' || result.status === 'owner') {
      if (input) input.value = '';
      toast(messages[result.status], result.status === 'joined' ? 'success' : 'info');
      render();
      app()?.refreshDashboard();
      if (after) after(result);
    } else if (result.status === 'notfound' || result.status === 'code') {
      toast(messages[result.status], 'error');
    }
  }

  function init() {
    if (wired) return;
    wired = true;

    byId('class-select')?.addEventListener('change', (event) => {
      selectedClassId = event.target.value;
      replyTarget = '';
      setNotice('', '');
      render();
    });

    const createToggle = byId('class-create-toggle');
    const createForm = byId('class-create-form');
    createToggle?.addEventListener('click', () => {
      if (!createForm) return;
      createForm.hidden = !createForm.hidden;
      if (!createForm.hidden) {
        const user = app()?.user();
        const filiere = byId('class-filiere');
        if (filiere && !filiere.value) filiere.value = (user && user.filiere) || '';
        byId('class-name')?.focus();
      }
    });

    createForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = createClass(
        byId('class-name')?.value,
        byId('class-filiere')?.value,
        byId('class-description')?.value,
      );
      const messages = {
        forbidden: 'Seul un professeur (ou l’administrateur) peut créer une classe.',
        name: 'Le nom de la classe doit contenir au moins 3 caractères.',
        duplicate: 'Tu as déjà une classe portant ce nom.',
        storage: 'Mémoire du navigateur pleine : la classe n’a pas été créée.',
      };
      if (result.status !== 'ok') {
        setNotice(messages[result.status] || 'La classe n’a pas pu être créée.', 'error');
        toast(messages[result.status] || 'Création impossible.', 'error');
        return;
      }
      createForm.reset();
      createForm.hidden = true;
      setNotice(`Classe « ${result.cls.name} » créée. Code : ${result.cls.code}.`, 'success');
      toast('Classe créée.', 'success');
      app()?.refreshDashboard();
      render();
    });

    byId('class-join-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      joinFromForm('class-join-code', 'classes-message');
    });

    byId('profile-class-join')?.addEventListener('click', () => {
      joinFromForm('profile-class-code', 'profile-class-message');
    });

    byId('class-submit-input')?.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) submitAssignment(file);
    });

    const detail = byId('class-detail');
    detail?.addEventListener('click', onDetailClick);
    detail?.addEventListener('submit', onDetailSubmit);
    detail?.addEventListener('change', onDetailChange);

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-class-open]');
      if (!trigger) return;
      openClass(trigger.dataset.classOpen);
    });
  }

  function openClass(id) {
    if (!id) return;
    selectedClassId = id;
    replyTarget = '';
    const userId = notifUserId();
    if (userId && readNotifs().some((item) => item.userId === userId && item.classId === id && !item.read)) {
      const list = readNotifs();
      let changed = false;
      list.forEach((item) => {
        if (item.userId === userId && item.classId === id && !item.read) { item.read = true; changed = true; }
      });
      if (changed) writeNotifs(list);
      app()?.refreshNotifications();
    }
    const panel = byId('notif-panel');
    if (panel && !panel.hidden) {
      panel.hidden = true;
      byId('notif-btn')?.setAttribute('aria-expanded', 'false');
    }
    const host = app();
    if (host && host.openModule) host.openModule('classes');
    else render();
  }

  /* ---------------------------------------------------------------
     Tableau de bord et calendrier
     --------------------------------------------------------------- */
  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2)
      .map((word) => word.charAt(0)).join('').toUpperCase() || '?';
  }

  function renderDashboardClasses() {
    const grid = byId('dash-class-grid');
    const v = viewer();
    syncIdentity(v);
    if (!grid) return;
    const classes = v.id ? visibleClasses(v) : [];

    if (!classes.length) {
      grid.innerHTML = `
        <article class="class-empty-card">
          <strong>${v.role === 'teacher' ? 'Crée ta première classe' : 'Rejoins une classe'}</strong>
          <p>${v.role === 'teacher'
            ? 'Dépose cours et TD, programme les devoirs et publie tes annonces.'
            : 'Utilise le code fourni par ton professeur pour accéder aux cours et aux devoirs.'}</p>
          <button type="button" class="btn btn-primary" data-module="classes">Ouvrir ${v.role === 'teacher' ? 'l’espace professeur' : 'mes classes'}</button>
        </article>`;
      return;
    }

    const palette = ['is-deep', 'is-mid', 'is-soft'];
    grid.innerHTML = classes.slice(0, 3).map((cls, index) => {
      const participants = app()?.participants() || [];
      const names = cls.members
        .map((id) => participants.find((participant) => participant.id === id))
        .filter(Boolean)
        .slice(0, 3);
      const avatars = names.map((student) => `<span class="mini-avatar">${esc(initials(student.name))}</span>`).join('');
      const more = cls.members.length > names.length
        ? `<span class="more">+${cls.members.length - names.length}</span>`
        : '';
      return `
        <button type="button" class="class-card ${palette[index % palette.length]}" data-class-open="${esc(cls.id)}">
          <h4>${esc(cls.name)}</h4>
          <span class="class-avatars" aria-hidden="true">${avatars}${more}</span>
          <span class="class-meta"><span data-class-count="${esc(cls.id)}">— support(s)</span></span>
          <span class="class-meta"><span>Enseignant : ${esc(cls.ownerName || '—')}</span></span>
        </button>`;
    }).join('');

    classes.slice(0, 3).forEach((cls) => {
      listClassFiles(cls.id).then((records) => {
        const target = grid.querySelector(`[data-class-count="${cls.id}"]`);
        if (target) target.textContent = `${records.length} support${records.length > 1 ? 's' : ''}`;
      }).catch(() => {});
    });
  }

  /** Données compactes pour le tableau de bord : classes, étudiants, copies. */
  function dashboardSummary() {
    const v = viewer();
    const classes = visibleClasses(v);
    const participants = app()?.participants() || [];
    const submitted = new Map();
    let pendingCorrections = 0;
    let assignmentsDue = 0;

    classes.forEach((cls) => {
      cls.assignments.forEach((item) => {
        const list = Array.isArray(item.submissions) ? item.submissions : [];
        pendingCorrections += list.length;
        if (v.role === 'student' && !list.some((entry) => entry.studentId === v.id)) assignmentsDue += 1;
        list.forEach((entry) => {
          const previous = submitted.get(entry.studentId);
          if (!previous || String(entry.at) > String(previous.at)) {
            submitted.set(entry.studentId, { ...entry, assignment: item.title, className: cls.name });
          }
        });
      });
    });

    const students = [];
    classes.forEach((cls) => {
      cls.members.forEach((id) => {
        if (students.some((student) => student.id === id)) return;
        const participant = participants.find((entry) => entry.id === id);
        if (!participant) return;
        students.push({
          id,
          name: participant.name,
          filiere: participant.filiere || cls.filiere || '',
          niveau: participant.niveau || '',
          submission: submitted.get(id) || null,
        });
      });
    });

    return {
      role: v.role,
      id: v.id,
      name: v.name,
      classes,
      students,
      todayEvents: eventsForDay(new Date()),
      pendingCorrections: v.role === 'teacher' ? pendingCorrections : 0,
      assignmentsDue,
    };
  }

  /** Échéances de classe pour une date, utilisées par le calendrier. */
  function eventsForDay(date) {
    const v = viewer();
    if (!v.id) return [];
    const key = ymd(date);
    const events = [];
    visibleClasses(v).forEach((cls) => {
      cls.schedule.forEach((item) => {
        if (item.date === key) {
          events.push({
            type: item.type === 'examen' ? 'Examen' : 'Devoir',
            title: item.title,
            className: cls.name,
            classId: cls.id,
          });
        }
      });
    });
    return events;
  }

  /** Toutes les classes, en lecture seule, pour la supervision de l'administration. */
  function allClasses() {
    return readClasses().map(normalizeClass).map((cls) => ({
      id: cls.id,
      name: cls.name,
      ownerName: cls.ownerName || '—',
      filiere: cls.filiere || '',
      members: cls.members.length,
      schedule: cls.schedule.length,
      assignments: cls.assignments.length,
      grades: cls.grades.length,
    })).sort((first, second) => first.name.localeCompare(second.name, 'fr'));
  }

  /** Notes déjà envoyées à l'administration, toutes classes confondues. */
  function allGrades() {
    const participants = app()?.participants() || [];
    const rows = [];
    readClasses().map(normalizeClass).forEach((cls) => {
      cls.grades.filter((grade) => grade && grade.sentAt).forEach((grade) => {
        const student = participants.find((participant) => participant.id === grade.studentId);
        rows.push({
          ...grade,
          studentName: grade.studentName || (student ? student.name : 'Élève'),
          className: cls.name,
          classId: cls.id,
          filiere: cls.filiere || '',
          ownerName: cls.ownerName || '',
        });
      });
    });
    return rows.sort((first, second) => String(second.sentAt).localeCompare(String(first.sentAt))).slice(0, 500);
  }

  /** Fichiers de classe visibles par l'utilisateur, pour le téléchargement sélectif. */
  function filesForViewer() {
    const v = viewer();
    if (!v.id) return Promise.resolve([]);
    return Promise.all(visibleClasses(v).map((cls) => listClassFiles(cls.id)
      .then((records) => (Array.isArray(records) ? records : [])
        /* Une copie rendue ne reste visible que par son auteur et le professeur. */
        .filter((record) => record && (record.kind !== 'submission' || record.studentId === v.id))
        .map((record) => ({ ...record, className: cls.name })))))
      .then((groups) => groups.flat())
      .catch(() => []);
  }

  /* script.js est chargé avant teacher.js : il ne peut pas appeler init().
     Le module se branche donc lui-même, une seule fois (garde `wired`). */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.BQ_CLASSES = {
    init,
    render,
    renderDashboardClasses,
    filesForViewer,
    notificationsFor,
    unreadCount,
    clearNotifications,
    eventsForDay,
    dashboardSummary,
    openClass,
    absences: readAbsences,
    adminAlerts: readAlerts,
    allClasses,
    allGrades,
  };
})();
