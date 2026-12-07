/*
  ByteQuest — indexation locale des PDF de cours.
  Aucune dépendance : le texte est extrait avec l'API native
  DecompressionStream, puis transformé en notions, flashcards et questions.
  Exposé via window.BQ_INDEXER.
*/
window.BQ_INDEXER = (function () {
  'use strict';

  const SUBJECTS = [
    'Informatique',
    'Mathématiques',
    'Physique',
    'Chimie',
    'SVT',
    'Histoire',
    'Droit',
    'Économie & Gestion',
    'Philosophie',
    'Langues & littérature',
    'Général',
  ];

  const KEYWORDS = {
    'Informatique': ['algorithme', 'algorithmique', 'programme', 'programmation', 'javascript', 'python', 'html', 'css', 'binaire', 'octet', 'ordinateur', 'logiciel', 'reseaux', 'reseau', 'base de donnees', 'sql', 'compilation', 'variable', 'boucle', 'serveur', 'cybersecurite', 'developpement', 'systeme d exploitation', 'intelligence artificielle', 'securite', 'pare feu', 'chiffrement', 'protocole', 'authentification', 'mot de passe', 'vpn', 'antivirus', 'piratage', 'donnees personnelles', 'tls', 'http'],
    'Mathématiques': ['theoreme', 'equation', 'fonction', 'derivee', 'integrale', 'vecteur', 'probabilite', 'geometrie', 'matrice', 'triangle', 'hypotenuse', 'pourcentage', 'fraction', 'polynome', 'suite', 'logarithme', 'statistique'],
    'Physique': ['force', 'vitesse', 'acceleration', 'energie', 'puissance', 'tension', 'courant', 'resistance', 'masse', 'atome', 'mouvement', 'gravite', 'ohm', 'frequence', 'onde', 'lumiere', 'electricite'],
    'Chimie': ['molecule', 'atome', 'ion', 'reaction', 'acide', 'base', 'solution', 'concentration', 'mole', 'oxydation', 'liaison', 'chimie', 'ph'],
    'SVT': ['cellule', 'adn', 'gene', 'organisme', 'ecosysteme', 'biologie', 'photosynthese', 'respiration', 'nerveux', 'hormone', 'sang', 'immunite', 'reproduction'],
    'Histoire': ['histoire', 'siecle', 'guerre', 'revolution', 'empire', 'roi', 'traite', 'colonisation', 'independance', 'civilisation', 'dynastie', 'annee'],
    'Droit': ['droit', 'juridique', 'article', 'loi', 'contrat', 'tribunal', 'constitution', 'code civil', 'obligation', 'responsabilite', 'jurisprudence', 'penal', 'commercial'],
    'Économie & Gestion': ['entreprise', 'marche', 'cout', 'chiffre d affaires', 'gestion', 'economie', 'comptabilite', 'budget', 'investissement', 'marge', 'tva', 'banque', 'finance', 'marketing'],
    'Philosophie': ['philosophie', 'penseur', 'concept', 'morale', 'liberte', 'conscience', 'verite', 'raison', 'kant', 'platon', 'descartes', 'ethique', 'metaphysique'],
    'Langues & littérature': ['grammaire', 'conjugaison', 'vocabulaire', 'litterature', 'auteur', 'roman', 'poesie', 'theatre', 'texte', 'langue', 'analyse litteraire', 'figure de style'],
    'Général': [],
  };

  const FILIERE_TO_SUBJECT = [
    [/informatique|developpement|web|reseau|numerique|programmation|data|cyber/i, 'Informatique'],
    [/droit|juridique/i, 'Droit'],
    [/medecine|sante|svt|biologie/i, 'SVT'],
    [/gestion|compta|economie|marketing|finance/i, 'Économie & Gestion'],
    [/math/i, 'Mathématiques'],
    [/physique|chimie|science/i, 'Physique'],
    [/histoire|geo/i, 'Histoire'],
    [/philo/i, 'Philosophie'],
    [/lettre|langue|litterature/i, 'Langues & littérature'],
  ];

  const STOPWORDS = new Set((
    'alors ainsi apres aussi autre autres avant avec avoir bien car ce cette ces chaque comme comment ' +
    'dans de des du elle elles en encore est et etre eux fait faire fois font grand il ils je la le les ' +
    'leur leurs lui mais meme mes moins mon ne nos notre nous on ont ou où par parce pas peu plus pour ' +
    'pouvoir pourquoi quand que quel quelle qui quoi sans se ses si son sont sous sur ta te tes toi ton ' +
    'tous tout toute toutes tres tu un une vos votre vous y a au aux cet cette ceci cela celui dont donc ' +
    'entre depuis pendant apres avant ensuite enfin aussi toujours jamais souvent parfois ici la-bas ' +
    'page pages cours chapitre partie parties exemple exemples exercice exercices professeur universite ' +
    'semestre module objet objectif introduction conclusion resume figure tableau source selon note notes ' +
    'etudiant etudiants eleve eleves travail travaux seance seances document documents pdf fichier ' +
    'premier premiere deuxieme troisieme nombre nombres cas type types forme formes niveau niveaux ' +
    'peut peuvent doit doivent permet permettent correspond represente designe signifie defini definition ' +
    'plusieurs utilise utilisent regroupe regroupent suite finie petit petite grand grande deux trois quatre ' +
    'cinq six sept huit neuf dix zero premier premiere dernier derniere fois partie ensemble'
  ).split(/\s+/).filter(Boolean));

  const DEF_RE = /( est | sont | désigne | designe | signifie | correspond | représente | represente | se définit | se definit | consiste | sert à | sert a | permet )/i;

  const SUBJECT_TERMS = {
    'Informatique': ['algorithme', 'variable', 'boucle', 'fonction', 'binaire', 'réseau', 'programme', 'donnée'],
    'Mathématiques': ['théorème', 'équation', 'fonction', 'vecteur', 'probabilité', 'triangle', 'calcul', 'nombre'],
    'Physique': ['force', 'vitesse', 'énergie', 'masse', 'tension', 'courant', 'mouvement', 'puissance'],
    'Chimie': ['atome', 'molécule', 'réaction', 'solution', 'acide', 'concentration', 'ion', 'liaison'],
    'SVT': ['cellule', 'ADN', 'organisme', 'gène', 'écosystème', 'respiration', 'hormone', 'immunité'],
    'Histoire': ['siècle', 'guerre', 'révolution', 'empire', 'traité', 'civilisation', 'indépendance', 'dynastie'],
    'Droit': ['loi', 'contrat', 'article', 'tribunal', 'obligation', 'responsabilité', 'juridiction', 'constitution'],
    'Économie & Gestion': ['entreprise', 'marché', 'coût', 'budget', 'marge', 'investissement', 'comptabilité', 'finance'],
    'Philosophie': ['liberté', 'conscience', 'vérité', 'raison', 'morale', 'éthique', 'concept', 'pensée'],
    'Langues & littérature': ['grammaire', 'conjugaison', 'vocabulaire', 'roman', 'poésie', 'théâtre', 'auteur', 'figure'],
    'Général': ['notion', 'définition', 'concept', 'exemple', 'principe', 'règle', 'méthode', 'analyse'],
  };

  const normalize = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const truncate = (value, max) => {
    const clean = String(value || '').replace(/\s+/g, ' ').trim();
    return clean.length > max ? `${clean.slice(0, max - 1).trim()}…` : clean;
  };

  function subjectFromFiliere(filiere) {
    const clean = normalize(filiere);
    if (!clean) return '';
    const match = FILIERE_TO_SUBJECT.find(([pattern]) => pattern.test(clean));
    return match ? match[1] : '';
  }

  /** Classe un document à partir de son nom et de son texte (mots-clés pondérés). */
  function detectSubject(text, filename, filiere) {
    const name = normalize(filename);
    /* Un texte illisible classerait le cours au hasard (« Chimie » pour un
       cours de réseaux) : seule la partie lisible est analysée. */
    const readable = String(text || '');
    const body = looksLikeProse(readable) ? normalize(readable).slice(0, 30000) : '';
    let best = '';
    let bestScore = 0;

    Object.entries(KEYWORDS).forEach(([subject, words]) => {
      if (!words.length) return;
      let score = 0;
      words.forEach((word) => {
        const needle = normalize(word);
        if (!needle) return;
        const inName = name.includes(needle);
        let hits = 0;
        let index = body.indexOf(needle);
        while (index !== -1 && hits < 12) {
          hits += 1;
          index = body.indexOf(needle, index + needle.length);
        }
        /* Le nom du fichier est choisi par l'étudiant : il pèse plus lourd
           que la répétition d'un mot dans un texte bruité. */
        score += Math.min(hits, 12) + (inName ? 10 : 0);
      });
      if (score > bestScore) {
        bestScore = score;
        best = subject;
      }
    });

    /* Un cours qui parle explicitement de SQL ou de bases de données
       reste informatique, même si le mot « base » évoque la chimie. */
    if (/base de donnees|base de donn|sql|requete|algorithme|programmation|informatique|cle primaire/.test(name + ' ' + body)) {
      return 'Informatique';
    }

    if (best && bestScore >= 3) return best;
    const fromFiliere = subjectFromFiliere(filiere);
    if (fromFiliere) return fromFiliere;
    return filename ? 'Général' : '';
  }

  /* -----------------------------------------------------------------
     Extraction du texte des PDF (FlateDecode + opérateurs de texte)
     ----------------------------------------------------------------- */
  const latin1 = (bytes) => {
    let out = '';
    const chunk = 0x8000;
    for (let index = 0; index < bytes.length; index += chunk) {
      out += String.fromCharCode.apply(null, bytes.subarray(index, index + chunk));
    }
    return out;
  };

  async function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') return null;
    for (const format of ['deflate', 'deflate-raw']) {
      try {
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
        const buffer = await new Response(stream).arrayBuffer();
        const result = new Uint8Array(buffer);
        if (result.length) return result;
      } catch (error) { /* format suivant */ }
    }
    return null;
  }

  function parseCMap(texts) {
    const single = new Map();
    const double = new Map();
    const decodeHex = (hex) => {
      const clean = String(hex || '').replace(/[^0-9a-f]/gi, '');
      let out = '';
      for (let index = 0; index < clean.length; index += 4) {
        const code = parseInt(clean.slice(index, index + 4), 16);
        if (Number.isFinite(code)) out += String.fromCharCode(code);
      }
      return out;
    };

    texts.forEach((text) => {
      let block;
      const charRe = /beginbfchar([\s\S]*?)endbfchar/g;
      while ((block = charRe.exec(text))) {
        const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
        let pair;
        while ((pair = pairRe.exec(block[1]))) {
          const code = parseInt(pair[1], 16);
          if (!Number.isFinite(code)) continue;
          const target = pair[1].length <= 2 ? single : double;
          target.set(code, decodeHex(pair[2]));
        }
      }

      const rangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
      while ((block = rangeRe.exec(text))) {
        const body = block[1];
        const ruleRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([\s\S]*?)\])/g;
        let rule;
        while ((rule = ruleRe.exec(body))) {
          const low = parseInt(rule[1], 16);
          const high = parseInt(rule[2], 16);
          if (!Number.isFinite(low) || !Number.isFinite(high) || high < low || high - low > 1024) continue;
          const target = rule[1].length <= 2 ? single : double;
          if (rule[3]) {
            const base = decodeHex(rule[3]);
            const prefix = base.slice(0, -1);
            const start = base ? base.charCodeAt(base.length - 1) : 0;
            for (let code = low; code <= high; code += 1) {
              target.set(code, prefix + String.fromCharCode(start + (code - low)));
            }
          } else if (rule[4]) {
            const items = rule[4].match(/<[0-9a-fA-F]+>/g) || [];
            items.forEach((item, index) => {
              if (low + index <= high) target.set(low + index, decodeHex(item.slice(1, -1)));
            });
          }
        }
      }
    });

    return { single, double };
  }

  function latinChar(byte) {
    if (byte === 9 || byte === 10 || byte === 13) return ' ';
    if (byte < 32) return ' ';
    if (byte === 0x91) return '’';
    if (byte === 0x92) return '’';
    if (byte === 0x93 || byte === 0x94) return '”';
    if (byte === 0x96 || byte === 0x97) return '–';
    if (byte === 0x85) return '…';
    if (byte >= 0x80 && byte <= 0x9f) return ' ';
    return String.fromCharCode(byte);
  }

  function decodeTextString(raw, cmap) {
    const bytes = [];
    for (let index = 0; index < raw.length; index += 1) bytes.push(raw.charCodeAt(index) & 0xff);

    /* Codes sur deux octets (Identity-H). Une police reconstruite depuis le
       programme TrueType doit être reconnue à presque 100 % : un code absent
       y resterait un faux caractère, on ne devine donc rien. */
    if (cmap.double.size && bytes.length >= 2) {
      let mapped = 0;
      let total = 0;
      let out = '';
      for (let index = 0; index + 1 < bytes.length; index += 2) {
        total += 1;
        const code = (bytes[index] << 8) | bytes[index + 1];
        if (cmap.double.has(code)) {
          out += cmap.double.get(code);
          mapped += 1;
        } else if (!cmap.exact) {
          out += latinChar(bytes[index]) + latinChar(bytes[index + 1]);
        }
      }
      if (total && mapped / total > (cmap.exact ? 0.9 : 0.4)) return out;
    }

    let out = '';
    for (const byte of bytes) out += cmap.single.get(byte) || latinChar(byte);
    return out;
  }

  function textFromContent(content, cmap, fontCmaps) {
    let out = '';
    let index = 0;
    let firstMove = true;
    let lastMoveY = null;
    /* Police active : /F1 11 Tf. Chaque police a son propre décodage. */
    let active = cmap;

    const pushBreak = () => {
      if (out && !out.endsWith('\n')) out += '\n';
    };
    const pushSpace = () => {
      if (out && !/[\s]$/.test(out)) out += ' ';
    };
    const numbersBefore = (position, count) => {
      const window = content.slice(Math.max(0, position - 60), position);
      const found = window.match(/-?\d+(?:\.\d+)?/g);
      return found && found.length >= count ? found.slice(-count).map(Number) : null;
    };
    /* Dans un tableau TJ, un nombre négatif marque l'espace entre deux mots.
       Sans cette règle, « La sécurité des réseaux » sort collé. */
    const skipKerning = (position) => {
      const gap = /^[ \t\r\n]*(-?\d+(?:\.\d+)?)/.exec(content.slice(position, position + 40));
      if (!gap) return position;
      if (Number(gap[1]) <= -120) pushSpace();
      return position + gap[0].length;
    };

    while (index < content.length) {
      const character = content[index];

      if (character === '/' && fontCmaps && fontCmaps.size) {
        const switchFont = /^\/([^\s/<>\[\]()]+)\s+[\d.-]+\s+Tf/.exec(content.slice(index, index + 48));
        if (switchFont) {
          if (fontCmaps.has(switchFont[1])) active = fontCmaps.get(switchFont[1]);
          index += switchFont[0].length;
          continue;
        }
      }

      if (character === '(') {
        let depth = 1;
        let cursor = index + 1;
        let raw = '';
        while (cursor < content.length && depth > 0) {
          const current = content[cursor];
          if (current === '\\') {
            const next = content[cursor + 1];
            if (next === 'n') { raw += '\n'; cursor += 2; continue; }
            if (next === 'r') { raw += '\n'; cursor += 2; continue; }
            if (next === 't') { raw += '\t'; cursor += 2; continue; }
            if (next === '(' || next === ')' || next === '\\') { raw += next; cursor += 2; continue; }
            if (next >= '0' && next <= '7') {
              let octal = '';
              let scan = cursor + 1;
              while (scan < content.length && octal.length < 3 && content[scan] >= '0' && content[scan] <= '7') {
                octal += content[scan];
                scan += 1;
              }
              raw += String.fromCharCode(parseInt(octal, 8));
              cursor = scan;
              continue;
            }
            cursor += 1;
            continue;
          }
          if (current === '(') { depth += 1; raw += current; cursor += 1; continue; }
          if (current === ')') {
            depth -= 1;
            if (depth === 0) break;
            raw += current;
            cursor += 1;
            continue;
          }
          raw += current;
          cursor += 1;
        }
        out += decodeTextString(raw, active);
        index = skipKerning(cursor + 1);
        continue;
      }

      if (character === '<' && content[index + 1] !== '<') {
        const end = content.indexOf('>', index + 1);
        if (end > index) {
          const hex = content.slice(index + 1, end).replace(/[^0-9a-fA-F]/g, '');
          let raw = '';
          for (let cursor = 0; cursor < hex.length; cursor += 2) {
            raw += String.fromCharCode(parseInt(hex.slice(cursor, cursor + 2), 16));
          }
          out += decodeTextString(raw, active);
          index = skipKerning(end + 1);
          continue;
        }
      }

      if (content.startsWith('BT', index)) {
        pushBreak();
        firstMove = true;
        lastMoveY = null;
        index += 2;
        continue;
      }

      if (content.startsWith('Td', index) || content.startsWith('TD', index)) {
        const numbers = numbersBefore(index, 2);
        /* Le premier déplacement d'un bloc BT place la ligne ; ensuite un
           déplacement sur la même ligne sépare seulement deux mots. */
        if (firstMove || !numbers || (lastMoveY !== null && numbers[1] !== lastMoveY)) pushBreak();
        else pushSpace();
        if (numbers) lastMoveY = numbers[1];
        firstMove = false;
        index += 2;
        continue;
      }

      if (content.startsWith('Tm', index)) {
        const numbers = numbersBefore(index, 6);
        if (numbers) lastMoveY = numbers[5];
        pushBreak();
        firstMove = false;
        index += 2;
        continue;
      }

      if (content.startsWith('T*', index) || content.startsWith('ET', index)) {
        pushBreak();
        index += 2;
        continue;
      }

      index += 1;
    }

    return out;
  }

  /* ---------------------------------------------------------------
     Relecture des polices : un PDF sans CMap ToUnicode n'expose que des
     numéros de glyphes. On les retraduit avec la table cmap du programme
     TrueType embarqué, sinon le texte sort en « QE », « ¥Å »…
     --------------------------------------------------------------- */
  function trueTypeGlyphs(bytes) {
    if (!bytes || bytes.length < 12) return null;
    const u16 = (position) => (bytes[position] << 8) | bytes[position + 1];
    const u32 = (position) => ((bytes[position] << 24) | (bytes[position + 1] << 16) | (bytes[position + 2] << 8) | bytes[position + 3]) >>> 0;
    const tagAt = (position) => String.fromCharCode(bytes[position], bytes[position + 1], bytes[position + 2], bytes[position + 3]);
    if (tagAt(0) === 'ttcf') return null;

    const tableCount = u16(4);
    let cmapOffset = -1;
    for (let index = 0; index < tableCount; index += 1) {
      const position = 12 + index * 16;
      if (position + 16 > bytes.length) break;
      if (tagAt(position) === 'cmap') { cmapOffset = u32(position + 8); break; }
    }
    if (cmapOffset < 0 || cmapOffset + 4 > bytes.length) return null;

    const glyphs = new Map();
    const score = (char) => (/[A-Za-z0-9]/.test(char) ? 2 : char === ' ' ? 3 : 1);
    const remember = (glyph, code) => {
      if (!glyph || glyph > 65534 || code > 0xfffd) return;
      const char = String.fromCharCode(code);
      const current = glyphs.get(glyph);
      if (current === undefined || score(char) > score(current)) glyphs.set(glyph, char);
    };

    const subtables = u16(cmapOffset + 2);
    for (let index = 0; index < subtables && glyphs.size < 6000; index += 1) {
      const record = cmapOffset + 4 + index * 8;
      if (record + 8 > bytes.length) break;
      const platform = u16(record);
      const encoding = u16(record + 2);
      const sub = cmapOffset + u32(record + 4);
      if (sub + 4 > bytes.length) continue;
      /* (0,*) et (3,1)/(3,10) portent de l'Unicode ; (3,0) du symbole. */
      if (!(platform === 0 || (platform === 3 && [0, 1, 10].includes(encoding)))) continue;
      const format = u16(sub);

      if (format === 4) {
        const segX2 = u16(sub + 6);
        const ends = sub + 14;
        const starts = ends + segX2 + 2;
        const deltas = starts + segX2;
        const ranges = deltas + segX2;
        for (let segment = 0; segment < segX2 / 2; segment += 1) {
          const end = u16(ends + segment * 2);
          const start = u16(starts + segment * 2);
          const delta = u16(deltas + segment * 2);
          const rangeOffset = u16(ranges + segment * 2);
          if (start > end || start === 0xffff || glyphs.size >= 6000) continue;
          for (let code = start; code <= end && code <= 0xfffd && glyphs.size < 6000; code += 1) {
            let glyph;
            if (!rangeOffset) {
              glyph = (code + delta) & 0xffff;
            } else {
              const position = ranges + segment * 2 + rangeOffset + (code - start) * 2;
              if (position + 1 >= bytes.length) continue;
              glyph = u16(position);
              if (glyph) glyph = (glyph + delta) & 0xffff;
            }
            remember(glyph, code);
          }
        }
      } else if (format === 12) {
        const groups = u32(sub + 12);
        for (let group = 0; group < groups && group < 4000 && glyphs.size < 6000; group += 1) {
          const position = sub + 16 + group * 12;
          if (position + 12 > bytes.length) break;
          const start = u32(position);
          const end = Math.min(u32(position + 4), 0xfffd);
          const firstGlyph = u32(position + 8);
          for (let code = start; code <= end && glyphs.size < 6000; code += 1) {
            remember(firstGlyph + (code - start), code);
          }
        }
      }
    }

    return glyphs.size ? glyphs : null;
  }

  /** Tous les objets « N 0 obj … endobj » et tous les flux, avec leur numéro. */
  function collectObjects(binary) {
    const objects = new Map();
    const pattern = /(\d+)\s+\d+\s+obj\b/g;
    let match;
    while ((match = pattern.exec(binary))) {
      const start = match.index + match[0].length;
      const end = binary.indexOf('endobj', start);
      objects.set(Number(match[1]), binary.slice(start, end === -1 ? Math.min(binary.length, start + 4000) : end));
    }
    return objects;
  }

  function objectNumberBefore(binary, position) {
    const window = binary.slice(Math.max(0, position - 600), position);
    const pattern = /(\d+)\s+\d+\s+obj\b/g;
    let found;
    let match;
    while ((match = pattern.exec(window))) found = Number(match[1]);
    return found === undefined ? null : found;
  }

  async function readStreams(bytes, binary) {
    const streams = [];
    let index = 0;
    let guard = 0;

    while (index < binary.length && guard < 5000) {
      guard += 1;
      const marker = binary.indexOf('stream', index);
      if (marker === -1) break;
      if (marker >= 3 && binary.slice(marker - 3, marker) === 'end') {
        index = marker + 8;
        continue;
      }

      let start = marker + 6;
      if (binary[start] === '\r') start += 1;
      if (binary[start] === '\n') start += 1;
      const end = binary.indexOf('endstream', start);
      if (end === -1) break;

      const dictionaryStart = binary.lastIndexOf('<<', marker);
      const dictionary = binary.slice(Math.max(0, dictionaryStart), marker);
      let dataEnd = end;
      let exactLength = false;
      const declared = dictionary.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      if (declared) {
        const length = Number(declared[1]);
        if (Number.isFinite(length) && length > 0 && start + length <= end) {
          dataEnd = start + length;
          exactLength = true;
        }
      }
      if (!exactLength) {
        while (dataEnd > start && (bytes[dataEnd - 1] === 10 || bytes[dataEnd - 1] === 13 || bytes[dataEnd - 1] === 32)) {
          dataEnd -= 1;
        }
      }
      let raw = bytes.subarray(start, dataEnd);
      if (/FlateDecode/.test(dictionary)) {
        const inflated = await inflate(raw);
        if (inflated) raw = inflated;
      }
      streams.push({
        num: objectNumberBefore(binary, marker),
        dict: dictionary,
        bytes: raw,
        text: latin1(raw),
      });
      index = end + 9;
    }

    return streams;
  }

  /** CMap reconstruit à partir de la table cmap du programme TrueType embarqué. */
  function cmapFromFontProgram(fontBody, objects, streams) {
    const descendant = /\/DescendantFonts\s*\[\s*(\d+)\s+\d+\s+R/.exec(fontBody);
    const cidFont = (descendant && objects.get(Number(descendant[1]))) || fontBody;
    const descriptor = /\/FontDescriptor\s+(\d+)\s+\d+\s+R/.exec(cidFont);
    const descriptorBody = (descriptor && objects.get(Number(descriptor[1]))) || cidFont;
    const program = /\/FontFile2\s+(\d+)\s+\d+\s+R/.exec(descriptorBody);
    const stream = program && streams.get(Number(program[1]));
    if (!stream) return null;
    const glyphs = trueTypeGlyphs(stream.bytes);
    if (!glyphs) return null;
    return { single: new Map(), double: glyphs, exact: true };
  }

  /** Numéro d'objet de police -> CMap utilisable (ToUnicode, sinon TrueType). */
  function buildFontCmaps(objects, streams) {
    const fonts = new Map();
    objects.forEach((body, num) => {
      if (!/\/Type\s*\/Font\b/.test(body)) return;
      const toUnicode = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(body);
      let cmap = null;
      if (toUnicode && streams.has(Number(toUnicode[1]))) {
        const parsed = parseCMap([streams.get(Number(toUnicode[1])).text]);
        if (parsed.double.size || parsed.single.size) cmap = parsed;
      }
      fonts.set(num, cmap || cmapFromFontProgram(body, objects, streams));
    });
    return fonts;
  }

  /** Pages : flux de contenu et /F1 -> CMap réellement utilisée par la page. */
  function readPages(objects, fontCmaps) {
    const pages = [];
    objects.forEach((body) => {
      if (!/\/Type\s*\/Page[^s]/.test(body)) return;
      const contents = [];
      const array = /\/Contents\s*\[([^\]]*)\]/.exec(body);
      if (array) {
        (array[1].match(/(\d+)\s+\d+\s+R/g) || []).forEach((ref) => contents.push(Number(ref.split(/\s+/)[0])));
      } else {
        const single = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(body);
        if (single) contents.push(Number(single[1]));
      }
      if (!contents.length) return;

      const resourcesRef = /\/Resources\s+(\d+)\s+\d+\s+R/.exec(body);
      const resources = (resourcesRef && objects.get(Number(resourcesRef[1]))) || body;
      const fonts = new Map();
      const fontDict = /\/Font\s*<<([\s\S]*?)>>/.exec(resources);
      if (fontDict) {
        const pattern = /\/([A-Za-z0-9#+._-]+)\s+(\d+)\s+\d+\s+R/g;
        let match;
        while ((match = pattern.exec(fontDict[1]))) {
          const cmap = fontCmaps.get(Number(match[2]));
          if (cmap) fonts.set(match[1], cmap);
        }
      }
      pages.push({ contents, fonts });
    });
    return pages;
  }

  /* ---------------------------------------------------------------
     Le texte doit rester lisible : on rejette le bruit binaire.
     --------------------------------------------------------------- */
  const COMMON_WORDS = new Set((
    'le la les de des du un une et est en que qui pour dans sur par avec au aux ce cette ces ' +
    'son sa ses il elle on nous vous ils sont plus pas ne se si comme tout tous toute etre ' +
    'avoir fait faire mais ou donc car leur leurs votre meme aussi entre selon lors sans sous ' +
    'the of and to in is are for with this that from not you was were be by as at or it its'
  ).split(/\s+/).filter(Boolean));

  const ODD_CHARS = /[^\p{L}0-9 .,;:!?'’"«»()\-–—…%°/+=*&€$#@\t\n]/gu;
  const oddRatio = (value) => {
    const text = String(value || '');
    if (!text.length) return 0;
    return (text.match(ODD_CHARS) || []).length / text.length;
  };
  const commonWords = (value) => {
    const words = String(value || '').toLowerCase().split(/[^\p{L}']+/u).filter(Boolean);
    let hits = 0;
    words.forEach((word) => {
      if (COMMON_WORDS.has(normalize(word))) hits += 1;
    });
    return { hits, total: words.length };
  };

  /** Vrai si le texte ressemble à de la prose et non à des codes de glyphes. */
  function looksLikeProse(value) {
    const text = String(value || '');
    const letters = (text.match(/\p{L}/gu) || []).length;
    if (letters < 40) return false;
    const visible = text.replace(/\s+/g, ' ').trim();
    if (oddRatio(visible) > 0.03) return false;
    const { hits, total } = commonWords(visible);
    return total >= 20 && hits / total >= 0.03;
  }

  /** Nettoie le texte extrait et écarte les lignes illisibles. */
  function sanitizeText(value) {
    const raw = String(value || '')
      .replace(/\uFFFD/g, ' ')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();
    if (!raw) return '';
    if (!looksLikeProse(raw)) return '';
    const lines = raw.split('\n')
      .map((line) => line.trim())
      .filter((line) => (line.match(/\p{L}/gu) || []).length >= 3)
      .filter((line) => oddRatio(line) <= 0.06);
    return lines.join('\n').trim();
  }

  /* Motif d'échec lisible par l'appelant : '' | 'empty' | 'encoded'. */
  let lastTextIssue = '';

  async function extractText(arrayBuffer) {
    lastTextIssue = '';
    try {
      const bytes = new Uint8Array(arrayBuffer);
      const binary = latin1(bytes);
      const objects = collectObjects(binary);
      const streams = await readStreams(bytes, binary);
      const byNumber = new Map();
      streams.forEach((stream) => {
        if (stream.num !== null && !byNumber.has(stream.num)) byNumber.set(stream.num, stream);
      });

      const fallback = parseCMap(streams.map((stream) => stream.text)
        .filter((text) => /beginbfchar|beginbfrange/.test(text)));
      const fontCmaps = buildFontCmaps(objects, byNumber);
      const pages = readPages(objects, fontCmaps);
      const pieces = [];

      pages.forEach((page) => {
        page.contents.forEach((num) => {
          const stream = byNumber.get(num);
          if (stream) pieces.push(textFromContent(stream.text, fallback, page.fonts));
        });
      });

      /* Structure de pages inhabituelle : on décode tous les flux de texte. */
      if (!pieces.join('').trim()) {
        streams.forEach((stream) => {
          if (/\bBT\b/.test(stream.text) && /\bTJ\b|\bTj\b/.test(stream.text)
            && !/beginbfchar|beginbfrange/.test(stream.text)) {
            pieces.push(textFromContent(stream.text, fallback, null));
          }
        });
      }

      const raw = pieces.join('\n');
      const text = sanitizeText(raw);
      if (!text) {
        lastTextIssue = /\p{L}{3}/u.test(raw) ? 'encoded' : 'empty';
        return '';
      }
      return text.slice(0, 120000);
    } catch (error) {
      lastTextIssue = 'empty';
      return '';
    }
  }

  /* -----------------------------------------------------------------
     Notions, flashcards et questions
     ----------------------------------------------------------------- */
  function extractKeywords(text, limit = 24) {
    const counts = new Map();
    const words = String(text || '').match(/[\p{L}][\p{L}'’-]{3,}/gu) || [];
    words.forEach((rawWord) => {
      const word = rawWord.replace(/^(?:[dlmntsjc]|qu)['’]/i, '');
      const key = normalize(word);
      if (key.length < 4 || STOPWORDS.has(key)) return;
      if (!counts.has(key)) counts.set(key, { norm: key, word: word.toLowerCase(), count: 0 });
      counts.get(key).count += 1;
    });

    return Array.from(counts.values())
      .sort((first, second) => second.count - first.count || second.norm.length - first.norm.length)
      .slice(0, limit);
  }

  const SENTENCE_MAX = 240;

  /** Coupe un bloc trop long en phrases lisibles, sans perdre son contenu. */
  function chunkSentence(value) {
    const clean = String(value || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= SENTENCE_MAX) return clean ? [clean] : [];
    const chunks = [];
    let rest = clean;
    while (rest.length > SENTENCE_MAX) {
      let cut = rest.lastIndexOf(' ', SENTENCE_MAX - 20);
      if (cut < 100) cut = SENTENCE_MAX - 20;
      const head = rest.slice(0, cut).trim();
      if (head) chunks.push(head);
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  function splitSentences(text) {
    let normalized = String(text || '').replace(/\s*\n\s*/g, '\n');
    /* Un saut de ligne suivi d'une majuscule sépare deux phrases même
       lorsque le PDF a omis le point final. */
    normalized = normalized.replace(/([\p{Ll}0-9,;])\n(?=[A-ZÀ-Ý«"(])/gu, '$1. ');
    normalized = normalized.replace(/\n+/g, ' ');

    const pieces = normalized.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9«"(])/u);
    const sentences = [];

    pieces.forEach((piece) => {
      const clean = piece.replace(/^[\s•\-–—0-9.)]+/, '').replace(/\s+/g, ' ').trim();
      if (!clean) return;
      /* Un titre « Notion : … » garde sa partie explicative. */
      const heading = clean.match(/^(.{0,90}?):\s+(.+)$/);
      const body = heading && heading[2].length >= 45 ? heading[2].trim() : clean;
      chunkSentence(body).forEach((sentence) => sentences.push(sentence));
    });

    return sentences
      .filter((sentence) => sentence.length >= 40 && sentence.length <= 260)
      .filter((sentence) => !/\uFFFD/.test(sentence))
      .filter((sentence) => (sentence.match(/\p{L}/gu) || []).length >= 8)
      .filter((sentence) => /[\p{L}]{3,}/u.test(sentence))
      /* Une phrase de cours contient des mots-outils ; du bruit binaire non. */
      .filter((sentence) => commonWords(sentence).hits >= 2
        || ((sentence.match(/\p{L}/gu) || []).length / sentence.length >= 0.75 && oddRatio(sentence) <= 0.02));
  }

  function buildStudySet(text, meta = {}) {
    const subject = meta.subject || 'Général';
    const keywords = extractKeywords(text, 28);
    const notions = keywords.slice(0, 14).map((item) => item.word);
    const sentences = splitSentences(text);
    const cards = [];
    const questions = [];
    const fallbackTerms = SUBJECT_TERMS[subject] || SUBJECT_TERMS['Général'];

    if (!sentences.length) {
      return { notions, cards, questions };
    }

    const ranked = sentences.map((sentence) => {
      const norm = normalize(sentence);
      let score = DEF_RE.test(sentence) ? 3 : 0;
      keywords.slice(0, 20).forEach((keyword, index) => {
        if (norm.includes(keyword.norm)) score += (20 - index) / 10;
      });
      if (sentence.length >= 70 && sentence.length <= 220) score += 1;
      return { sentence, score };
    }).sort((first, second) => second.score - first.score);

    const picked = [];
    const seen = new Set();
    ranked.forEach((item) => {
      const fingerprint = normalize(item.sentence).slice(0, 70);
      if (seen.has(fingerprint)) return;
      seen.add(fingerprint);
      picked.push(item.sentence);
    });

    const MIN_ITEMS = 20;
    const wordCount = (value) => (String(value).match(/\p{L}+/gu) || []).length;
    /* Un titre (souvent « Thème — sous-titre ») n'est pas une phrase de cours :
       le trouer ne donne pas une question exploitable. */
    const titleLike = (value) => /[—–|]/.test(value) && wordCount(value) <= 14;
    const usable = sentences.filter((sentence) => sentence.length <= 240 && !titleLike(sentence));
    /* Deux items qui disent la même chose n'apprennent rien de plus. */
    const wordsOf = (value) => (String(value).match(/[\p{L}][\p{L}'’-]{3,}/gu) || [])
      .map(normalize).filter((word) => !STOPWORDS.has(word));
    const alike = (first, second) => {
      const left = new Set(wordsOf(first));
      const right = new Set(wordsOf(second));
      if (!left.size || !right.size) return false;
      let common = 0;
      left.forEach((word) => { if (right.has(word)) common += 1; });
      return common / Math.min(left.size, right.size) >= 0.75;
    };
    const choicesPool = [...keywords.map((item) => item.word), ...fallbackTerms]
      .filter((word, position, list) => list.indexOf(word) === position);
    const shuffleChoices = (list) => {
      for (let index = list.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [list[index], list[swap]] = [list[swap], list[index]];
      }
      return list;
    };
    /* Un distracteur ne doit pas être le singulier/pluriel de la réponse
       (« réseau » face à « réseaux ») : la question serait ambiguë. */
    const choicesFor = (word) => {
      const answer = normalize(word);
      const close = (item) => {
        const candidate = normalize(item);
        return candidate === answer || candidate.startsWith(answer) || answer.startsWith(candidate);
      };
      const wrong = shuffleChoices(choicesPool.filter((item) => !close(item))).slice(0, 3);
      while (wrong.length < 3) wrong.push(`notion ${wrong.length + 1}`);
      return shuffleChoices([word, ...wrong]);
    };
    /* Le trou porte sur le mot du cours, y compris fléchi (« réseau » → « réseaux »). */
    const clozeOf = (sentence, word) => {
      const pattern = new RegExp(`(^|[^\\p{L}])${escapeRegExp(word)}[\\p{L}]*`, 'iu');
      return pattern.test(sentence) ? sentence.replace(pattern, '$1………') : '';
    };
    const clozeSeen = [];
    const pushQuestion = (sentence, word, key) => {
      const cloze = word ? clozeOf(sentence, word) : '';
      if (!cloze || clozeSeen.some((previous) => alike(previous, cloze))) return false;
      clozeSeen.push(cloze);
      const choices = choicesFor(word);
      questions.push({
        key,
        q: `Complète cette phrase de « ${truncate(meta.name || 'ton cours', 60)} » : ${cloze}`,
        choices,
        answer: choices.indexOf(word),
        explanation: sentence,
        subject,
        source: meta.name || '',
      });
      return true;
    };
    /* Une phrase porte toujours au moins un mot exploitable, même sans mot-clé
       dominant : c'est ce qui garantit des questions sur tout cours valide. */
    const longestWord = (sentence) => (String(sentence).match(/[\p{L}][\p{L}'’-]{4,}/gu) || [])
      .map((word) => word.replace(/^(?:[dlmntsjc]|qu)['’]/i, ''))
      .filter((word) => !STOPWORDS.has(normalize(word)))
      .sort((first, second) => second.length - first.length)[0] || '';

    /* --- Flashcards : une carte par notion, réponses distinctes --- */
    const course = picked.filter((sentence) => !titleLike(sentence));
    const cardAnswers = [];
    const addCard = (question, answer, source) => {
      if (!question || !answer) return false;
      /* Une réponse courte (un terme) se compare à l'identique, une phrase par recouvrement. */
      const short = wordsOf(answer).length <= 3;
      if (cardAnswers.some((previous) => (short || wordsOf(previous).length <= 3
        ? normalize(previous) === normalize(answer)
        : alike(previous, answer)))) return false;
      cardAnswers.push(answer);
      cards.push({
        key: `pdf:${meta.pdfId || 'cours'}:${cards.length}`,
        id: `pdf-card-${meta.pdfId || 'cours'}-${cards.length}`,
        question,
        answer,
        explanation: `Notion extraite de « ${meta.name || 'ton cours'} »${subject && subject !== 'Général' ? ` (${subject})` : ''}.`,
        example: truncate(source, 190),
        takeaway: truncate(source, 150),
        category: 'pdf',
        subject,
        source: meta.name || '',
      });
      return true;
    };

    /* La bonne réponse est la phrase qui porte la notion, pas tout le paragraphe. */
    const clauseOf = (sentence, word) => {
      const norm = normalize(word);
      const part = String(sentence)
        .split(/\s*(?:;|:)\s*|\s+—\s+/)
        .find((piece) => piece.length >= 30 && normalize(piece).includes(norm));
      return truncate(part || sentence, 200);
    };
    /* « X est … » ne vaut que lorsque X est le sujet : « le journal des connexions
       permet de » ne définit pas « connexions ». */
    const definitionOf = (sentence, word) => {
      const definition = sentence.match(new RegExp(
        `^(?:un|une|le|la|les|des|ce|cette|ces|son|sa|leur|l['’])\\s*${escapeRegExp(word)}[\\p{L}]*\\s*`
        + `(?:est|sont|désigne|designe|signifie|correspond à|correspond a|représente|represente|se définit comme|se definit comme)\\s+([^.;]{12,180})`,
        'iu',
      ));
      return definition ? `${word} : ${definition[1].trim()}` : clauseOf(sentence, word);
    };
    const presentIn = (sentence) => {
      const norm = normalize(sentence);
      return keywords.filter((keyword) => norm.includes(keyword.norm));
    };
    /* Préférer les notions nominales (« un pare-feu ») aux verbes et adjectifs. */
    const nounish = (sentence, word) => new RegExp(
      `(?:^|[\\s(«"])(?:un|une|le|la|les|des|du|ce|cette|ces|son|sa|leur|l['’]|d['’])\\s+${escapeRegExp(word)}`,
      'iu',
    ).test(sentence);
    const bestFirst = (list, sentence) => list.slice().sort((first, second) =>
      Number(nounish(sentence, second.word)) - Number(nounish(sentence, first.word)));
    const usedWords = new Set();

    /* 1. Une carte par notion, dans l'ordre d'intérêt des phrases. */
    course.forEach((sentence) => {
      const term = bestFirst(presentIn(sentence), sentence).find((keyword) => !usedWords.has(keyword.norm));
      const word = term ? term.word : longestWord(sentence);
      /* Une notion déjà traitée ne revient pas avec une autre réponse. */
      if (!word || usedWords.has(normalize(word))) return;
      usedWords.add(normalize(word));
      addCard(`Que retenir de « ${word} » ?`, definitionOf(sentence, word), sentence);
    });

    /* 2. Une phrase définit souvent plusieurs notions : cartes suivantes. */
    if (cards.length < MIN_ITEMS) {
      usable.forEach((sentence) => {
        if (cards.length >= MIN_ITEMS + 4) return;
        bestFirst(presentIn(sentence), sentence).forEach((keyword) => {
          if (cards.length >= MIN_ITEMS + 4 || usedWords.has(keyword.norm)) return;
          usedWords.add(keyword.norm);
          addCard(`Que retenir de « ${keyword.word} » ?`, definitionOf(sentence, keyword.word), sentence);
        });
      });
    }

    /* 3. Complément : reconnaître la notion à partir de son explication.
          La question change, donc les cartes ne se répètent pas. */
    if (cards.length < MIN_ITEMS) {
      const askedClues = new Set();
      const answered = (word) => cardAnswers.some((previous) => normalize(previous) === normalize(word));
      usable.forEach((sentence) => {
        if (cards.length >= MIN_ITEMS + 4) return;
        const clue = clauseOf(sentence, sentence);
        const mark = normalize(clue).slice(0, 80);
        if (clue.length < 30 || askedClues.has(mark)) return;
        /* Une notion déjà répondue ailleurs ferait une carte en double. */
        const term = bestFirst(presentIn(sentence), sentence).find((keyword) => !answered(keyword.word));
        if (!term) return;
        askedClues.add(mark);
        addCard(`Quelle notion ce rappel décrit-il ?\n« ${truncate(clue, 150)} »`, term.word, sentence);
      });
    }

    /* --- Questions à trou : une par phrase, jusqu'à 24 --- */
    const usedQuestionTerms = new Set();
    usable.forEach((sentence, index) => {
      if (questions.length >= MIN_ITEMS + 4 || wordCount(sentence) < 7) return;
      const norm = normalize(sentence);
      const term = keywords.find((keyword) => norm.includes(keyword.norm) && !usedQuestionTerms.has(keyword.norm));
      const word = (term && term.word) || longestWord(sentence);
      if (!word) return;
      if (pushQuestion(sentence, word, `pdf:${meta.pdfId || 'cours'}:q${index}`)) usedQuestionTerms.add(normalize(word));
    });

    /* --- Complément : associer une proposition à la notion qu'elle définit --- */
    const definitionQuestion = (sentence, key) => {
      const others = course.filter((other) => other !== sentence).slice(0, 3);
      if (others.length < 3) return false;
      const answerText = truncate(sentence, 120);
      const choices = shuffleChoices([answerText, ...others.map((other) => truncate(other, 120))]);
      if (new Set(choices).size !== 4) return false;
      const term = keywords.find((keyword) => normalize(sentence).includes(keyword.norm));
      questions.push({
        key,
        q: `Quelle proposition correspond à « ${term ? term.word : truncate(sentence, 40)} » dans ce cours ?`,
        choices,
        answer: choices.indexOf(answerText),
        explanation: sentence,
        subject,
        source: meta.name || '',
      });
      return true;
    };

    if (questions.length < MIN_ITEMS) {
      course.forEach((sentence, index) => {
        if (questions.length >= MIN_ITEMS) return;
        definitionQuestion(sentence, `pdf:${meta.pdfId || 'cours'}:qm${index}`);
      });
    }

    return { notions, cards, questions };
  }

  /* -----------------------------------------------------------------
     Formules et calculatrice contextuelle
     ----------------------------------------------------------------- */
  const f = (id, label, expression, fields, compute, tags) => ({ id, label, expression, fields, compute, tags: tags || [] });
  const number = (id, label, unit) => ({ id, label, unit: unit || '' });

  const FORMULA_LIBRARY = {
    pythagore: f('pythagore', 'Théorème de Pythagore', 'c = √(a² + b²)', [number('a', 'Côté a', 'cm'), number('b', 'Côté b', 'cm')], (values) => {
      const value = Math.hypot(values.a, values.b);
      return {
        value,
        unit: 'cm',
        steps: [`c² = ${values.a}² + ${values.b}²`, `c = √(${values.a * values.a} + ${values.b * values.b})`, `c ≈ ${value.toFixed(2)} cm`],
        note: 'On prend la racine carrée positive : une longueur est toujours positive.',
      };
    }, ['pythagore', 'triangle', 'hypotenuse', 'geometrie']),

    pourcentage: f('pourcentage', 'Pourcentage d’un total', 'p = (part ÷ total) × 100', [number('part', 'Part'), number('total', 'Total')], (values) => {
      const value = values.total === 0 ? NaN : (values.part / values.total) * 100;
      return {
        value,
        unit: '%',
        steps: [`p = (${values.part} ÷ ${values.total}) × 100`, `p ≈ ${value.toFixed(2)} %`],
        note: 'La part représente cette proportion du total.',
      };
    }, ['pourcentage', 'proportion', 'part', 'statistique']),

    aire: f('aire', 'Aire d’un rectangle', 'A = L × l', [number('longueur', 'Longueur', 'cm'), number('largeur', 'Largeur', 'cm')], (values) => ({
      value: values.longueur * values.largeur,
      unit: 'cm²',
      steps: [`A = ${values.longueur} × ${values.largeur}`, `A = ${values.longueur * values.largeur} cm²`],
      note: 'L’aire s’exprime en unités carrées.',
    }), ['aire', 'rectangle', 'surface', 'geometrie']),

    moyenne: f('moyenne', 'Moyenne de deux notes', 'm = (n₁ + n₂) ÷ 2', [number('n1', 'Première note', '/20'), number('n2', 'Deuxième note', '/20')], (values) => ({
      value: (values.n1 + values.n2) / 2,
      unit: '/20',
      steps: [`m = (${values.n1} + ${values.n2}) ÷ 2`, `m = ${((values.n1 + values.n2) / 2).toFixed(2)} /20`],
      note: 'La moyenne se calcule en additionnant les notes puis en divisant par leur nombre.',
    }), ['moyenne', 'note', 'statistique']),

    vitesse: f('vitesse', 'Vitesse moyenne', 'v = d ÷ t', [number('distance', 'Distance', 'm'), number('temps', 'Temps', 's')], (values) => {
      const value = values.temps === 0 ? NaN : values.distance / values.temps;
      return {
        value,
        unit: 'm/s',
        steps: [`v = ${values.distance} ÷ ${values.temps}`, `v = ${value.toFixed(2)} m/s`, `soit ${(value * 3.6).toFixed(1)} km/h`],
        note: 'La vitesse moyenne ne dit rien des variations pendant le trajet.',
      };
    }, ['vitesse', 'mouvement', 'distance', 'temps']),

    poids: f('poids', 'Poids d’un corps', 'P = m × g', [number('masse', 'Masse', 'kg')], (values) => {
      const value = values.masse * 9.81;
      return {
        value,
        unit: 'N',
        steps: [`P = ${values.masse} × 9,81`, `P = ${value.toFixed(2)} N`],
        note: 'g ≈ 9,81 N/kg sur Terre : le poids change avec la gravité, pas la masse.',
      };
    }, ['poids', 'masse', 'gravite', 'force']),

    ohm: f('ohm', 'Loi d’Ohm', 'U = R × I', [number('resistance', 'Résistance', 'Ω'), number('intensite', 'Intensité', 'A')], (values) => {
      const value = values.resistance * values.intensite;
      return {
        value,
        unit: 'V',
        steps: [`U = ${values.resistance} × ${values.intensite}`, `U = ${value.toFixed(2)} V`],
        note: 'La tension augmente avec la résistance ou avec l’intensité.',
      };
    }, ['ohm', 'tension', 'courant', 'resistance', 'electricite']),

    energie: f('energie', 'Énergie consommée', 'E = P × t', [number('puissance', 'Puissance', 'W'), number('temps', 'Durée', 's')], (values) => {
      const value = values.puissance * values.temps;
      return {
        value,
        unit: 'J',
        steps: [`E = ${values.puissance} × ${values.temps}`, `E = ${value.toFixed(0)} J`, `soit ${(value / 3600000).toFixed(3)} kWh`],
        note: '1 kWh = 3 600 000 J : c’est l’unité des factures d’électricité.',
      };
    }, ['energie', 'puissance', 'electricite']),

    concentration: f('concentration', 'Concentration molaire', 'C = n ÷ V', [number('quantite', 'Quantité de matière', 'mol'), number('volume', 'Volume', 'L')], (values) => {
      const value = values.volume === 0 ? NaN : values.quantite / values.volume;
      return {
        value,
        unit: 'mol/L',
        steps: [`C = ${values.quantite} ÷ ${values.volume}`, `C = ${value.toFixed(3)} mol/L`],
        note: 'Le volume doit être exprimé en litres.',
      };
    }, ['concentration', 'mole', 'solution', 'chimie']),

    dilution: f('dilution', 'Dilution', 'C₂ = (C₁ × V₁) ÷ V₂', [number('c1', 'Concentration initiale', 'mol/L'), number('v1', 'Volume prélevé', 'mL'), number('v2', 'Volume final', 'mL')], (values) => {
      const value = values.v2 === 0 ? NaN : (values.c1 * values.v1) / values.v2;
      return {
        value,
        unit: 'mol/L',
        steps: [`C₂ = (${values.c1} × ${values.v1}) ÷ ${values.v2}`, `C₂ = ${value.toFixed(3)} mol/L`],
        note: 'La quantité de matière prélevée est conservée pendant la dilution.',
      };
    }, ['dilution', 'concentration', 'solution', 'chimie']),

    imc: f('imc', 'Indice de masse corporelle', 'IMC = masse ÷ taille²', [number('masse', 'Masse', 'kg'), number('taille', 'Taille', 'm')], (values) => {
      const value = values.taille === 0 ? NaN : values.masse / (values.taille * values.taille);
      const reading = value < 18.5 ? 'insuffisance pondérale' : value < 25 ? 'corpulence normale' : value < 30 ? 'surpoids' : 'obésité';
      return {
        value,
        unit: 'kg/m²',
        steps: [`IMC = ${values.masse} ÷ ${values.taille}²`, `IMC = ${value.toFixed(1)} kg/m²`, `Lecture : ${reading}`],
        note: 'L’IMC est un repère statistique, pas un diagnostic médical.',
      };
    }, ['imc', 'masse', 'sante', 'corps']),

    frequence: f('frequence', 'Fréquence cardiaque', 'f = battements ÷ durée', [number('battements', 'Battements'), number('duree', 'Durée', 's')], (values) => {
      const value = values.duree === 0 ? NaN : (values.battements / values.duree) * 60;
      return {
        value,
        unit: 'battements/min',
        steps: [`f = (${values.battements} ÷ ${values.duree}) × 60`, `f = ${value.toFixed(1)} battements/min`],
        note: 'On ramène la mesure à une minute pour comparer les valeurs.',
      };
    }, ['frequence', 'coeur', 'sante', 'svt']),

    duree: f('duree', 'Durée entre deux dates', 'durée = |année₂ − année₁|', [number('a1', 'Première année'), number('a2', 'Deuxième année')], (values) => ({
      value: Math.abs(values.a2 - values.a1),
      unit: 'ans',
      steps: [`durée = |${values.a2} − ${values.a1}|`, `durée = ${Math.abs(values.a2 - values.a1)} ans`],
      note: 'Pour les dates avant notre ère, utilisez des années négatives.',
    }), ['duree', 'date', 'histoire', 'chronologie']),

    siecle: f('siecle', 'Siècle d’une année', 'siècle = ⌈année ÷ 100⌉', [number('annee', 'Année')], (values) => {
      const value = Math.max(1, Math.ceil(values.annee / 100));
      return {
        value,
        unit: 'e siècle',
        steps: [`siècle = ⌈${values.annee} ÷ 100⌉`, `siècle = ${value}`],
        note: 'L’an 2000 appartient au XXe siècle, pas au XXIe.',
      };
    }, ['siecle', 'date', 'histoire']),

    part: f('part', 'Part d’une période', 'p = (durée ÷ total) × 100', [number('duree', 'Durée étudiée'), number('total', 'Durée totale')], (values) => {
      const value = values.total === 0 ? NaN : (values.duree / values.total) * 100;
      return {
        value,
        unit: '%',
        steps: [`p = (${values.duree} ÷ ${values.total}) × 100`, `p = ${value.toFixed(2)} %`],
        note: 'Cette proportion permet de comparer des périodes de durées différentes.',
      };
    }, ['part', 'proportion', 'periode', 'histoire']),

    interets: f('interets', 'Intérêts simples', 'I = C × t × n ÷ 100', [number('capital', 'Capital'), number('taux', 'Taux annuel', '%'), number('duree', 'Durée', 'ans')], (values) => {
      const value = (values.capital * values.taux * values.duree) / 100;
      return {
        value,
        unit: '',
        steps: [`I = (${values.capital} × ${values.taux} × ${values.duree}) ÷ 100`, `I = ${value.toFixed(2)}`],
        note: 'Les intérêts simples ne sont pas réinvestis : le capital reste constant.',
      };
    }, ['interets', 'capital', 'taux', 'droit', 'economie']),

    tva: f('tva', 'Prix TTC avec TVA', 'TTC = HT × (1 + taux ÷ 100)', [number('ht', 'Montant hors taxe'), number('taux', 'Taux de TVA', '%')], (values) => {
      const value = values.ht * (1 + values.taux / 100);
      return {
        value,
        unit: '',
        steps: [`TVA = ${values.ht} × ${values.taux} ÷ 100 = ${(values.ht * values.taux / 100).toFixed(2)}`, `TTC = ${values.ht} + TVA = ${value.toFixed(2)}`],
        note: 'Le prix TTC inclut la taxe ; le prix HT ne la comprend pas.',
      };
    }, ['tva', 'taxe', 'prix', 'droit', 'gestion']),

    delai: f('delai', 'Délai en semaines', 'semaines = jours ÷ 7', [number('jours', 'Nombre de jours')], (values) => {
      const value = values.jours / 7;
      return {
        value,
        unit: 'semaines',
        steps: [`semaines = ${values.jours} ÷ 7`, `semaines = ${value.toFixed(2)}`],
        note: 'Les délais juridiques se comptent souvent en jours francs.',
      };
    }, ['delai', 'jours', 'semaines', 'droit']),

    marge: f('marge', 'Marge commerciale', 'marge = ((PV − PA) ÷ PA) × 100', [number('vente', 'Prix de vente'), number('achat', 'Prix d’achat')], (values) => {
      const value = values.achat === 0 ? NaN : ((values.vente - values.achat) / values.achat) * 100;
      return {
        value,
        unit: '%',
        steps: [`marge = ((${values.vente} − ${values.achat}) ÷ ${values.achat}) × 100`, `marge = ${value.toFixed(2)} %`],
        note: 'Une marge négative signifie que le prix de vente est inférieur au coût d’achat.',
      };
    }, ['marge', 'prix', 'vente', 'gestion']),

    interetsComposes: f('interetsComposes', 'Intérêts composés', 'V = C × (1 + t ÷ 100)ⁿ', [number('capital', 'Capital'), number('taux', 'Taux annuel', '%'), number('annees', 'Nombre d’années')], (values) => {
      const value = values.capital * (1 + values.taux / 100) ** values.annees;
      return {
        value,
        unit: '',
        steps: [`V = ${values.capital} × (1 + ${values.taux} ÷ 100)^${values.annees}`, `V = ${value.toFixed(2)}`],
        note: 'Les intérêts produisent eux-mêmes des intérêts d’une année sur l’autre.',
      };
    }, ['interets', 'placement', 'capital', 'gestion']),

    arguments: f('arguments', 'Répartition des arguments', 'p = (partie ÷ total) × 100', [number('partie', 'Arguments de la partie'), number('total', 'Total des arguments')], (values) => {
      const value = values.total === 0 ? NaN : (values.partie / values.total) * 100;
      return {
        value,
        unit: '%',
        steps: [`p = (${values.partie} ÷ ${values.total}) × 100`, `p = ${value.toFixed(1)} %`],
        note: 'Cette répartition aide à équilibrer la structure d’une dissertation.',
      };
    }, ['argument', 'dissertation', 'philosophie']),

    longueur: f('longueur', 'Longueur d’un texte', 'mots = pages × mots par page', [number('pages', 'Nombre de pages'), number('mots', 'Mots par page')], (values) => ({
      value: values.pages * values.mots,
      unit: 'mots',
      steps: [`mots = ${values.pages} × ${values.mots}`, `mots = ${(values.pages * values.mots).toFixed(0)}`],
      note: 'Une page manuscrite contient en moyenne 250 mots.',
    }), ['texte', 'page', 'longueur', 'philosophie']),

    lecture: f('lecture', 'Vitesse de lecture', 'v = mots ÷ minutes', [number('mots', 'Nombre de mots'), number('minutes', 'Temps', 'min')], (values) => {
      const value = values.minutes === 0 ? NaN : values.mots / values.minutes;
      return {
        value,
        unit: 'mots/min',
        steps: [`v = ${values.mots} ÷ ${values.minutes}`, `v = ${value.toFixed(0)} mots/min`],
        note: 'La vitesse de lecture se mesure sur un texte déjà lu au moins une fois.',
      };
    }, ['lecture', 'mots', 'langue', 'litterature']),

    bit: f('bit', 'Valeur d’un bit', 'valeur = 2ⁿ', [number('position', 'Position du bit (0 = dernier)')], (values) => {
      const value = 2 ** values.position;
      return {
        value,
        unit: '',
        steps: [`valeur = 2^${values.position}`, `valeur = ${value}`],
        note: 'Chaque position double la valeur du bit précédent.',
      };
    }, ['bit', 'binaire', 'informatique']),

    octets: f('octets', 'Conversion en octets', 'octets = valeur × 2ⁿ', [number('valeur', 'Valeur'), number('exposant', 'Exposant (10, 20 ou 30)')], (values) => {
      const value = values.valeur * 2 ** values.exposant;
      return {
        value,
        unit: 'octets',
        steps: [`octets = ${values.valeur} × 2^${values.exposant}`, `octets = ${value.toFixed(0)}`],
        note: '1 Kio = 2¹⁰ octets, 1 Mio = 2²⁰ octets, 1 Gio = 2³⁰ octets.',
      };
    }, ['octet', 'memoire', 'informatique']),

    capacite: f('capacite', 'Taille transférée', 'Mo = (débit × durée) ÷ 8', [number('debit', 'Débit', 'Mbit/s'), number('duree', 'Durée', 's')], (values) => {
      const value = (values.debit * values.duree) / 8;
      return {
        value,
        unit: 'Mo',
        steps: [`Mo = (${values.debit} × ${values.duree}) ÷ 8`, `Mo = ${value.toFixed(2)}`],
        note: 'On divise par 8 car 1 octet = 8 bits.',
      };
    }, ['debit', 'reseau', 'fichier', 'informatique']),

    regleTrois: f('regleTrois', 'Règle de trois', 'x = (b × c) ÷ a', [number('a', 'Valeur a'), number('b', 'Valeur b'), number('c', 'Valeur c')], (values) => {
      const value = values.a === 0 ? NaN : (values.b * values.c) / values.a;
      return {
        value,
        unit: '',
        steps: [`x = (${values.b} × ${values.c}) ÷ ${values.a}`, `x = ${value.toFixed(3)}`],
        note: 'La règle de trois suppose une proportionnalité entre les grandeurs.',
      };
    }, ['proportionnalite', 'regle de trois', 'calcul']),
  };

  const FORMULAS = {
    'Mathématiques': [FORMULA_LIBRARY.pythagore, FORMULA_LIBRARY.pourcentage, FORMULA_LIBRARY.aire, FORMULA_LIBRARY.moyenne],
    'Physique': [FORMULA_LIBRARY.vitesse, FORMULA_LIBRARY.poids, FORMULA_LIBRARY.ohm, FORMULA_LIBRARY.energie],
    'Chimie': [FORMULA_LIBRARY.concentration, FORMULA_LIBRARY.dilution],
    'SVT': [FORMULA_LIBRARY.imc, FORMULA_LIBRARY.frequence],
    'Histoire': [FORMULA_LIBRARY.duree, FORMULA_LIBRARY.siecle, FORMULA_LIBRARY.part],
    'Droit': [FORMULA_LIBRARY.interets, FORMULA_LIBRARY.tva, FORMULA_LIBRARY.delai],
    'Économie & Gestion': [FORMULA_LIBRARY.marge, FORMULA_LIBRARY.tva, FORMULA_LIBRARY.interetsComposes],
    'Philosophie': [FORMULA_LIBRARY.arguments, FORMULA_LIBRARY.longueur],
    'Langues & littérature': [FORMULA_LIBRARY.lecture, FORMULA_LIBRARY.moyenne],
    'Informatique': [FORMULA_LIBRARY.bit, FORMULA_LIBRARY.octets, FORMULA_LIBRARY.capacite],
    'Général': [FORMULA_LIBRARY.pourcentage, FORMULA_LIBRARY.regleTrois, FORMULA_LIBRARY.moyenne],
  };

  return {
    SUBJECTS,
    FORMULAS,
    extractText,
    detectSubject,
    subjectFromFiliere,
    buildStudySet,
    looksLikeProse,
    get lastTextIssue() { return lastTextIssue; },
  };
})();
