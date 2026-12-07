const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', 'pdf-indexer.js'), 'utf8'),
  sandbox,
  { filename: 'pdf-indexer.js' },
);
const INDEXER = sandbox.window.BQ_INDEXER;
const { selectContentPdfs, ALL_PDFS } = require('../scope-utils.js');

const SVT = [
  'La photosynthèse est le processus par lequel les plantes fabriquent de la matière organique grâce à la lumière du soleil.',
  'La chlorophylle est le pigment vert qui capte l’énergie lumineuse dans les chloroplastes de la feuille.',
  'La respiration cellulaire transforme le glucose en énergie directement utilisable par la cellule vivante.',
  'Les stomates sont des ouvertures microscopiques qui permettent les échanges gazeux entre la feuille et l’air.',
  'La sève brute transporte l’eau et les sels minéraux depuis les racines jusqu’aux feuilles du végétal.',
].join('\n');

const DROIT = [
  'La personnalité juridique est l’aptitude à être titulaire de droits et à supporter des obligations.',
  'Le contrat est un accord de volontés entre deux ou plusieurs personnes qui crée des obligations.',
  'La responsabilité civile oblige l’auteur d’un dommage à réparer le préjudice causé à la victime.',
  'La prescription est le délai au-delà duquel une action en justice ne peut plus être exercée.',
].join('\n');

const studyOf = (id, name, subject, text) => INDEXER.buildStudySet(text, { pdfId: id, name, subject });

test('un PDF avec du texte produit des flashcards et des questions issues de son contenu', () => {
  const study = studyOf('svt', 'Cours de SVT', 'SVT', SVT);
  assert.ok(study.cards.length >= 3, 'au moins trois cartes');
  assert.ok(study.questions.length >= 3, 'au moins trois questions');
  study.cards.forEach((card) => {
    assert.equal(card.category, 'pdf');
    assert.ok(card.key.startsWith('pdf:svt:'));
    assert.ok(card.answer.length > 0);
    assert.equal(card.source, 'Cours de SVT');
  });
  study.questions.forEach((question) => {
    assert.ok(question.key.startsWith('pdf:svt:q'));
    assert.equal(question.choices.length, 4);
    assert.ok(question.choices.includes(question.choices[question.answer]));
    assert.ok(SVT.includes(question.explanation), 'la correction vient bien du texte du PDF');
  });
});

test('deux PDF combinés gardent des clés distinctes et chacun son contenu', () => {
  const svt = studyOf('svt', 'Cours de SVT', 'SVT', SVT);
  const droit = studyOf('droit', 'Cours de droit', 'Droit', DROIT);
  const combined = [...svt.cards, ...droit.cards];
  const keys = combined.map((card) => card.key);
  assert.equal(new Set(keys).size, keys.length, 'aucune clé de carte en doublon');
  const questions = [...svt.questions, ...droit.questions];
  const questionKeys = questions.map((question) => question.key);
  assert.equal(new Set(questionKeys).size, questionKeys.length, 'aucune clé de question en doublon');
  droit.questions.forEach((question) => {
    assert.ok(DROIT.includes(question.explanation), 'chaque question reste liée à son PDF');
  });
});

test('la sélection d’un seul PDF limite les cartes à ce cours', () => {
  const pdfs = [
    { id: 'svt', cards: studyOf('svt', 'Cours de SVT', 'SVT', SVT).cards },
    { id: 'droit', cards: studyOf('droit', 'Cours de droit', 'Droit', DROIT).cards },
  ];
  const active = selectContentPdfs(pdfs, 'droit');
  assert.deepEqual(active, [pdfs[1]]);
  assert.equal(active[0].cards.length, pdfs[1].cards.length);
});

test('le mode tous les PDF réunit bien les deux cours', () => {
  const svt = studyOf('svt', 'Cours de SVT', 'SVT', SVT);
  const droit = studyOf('droit', 'Cours de droit', 'Droit', DROIT);
  const pdfs = [
    { id: 'svt', cards: svt.cards, questions: svt.questions },
    { id: 'droit', cards: droit.cards, questions: droit.questions },
  ];
  const active = selectContentPdfs(pdfs, ALL_PDFS);
  const cards = active.flatMap((record) => record.cards);
  assert.equal(cards.length, svt.cards.length + droit.cards.length);
});

test('un PDF avec peu de texte ne produit ni carte ni question', () => {
  const study = studyOf('vide', 'Scan sans texte', 'Général', 'Page 1\n\nExercice 2');
  assert.equal(study.cards.length, 0);
  assert.equal(study.questions.length, 0);
});
