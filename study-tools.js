/* ---------------------------------------------------------------
   ByteQuest — outils d'étude locaux.
   Découpe un cours PDF en parties repérables, sélectionne la partie
   liée à une question et prépare une correction sourcée.
   Aucun appel réseau : tout est calculé dans le navigateur.
   --------------------------------------------------------------- */
(function () {
  'use strict';

  const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();

  const normalize = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const STOPWORDS = new Set(('le la les un une des du de d au aux a et ou ni mais donc or car que qui quoi dont ' +
    'ou quand comme pour par avec sans sur sous dans entre vers chez est sont etre avoir ont cette ces cet ' +
    'son sa ses leur leurs il elle ils elles on nous vous je tu se ce cela ceci plus moins tres tout tous ' +
    'toute toutes autre autres meme ainsi alors apres avant pendant depuis chaque plusieurs peut doivent doit ' +
    'quel quelle quels quelles explique expliquer donner donnez calculer calculez montrer montrez dire dites ' +
    'exercice exercices question questions partie chapitre cours page').split(/\s+/));

  /** Mots significatifs d'un texte (fréquence décroissante). */
  function keywords(text, limit = 16) {
    const counts = new Map();
    const words = String(text || '').match(/[\p{L}][\p{L}'’-]{3,}/gu) || [];
    words.forEach((raw) => {
      const key = normalize(raw).replace(/^(?:[dlmntsjc]|qu)['’]/, '');
      if (key.length < 4 || STOPWORDS.has(key)) return;
      if (!counts.has(key)) counts.set(key, 0);
      counts.set(key, counts.get(key) + 1);
    });
    return Array.from(counts.entries())
      .sort((first, second) => second[1] - first[1])
      .slice(0, limit)
      .map(([word]) => word);
  }

  const shortTitle = (text, fallback) => {
    const firstSentence = String(text || '').split(/(?<=[.!?])\s/)[0] || '';
    const words = clean(firstSentence).split(' ').slice(0, 10).join(' ');
    const title = words.length > 74 ? `${words.slice(0, 71)}…` : words;
    return title || fallback;
  };

  const looksLikeHeading = (line) => {
    const value = clean(line);
    return value.length > 2
      && value.length <= 78
      && !/[.!?;:]$/.test(value)
      && !/^[-•*]/.test(value)
      && /[\p{L}]/u.test(value);
  };

  /**
   * Découpe le texte d'un PDF en parties stables (id, titre, page estimée).
   * Les titres courts sans ponctuation finale servent de séparateurs.
   */
  function buildSections(text) {
    const lines = String(text || '')
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => clean(line))
      .filter((line) => line.length > 1);

    const source = lines.length ? lines : [clean(text)].filter(Boolean);
    const sections = [];
    let buffer = [];
    let length = 0;
    let charsBefore = 0;

    const flush = () => {
      if (!buffer.length) return;
      const body = buffer.join('\n');
      const index = sections.length;
      sections.push({
        id: `sec-${index + 1}`,
        index,
        title: shortTitle(buffer[0], `Partie ${index + 1}`),
        text: body,
        page: Math.max(1, Math.floor(charsBefore / 2600) + 1),
      });
      charsBefore += body.length;
      buffer = [];
      length = 0;
    };

    source.forEach((line) => {
      if (looksLikeHeading(line) && length > 120) flush();
      buffer.push(line);
      length += line.length;
      if (length >= 780) flush();
    });
    flush();

    if (sections.length === 1 && sections[0].text.length > 1800) {
      const words = sections[0].text.split(/\s+/);
      const chunks = [];
      const size = Math.ceil(words.length / 6);
      for (let index = 0; index < 6; index += 1) {
        const part = words.slice(index * size, (index + 1) * size).join(' ');
        if (part) chunks.push(part);
      }
      return chunks.map((chunk, index) => ({
        id: `sec-${index + 1}`,
        index,
        title: shortTitle(chunk, `Partie ${index + 1}`),
        text: chunk,
        page: index + 1,
      }));
    }

    return sections.slice(0, 40);
  }

  const sectionScore = (section, needles) => {
    const haystack = normalize(`${section.title} ${section.text}`);
    return needles.reduce((score, needle) => (haystack.includes(needle) ? score + 1 : score), 0);
  };

  /** Meilleure partie d'un cours pour un texte donné. */
  function bestSection(sections, query) {
    const needles = keywords(query, 14);
    let best = null;
    let bestScore = 0;
    (sections || []).forEach((section) => {
      const score = sectionScore(section, needles);
      if (score > bestScore) { best = section; bestScore = score; }
    });
    return { section: best, score: bestScore };
  }

  /** Partie qui contient un extrait (mémorisation des cartes / questions). */
  function sectionForText(sections, text) {
    const needle = normalize(text).slice(0, 80);
    if (!needle) return null;
    const exact = (sections || []).find((section) => normalize(section.text).includes(needle));
    if (exact) return exact;
    return bestSection(sections, text).section;
  }

  /** Extrait la phrase de la partie la plus proche de la question. */
  function excerptFor(section, question) {
    const needles = keywords(question, 10);
    const sentences = String(section.text || '')
      .split(/(?<=[.!?])\s+|\n+/)
      .map((sentence) => clean(sentence))
      .filter((sentence) => sentence.length > 25);
    let best = '';
    let bestScore = 0;
    sentences.forEach((sentence) => {
      const score = sectionScore({ title: '', text: sentence }, needles);
      if (score > bestScore) { best = sentence; bestScore = score; }
    });
    if (best) return best.length > 360 ? `${best.slice(0, 357)}…` : best;
    const fallback = clean(section.text);
    return fallback.length > 300 ? `${fallback.slice(0, 297)}…` : fallback;
  }

  /**
   * Questions d'un TD : lignes numérotées, « Exercice », « Question » ou
   * phrases interrogatives. Repli : les phrases les plus longues.
   */
  function splitQuestions(text) {
    const lines = String(text || '')
      .replace(/\r/g, '')
      .split(/\n+/)
      .map((line) => clean(line))
      .filter((line) => line.length >= 12);

    const marked = lines.filter((line) => (
      /^(?:exercice|question|q|ex\.?)\s*\d+/i.test(line)
      || /^\d{1,2}\s*[.)-]\s+/.test(line)
      || /\?$/.test(line)
      || /\b(?:calculer|calculez|montrer|montrez|expliquer|expliquez|determiner|déterminer|donner|donnez|justifier|justifiez|resoudre|résoudre)\b/i.test(line)
    ));

    const picked = (marked.length ? marked : lines.slice(0, 10))
      .map((line) => line.replace(/^(?:exercice|question|q|ex\.?)\s*\d+\s*[:.)-]?\s*/i, '')
        .replace(/^\d{1,2}\s*[.)-]\s+/, '')
        .trim())
      .filter((line) => line.length >= 12);

    const unique = [];
    picked.forEach((line) => {
      if (!unique.some((item) => normalize(item) === normalize(line))) unique.push(line);
    });
    return unique.slice(0, 14);
  }

  function courseSections(courses) {
    return (courses || []).flatMap((record) => (record.sections || []).map((section) => ({
      record,
      section,
    })));
  }

  /**
   * Construit une correction locale : chaque question du TD est reliée à la
   * partie du cours qui en parle le plus, avec un extrait et une source.
   */
  function buildCorrection(tdText, courses) {
    const questions = splitQuestions(tdText);
    const entries = courseSections(courses);
    const items = [];

    const locate = (query) => {
      const needles = keywords(query, 14);
      let best = null;
      let bestScore = 0;
      entries.forEach((entry) => {
        const score = sectionScore(entry.section, needles);
        if (score > bestScore) { best = entry; bestScore = score; }
      });
      return { entry: best, score: bestScore };
    };

    questions.forEach((question, index) => {
      const { entry, score } = locate(question);
      if (!entry) return;
      const excerpt = excerptFor(entry.section, question);
      const guidance = score > 0
        ? `D’après « ${entry.record.name} », la réponse s’appuie sur ${excerpt}`
        : `Aucun passage ne correspond exactement à cette question. La partie la plus proche de « ${entry.record.name} » est : ${excerpt}`;
      items.push({
        id: `corr-${index + 1}`,
        question,
        guidance,
        confidence: score === 0 ? 35 : Math.min(96, 52 + score * 7),
        source: {
          pdfId: entry.record.id,
          pdfName: entry.record.name,
          sectionId: entry.section.id,
          sectionTitle: entry.section.title,
          page: entry.section.page,
        },
      });
    });

    if (!items.length) {
      entries.slice(0, 5).forEach((entry, index) => {
        items.push({
          id: `corr-${index + 1}`,
          question: `Point clé ${index + 1} : ${entry.section.title}`,
          guidance: excerptFor(entry.section, entry.section.title),
          confidence: 60,
          source: {
            pdfId: entry.record.id,
            pdfName: entry.record.name,
            sectionId: entry.section.id,
            sectionTitle: entry.section.title,
            page: entry.section.page,
          },
        });
      });
    }

    return items;
  }

  window.BQ_STUDY = {
    buildSections,
    bestSection,
    sectionForText,
    buildCorrection,
    splitQuestions,
    keywords,
  };
})();
