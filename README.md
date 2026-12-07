# ByteQuest

Application de révision pour étudiants : quiz, examen blanc chronométré, flashcards,
conversion et calcul de bases, fiches personnelles, indexation locale des PDF de cours,
révisions programmées, statistiques et chronomètre de concentration.
HTML, CSS et JavaScript natif — aucun framework, aucun serveur, aucune base de données.

## Lancer l'application

1. Ouvrir `index.html` dans un navigateur récent, **ou** servir le dossier :
   `node .preview-server.js` puis ouvrir `http://127.0.0.1:8124`.
2. Créer un compte participant (nom, e-mail, mot de passe) **ou** ouvrir l'**accès enseignant**
   avec son nom et son mot de passe administrateur, sans créer de profil étudiant.
3. Tout est conservé dans le `localStorage` de ce navigateur.

### Connexion obligatoire

L'application n'a plus de **mode invité** : aucune page privée n'est accessible sans compte.
Un visiteur qui clique sur « Entrer dans ByteQuest » voit le formulaire de connexion /
inscription sur la page d'accueil et reste sur cette page tant qu'il ne s'inscrit pas ou ne
se connecte pas.

Tant qu'une session est active dans `localStorage`, un rechargement (F5) ou la fermeture
puis la réouverture du navigateur conservent la connexion. Après une **déconnexion
explicite** (ou le verrouillage automatique par inactivité), la session est supprimée et
l'application revient à l'écran de connexion verrouillé : toutes les pages privées sont
fermées et un rechargement ne redonne pas accès au tableau de bord. Il faut saisir de
nouveaux identifiants valides pour rouvrir la session.

Le lien discret **« Accès enseignant / admin »** de la page d'accueil ouvre le formulaire
administrateur : un professeur entre directement dans la gestion des comptes sans passer par
un compte étudiant.

> Une page ouverte en `file://` fonctionne, mais un petit serveur local est recommandé :
> certains navigateurs bloquent le service worker et le manifeste hors ligne en `file://`.

## Modules

| Module | Rôle |
| --- | --- |
| Tableau de bord | Progression, modules, calendrier, objectifs, chrono de concentration, liens rapides |
| Quiz | Questions générées depuis les PDF (banque intégrée uniquement tant qu'aucun PDF n'est importé), filtre par matière, correction immédiate et classement ; **examen blanc** chronométré de 15 à 30 minutes |
| Flashcards | Cartes issues des PDF (base de démonstration uniquement sans PDF), filtre par matière PDF ; **réponse écrite** et révisions espacées selon la confiance |
| Conversion & calcul | Convertisseur de bases pour les profils informatiques ; pour les autres, calculatrice avec les formules détectées dans le fichier de révision actif |
| Mes cours | Notes personnelles, PDF de cours importés, renommés, remplacés et classés par matière |
| Statistiques | Moyenne, meilleur score, historique, classement, progression par matière et notions à renforcer |
| Participants | Liste, numéros, progression, résultats |
| Administration | Accès administrateur (nom ou identifiant + mot de passe) : comptes, statuts, filières, rôles, journal d'activité, sauvegarde globale et verrouillage d'inactivité |

## Évaluation et révisions

- **Flashcards inversées** : le mode **Réponse écrite** demande de saisir la réponse au
  clavier ; la comparaison ignore la casse et les accents, puis affiche la réponse exacte.
- **Confiance et courbe d'oubli** : après une flashcard ou une question, choisir
  **Facile**, **Moyen** ou **Difficile** planifie la prochaine révision. Le bandeau des
  révisions indique les cartes et les questions de quiz dues, puis permet de lancer
  directement leur révision dans un parcours commun.
- **Examen blanc** : sélection de matières et/ou de PDF, durée de 15, 20 ou 30 minutes,
  navigation entre les questions et chronomètre. Le score, les corrections et le
  classement ne sont révélés qu'à la fin (ou à l'expiration du temps).

## Statut, niveau et filière

À l'inscription (formulaire d'accueil), l'étudiant choisit son **statut** : élève, étudiant, en
formation ou professeur. Les trois informations **statut**, **niveau** (5 niveaux, du collège au
supérieur) et **filière** sont toujours visibles et **obligatoires**, quel que soit le statut.
La filière se choisit dans la liste proposée — les suggestions suivent le statut et le niveau —
ou s'écrit librement. La même règle s'applique au formulaire du quiz et à la fiche compte de
l'administration.

Ces informations se modifient à tout moment via la puce de profil du tableau de bord
(onboarding), et s'affichent sous forme `statut · niveau · filière`.

## Espace administrateur

Le lien **« Accès enseignant / admin »** de la page d'accueil ouvre un formulaire
d'identification administrateur, juste sous les deux boutons d'entrée. Une entrée de menu réservée apparaît ensuite dans
l'application. Aucun compte étudiant n'est nécessaire pour un enseignant.

- **Première configuration** : au tout premier lancement, l'administrateur crée son compte avec
  son **nom complet**, son **identifiant** (ou e-mail) et son **mot de passe** personnel (6 caractères minimum).
- Ensuite, la **reconnexion** demande simplement le **nom (ou l'identifiant)** et le **mot de passe** :
  le profil admin est mémorisé dans le `localStorage` du navigateur, sans code opaque à retenir.
  Le mot de passe n'y figure jamais en clair : le profil stocke une empreinte **PBKDF2-SHA256**
  salée (150 000 itérations) ; les anciennes empreintes sont converties à la première connexion
  et un repli local (FNV salé) reste disponible si le navigateur ne fournit pas Web Crypto.
- Noms et identifiants sont uniques (comparaison insensible à la casse). Chaque administrateur
  modifie **son propre mot de passe** depuis « Mon accès », et l'espace « Administrateurs »
  permet d'ajouter, renommer ou retirer un collègue — le dernier administrateur reste obligatoire.
- **Comptes** : ajout, modification (nom, e-mail, statut, niveau, filière, mot de passe) et
  suppression avec effacement des scores et fiches du compte.
- **Filières** : vue détaillée par filière (effectif, statuts, niveaux, participants).
- **Résultats et scores** : correction d'un score (pourcentage recalculé) et suppression d'une
  passation.
- **Contenus** : suppression de n'importe quelle fiche et masquage/rétablissement des questions
  du quiz intégré.
- Un **journal d'activité** horodaté conserve les actions clés (comptes, quiz, examens,
  imports PDF, administration, sauvegardes), avec un bouton d'effacement.
- La **sauvegarde globale** exporte toute la base `localStorage` en `.json` et la restaure
  en un clic ; les PDF stockés dans IndexedDB restent exclus.
- Le **verrouillage de session** déconnecte l'admin après le délai d'inactivité réglé
  (10 minutes par défaut).
- L'ouverture dure le temps de l'onglet : fermer l'onglet ou « Quitter l'espace admin » reverrouille.

## Filière, matières et PDF de cours

La **filière** est obligatoire pour **tous les profils**, sans exception : le niveau et la filière
sont enregistrés à l'inscription et peuvent être modifiés à tout moment depuis le profil. Un
changement de filière ou de niveau réaligne automatiquement les cours PDF et les TD du compte.

Chaque PDF importé (glisser-déposer ou sélection de fichier) est analysé sur l'appareil.
Avant l'analyse, le fichier est contrôlé : type MIME ou extension, présence de la signature
`%PDF-`, puis extraction d'un texte réellement lisible. Un faux PDF renommé, un fichier
corrompu ou un document sans texte est refusé avec un message explicite, sans planter le
script et sans être enregistré.

- extraction du texte (FlateDecode + cartes Unicode), sans bibliothèque externe ;
- classement automatique par matière (Informatique, Mathématiques, Physique, Chimie, SVT,
  Histoire, Droit, Économie & Gestion, Philosophie, Langues & littérature) ;
- génération de notions, flashcards et questions à choix multiples à partir des phrases du cours ;
- matière modifiable depuis chaque carte PDF, avec regénération immédiate du contenu.

Dès qu'au moins un PDF est importé, le quiz, l'examen blanc, les flashcards, le défi du
jour, les révisions et les statistiques de cartes ne s'appuient plus que sur les cours
importés. Les filtres **Matière** ne listent que les matières présentes dans ces PDF.
Les modules **Quiz**, **Flashcards** et **Calcul** affichent en permanence un badge
`Cours actif : nom_du_fichier.pdf` (ou `Tous tes PDF : n fichiers` en mode global), pour
indiquer la provenance des questions et des formules.
Le bouton **Utiliser ce cours** définit un cours actif unique : quiz, flashcards, examen,
défi du jour, révisions, statistiques et calculatrice sont alors limités à ce PDF. Avec au
moins deux PDF, le bouton **Étudier tous mes PDF** réunit tous les cours du compte sans
jamais réintroduire la banque de questions ou de cartes intégrée. Chaque carte conserve sa
matière et son PDF source. Les PDF restent dans **IndexedDB** (`bytequestFiles`), rattachés
au compte (chaque compte a son propre espace) ; la sauvegarde `.json` ne contient que les
données `localStorage`, tandis que la sauvegarde `.zip` inclut aussi les PDF et les TD du compte.

## Nettoyage des données personnelles

Dans **Paramètres → Mes données**, l'utilisateur connecté peut :

- **Supprimer mes PDF** : retire uniquement les PDF stockés dans IndexedDB pour son compte,
  ainsi que son cours actif. Les PDF des autres comptes restent intacts ;
- **Réinitialiser mes scores** : efface uniquement son historique de quiz et d'examens, ses
  statistiques de questions, ses révisions espacées, ses cartes comprises et ses sessions de
  concentration. Les comptes, notes, PDF et scores des autres utilisateurs sont conservés.

Ces actions sont réservées au compte connecté : elles ne touchent jamais les données des
autres comptes. Une confirmation est demandée avant chaque suppression.

## Progression par matière

Le module **Statistiques** agrège, pour le compte connecté, les réponses des quiz terminés
et les flashcards marquées comme comprises. Il affiche :

- le nombre de questions répondues, le taux de réussite et les cartes comprises par matière ;
- les **notions à renforcer**, classées par nombre d'erreurs, pour cibler les révisions.

Les données restent dans le navigateur (`bytequestQuestionStats`) et ne sont pas partagées
entre les comptes.

## Calcul contextualisé

Le module **Conversion & calcul** s'adapte au profil et au fichier choisi :

- profil informatique : convertisseur binaire / octal / décimal / hexadécimal, toujours
disponible, à côté de la calculatrice ;
- autres filières : le convertisseur est masqué ; la calculatrice reste affichée et, si le
fichier actif (Quiz / Flashcards) contient des formules, celles-ci apparaissent à côté.

L'affichage du résultat dépend du statut : résultat simplifié pour un élève, formule et
étapes pour un étudiant, calcul détaillé et interprétation pour un professeur.

## Concentration (chronomètre)

Le chronomètre **compte le temps écoulé** depuis le départ, à partir d'horodatages réels
(`Date.now()`), et non d'un compteur incrémenté chaque seconde : il reste exact après un
changement d'onglet, une mise en veille ou un rechargement.

- `00:00` au départ, `01:00` après une minute, `01:00:00` après une heure.
- Démarrer, Pause, Reprendre, Terminer, Remise à zéro.
- Chaque session terminée est enregistrée avec sa durée réelle.
- Totaux du jour, de la semaine et depuis le début, plus l'historique des sessions.
- Une session interrompue par un rechargement est restaurée **en pause** : l'utilisateur
  reprend explicitement, aucune durée n'est inventée.

## Langues

Français 🇫🇷, English 🇬🇧, Wolof 🇸🇳, 简体中文 🇨🇳, العربية 🇸🇦, Español 🇪🇸,
Português 🇵🇹, Deutsch 🇩🇪.

- Sélecteur sur l'écran d'accueil et dans les paramètres.
- Toute l'interface est traduite : menus, boutons, titres, messages, notifications,
  formulaires, chronomètre, statistiques, libellés d'accessibilité et placeholders.
- Les nouveaux libellés du mode **Tous mes PDF**, des badges de cours actif et du
  nettoyage des données personnelles sont traduits dans les huit langues.
- Certains libellés historiques propres à l'indexation des PDF (matières, formules,
  messages d'analyse) restent en français dans les autres langues.
- La langue choisie est mémorisée et réappliquée au chargement suivant.
- L'arabe active automatiquement le sens de lecture de droite à gauche (`dir="rtl"`).

## Accessibilité et confort

- Taille d'interface fixe et uniforme, contraste renforcé, police à empattements (lecture longue).
- Navigation clavier, `aria-label`, `aria-current`, focus visible, `prefers-reduced-motion`.
- Mise en page responsive : ordinateur, tablette, téléphone (menu latéral coulissant).
- Verrouillage automatique de la session après inactivité (durée réglable).

## Apparence

Les paramètres proposent deux réglages de lecture, mémorisés sur l'appareil :

- **Apparence** : thème **clair** (cartes blanches) ou **sombre** (fond nuit, mêmes accents indigo).
  Le choix est appliqué dès le chargement, avant le premier rendu, pour éviter tout flash.
- **Contraste élevé** et **police de lecture** pour les longues sessions.

## Sauvegarde

L'administration et l'écran d'accueil proposent un export et une restauration **globale** de la
base locale (comptes, résultats, fiches, chrono, préférences, réglages administrateur).

Depuis les paramètres d'un compte connecté, les mêmes boutons produisent une sauvegarde
**personnelle** : uniquement le compte courant, ses résultats, ses fiches, ses cartes, ses
statistiques, ses flags, son chrono et ses préférences. Les autres comptes, les identifiants
administrateur et le journal d'activité en sont exclus, et une restauration ne peut pas les
écraser.

Le tableau de bord propose en complément une **sauvegarde ZIP** : elle contient les mêmes
données `.json`, les PDF du compte courant (`pdfs/`) et ses TD (`tds/`). La restauration ZIP
réimporte les uns et les autres dans l'espace du compte, sans dépendance externe.

## Vérifications

```bash
node --check script.js
node --check scope-utils.js
node --test tests/scope-utils.test.js tests/i18n.test.js
```

Les tests couvrent le cours actif unique, le mode tous les PDF, l'isolation des statistiques
de questions et l'absence de réutilisation d'une ancienne réponse du défi du jour. Un second
test vérifie les traductions du nouveau sélecteur dans les huit langues.

## Fichiers

- `index.html` — structure et contenu des modules.
- `style.css` — thèmes clair et sombre (variables partagées), composants, responsive, RTL.
- `script.js` — logique : routage, comptes, quiz, flashcards, calcul, fiches, PDF de cours,
  statistiques, chronomètre, préférences, sauvegarde.
- `pdf-indexer.js` — extraction du texte des PDF, classement par matière, génération des
  notions / cartes / questions et bibliothèque de formules.
- `scope-utils.js` — règles pures du cours actif, du mode tous les PDF, du défi du jour et
  du filtrage des statistiques, utilisées par l'application et par les tests.
- `data.js` — questions du quiz et flashcards (données statiques).
- `lang.js` / `lang-extra.js` / `lang-dash.js` — dictionnaires des huit langues
  (`lang-dash.js` contient les libellés du tableau de bord en cartes et le complément du
  nouveau mode multi-PDF).
- `tests/` — tests automatisés du périmètre d'apprentissage et des traductions.
- `sw.js`, `manifest.webmanifest`, `icons/` — installation et fonctionnement hors ligne.
- `.backup-2026-10-31/` — copie de sécurité avant les modifications ; les anciens fichiers
  remplacés sont dans `.backup-2026-10-31/anciens-fichiers/`.

## Limites connues

- Données locales à un navigateur : pas de comptes partagés entre appareils sans export/import.
- Les énoncés du quiz et des flashcards sont rédigés en français (contenu pédagogique) ;
  l'interface qui les entoure est, elle, entièrement traduite.
- L'analyse des PDF fonctionne sur les documents contenant du texte. Un PDF scanné
  (image) ne fournit pas de texte : le classement se fait alors d'après le titre et la
  matière peut être choisie manuellement.
- Les cartes et questions générées sont des heuristiques linguistiques : elles servent de
  point de départ et ne remplacent pas une relecture.
- Démonstration pédagogique : le stockage local n'est pas un mécanisme d'authentification sécurisé.
  Ne pas utiliser de vrai mot de passe.

Auteur : Abdourahmane Diouf — 2026
