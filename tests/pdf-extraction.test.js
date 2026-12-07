/*
  ByteQuest — extraction de texte et génération de questions depuis de vrais PDF.
  Les PDF sont construits ici (comme une exportation Word : police Type0,
  encodage Identity-H, CMap ToUnicode, flux compressés FlateDecode) afin de
  vérifier la chaîne complète : octets -> texte -> notions -> questions.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sandbox = {
  window: {},
  Blob: globalThis.Blob,
  Response: globalThis.Response,
  DecompressionStream: globalThis.DecompressionStream,
};
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', 'pdf-indexer.js'), 'utf8'),
  sandbox,
  { filename: 'pdf-indexer.js' },
);
const INDEXER = sandbox.window.BQ_INDEXER;

const { buildPdf } = require('./pdf-fixture.js');

const COURSE = [
  'Sécurité des réseaux — contrôle de connaissances',
  null,
  'La sécurité des réseaux regroupe les moyens techniques qui protègent les communications entre ordinateurs.',
  'Un pare-feu filtre le trafic entrant et sortant selon des règles définies par l administrateur du réseau.',
  'Le chiffrement symétrique utilise une clé unique pour chiffrer et déchiffrer un message donné.',
  'Le chiffrement asymétrique repose sur une paire de clés : une clé publique et une clé privée.',
  'Un réseau privé virtuel crée un tunnel chiffré entre un ordinateur distant et le réseau de l entreprise.',
  'L authentification forte combine plusieurs facteurs indépendants pour vérifier l identité d un utilisateur.',
  'Une attaque par déni de service sature un serveur de requêtes pour le rendre indisponible.',
  'Le protocole TLS garantit la confidentialité et l intégrité des données échangées sur le web.',
  'Un antivirus analyse les fichiers entrants et détecte les logiciels malveillants connus.',
  'La sauvegarde régulière des données limite les conséquences d une attaque par rançongiciel.',
  'Une adresse IP identifie une machine sur un réseau tandis que le masque définit son sous-réseau.',
  'Le protocole DNS traduit un nom de domaine lisible en adresse IP utilisable par les machines.',
  'Le protocole HTTP définit le format des requêtes et des réponses entre un navigateur et un serveur.',
];

const GARBAGE = [
  'b\'-"4 QE- % RD QIË- &h£μ RRæ;Q (í Rwe (¢ Q@Â (´-´ ¢-´-.... QHAE S £½\' RRÖP E R QE CA¢ LñIKE h¥Y E (¤Y',
  'P r § @... P8¥ÅO K Jp¡ RÐ)h ¥¢- KÞK@„¢ Ô c4„¢- £¾\' (ĩμ (ĩμ ......¢" ¢-J(¢ ( £ QE))qE (4 CI¿( ÚÍN Đ hÂ- ¥£ Ôâ ¤ b- QKE',
  'h¥¢-´"_J)Ø¢ c-„ £ ¢ RÔâ K (¥Â % ¥4¡ QK Z J)qK n)qK (¢ Q@ )qK@ ¥Â.)h ¢ êÎ@ Â ¥¢',
];

const runPdf = async (pdf, name) => {
  const text = await INDEXER.extractText(pdf);
  const subject = INDEXER.detectSubject(text, name, 'Informatique');
  return { text, subject, issue: INDEXER.lastTextIssue, study: INDEXER.buildStudySet(text, { pdfId: 'qa', name, subject }) };
};

test('un PDF exporté par Word (Identity-H + CMap) donne un texte lisible', async () => {
  const { text } = await runPdf(buildPdf([COURSE]), 'cours-securite-Reseaux-Supdeco-Version-controle.pdf');
  assert.ok(text.length > 400, 'texte extrait');
  assert.match(text, /pare-feu/i, 'le contenu du cours est présent');
  assert.match(text, /chiffrement asymétrique/i, 'les mots ne sont pas collés');
});

test('un PDF dont chaque mot est positionné (Td par mot) reste découpable en phrases', async () => {
  const { text, study } = await runPdf(buildPdf([COURSE], { wordByWord: true }), 'cours-securite-Reseaux.pdf');
  assert.match(text, /sécurité des réseaux/i, 'les mots sont séparés');
  assert.ok(study.questions.length >= 20, `questions générées (${study.questions.length})`);
});

test('le cours de sécurité des réseaux produit au moins 20 cartes et 20 questions', async () => {
  const { subject, study } = await runPdf(buildPdf([COURSE]), 'cours-securite-Reseaux-Supdeco-Version-controle.pdf');
  assert.equal(subject, 'Informatique');
  assert.ok(study.cards.length >= 20, `au moins vingt cartes (${study.cards.length})`);
  assert.ok(study.questions.length >= 20, `au moins vingt questions (${study.questions.length})`);
  study.questions.forEach((question) => {
    assert.equal(question.choices.length, 4);
    assert.ok(question.choices[question.answer]);
    assert.equal(new Set(question.choices).size, 4, 'quatre choix distincts');
  });
});

test('un PDF Identity-H sans ToUnicode retrouve le texte par la table cmap du TrueType', async () => {
  /* C'est le cas du vrai cours : sans ToUnicode, les codes sont des numéros
     de glyphes et sortaient en « QE », « ¥Å », classés en Chimie. */
  const { text, subject, study } = await runPdf(
    buildPdf([COURSE], { glyphOnly: true }),
    'cours-securite-Reseaux-Supdeco-Version-controle.pdf',
  );
  assert.match(text, /pare-feu/i, 'le contenu du cours est retrouvé');
  assert.ok(!/[¥ÅÐ¡¢μ§]/.test(text), 'aucun caractère de glyphe brut');
  assert.equal(subject, 'Informatique', 'matière déduite du contenu lisible');
  assert.ok(study.cards.length >= 20, `cartes générées (${study.cards.length})`);
  assert.ok(study.questions.length >= 20, `questions générées (${study.questions.length})`);
  study.cards.forEach((card) => {
    assert.doesNotMatch(String(card.answer), /[¥ÅÐ¡¢μ§]/, 'carte lisible');
  });
});

test('un PDF dont le texte décodé reste du bruit est rejeté, pas transformé en questions', async () => {
  const { text, issue, study } = await runPdf(buildPdf([GARBAGE], { glyphOnly: true }), 'brouillon.pdf');
  assert.equal(text, '', 'aucun texte illisible n’est retenu');
  assert.equal(issue, 'encoded', 'cause : police non reconnue');
  assert.equal(study.questions.length, 0);
  assert.equal(study.cards.length, 0);
});

test('un texte sans ponctuation ne tombe pas silencieusement à zéro question', async () => {
  const runOn = [
    'La sécurité des réseaux protège les communications entre ordinateurs avec un pare-feu qui filtre le trafic',
    'entrant et sortant selon des règles définies par l administrateur du réseau et un chiffrement qui protège',
    'les échanges entre le serveur et le navigateur du client grâce à une clé privée conservée sur la machine',
    'tandis que la sauvegarde régulière des données limite les conséquences d une attaque par rançongiciel sur',
    'le poste de travail et le serveur de fichiers partagé par les étudiants du module de cybersécurité',
  ].join('\n');
  const study = INDEXER.buildStudySet(runOn, { pdfId: 'run', name: 'cours-securite-Reseaux.pdf', subject: 'Informatique' });
  assert.ok(study.questions.length >= 1, 'au secours : au moins une question');
});

test('un PDF scanné sans texte ne prétend pas avoir des questions', async () => {
  const text = await INDEXER.extractText(Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1'));
  assert.equal(text, '');
  assert.equal(INDEXER.lastTextIssue, 'empty');
  const study = INDEXER.buildStudySet(text, { pdfId: 'scan', name: 'scan.pdf', subject: 'Informatique' });
  assert.equal(study.questions.length, 0);
});
