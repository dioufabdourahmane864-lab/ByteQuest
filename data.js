/*
  ByteQuest — données pédagogiques statiques.
  Aucune dépendance : ce fichier expose simplement les tableaux utilisés
  par le quiz et les flashcards (window.BQ_DATA).
*/
window.BQ_DATA = (function () {
const quizQuestions = [
    {
      q: 'Que signifie HTML ?',
      choices: [
        'HyperText Markup Language',
        'High Transfer Machine Logic',
        'Hyperlink Tool Method Language',
        'Home Text Marking Language',
      ],
      answer: 0,
      explanation: 'HTML est le langage de structure d’une page web : il organise le contenu avec des balises comme h1, p ou img.',
    },
    {
      q: 'À quoi sert le CSS dans une page web ?',
      choices: [
        'À créer la structure du contenu',
        'À gérer la mise en forme et le style',
        'À stocker les données utilisateur',
        'À exécuter des calculs côté serveur',
      ],
      answer: 1,
      explanation: 'Le CSS sert à modifier la couleur, la taille, l’espacement et la disposition des éléments d’une page.',
    },
    {
      q: 'Quel langage permet de rendre une page web interactive ?',
      choices: ['HTML', 'CSS', 'JavaScript', 'SQL'],
      answer: 2,
      explanation: 'JavaScript ajoute des interactions comme des clics, des formulaires, des animations et des validations dynamiques.',
    },
    {
      q: 'Quel opérateur vérifie une égalité stricte en JavaScript ?',
      choices: ['=', '==', '===', '=>'],
      answer: 2,
      explanation: '=== vérifie à la fois la valeur et le type, sans conversion automatique comme ==.',
    },
    {
      q: 'Comment déclare-t-on une constante en JavaScript ?',
      choices: ['const', 'var', 'let', 'final'],
      answer: 0,
      explanation: 'const sert à déclarer une variable dont la valeur ne doit pas être réaffectée dans le programme.',
    },
    {
      q: 'Quelle méthode permet d’ajouter un élément à la fin d’un tableau JavaScript ?',
      choices: ['push()', 'append()', 'add()', 'concat()'],
      answer: 0,
      explanation: 'push() permet d’ajouter un ou plusieurs éléments à la fin du tableau et de modifier directement ce tableau.',
    },
    {
      q: 'Que fait la commande git commit ?',
      choices: [
        'Elle clone un dépôt distant',
        'Elle enregistre les modifications dans l’historique local',
        'Elle supprime les fichiers modifiés',
        'Elle télécharge les dépendances du projet',
      ],
      answer: 1,
      explanation: 'git commit crée un instantané de l’état actuel des fichiers pour conserver l’historique local du projet.',
    },
    {
      q: 'Quel langage est utilisé pour interroger une base de données ?',
      choices: ['HTML', 'CSS', 'SQL', 'JSON'],
      answer: 2,
      explanation: 'SQL signifie Structured Query Language et sert à lire, écrire et manipuler des données dans une base.',
    },
    {
      q: 'Quel est le rôle d’une balise <a> en HTML ?',
      choices: ['Créer une image', 'Créer un lien hypertexte', 'Définir un titre', 'Ajouter un formulaire'],
      answer: 1,
      explanation: 'La balise <a> sert à créer un lien vers une autre page, une section ou une ressource externe.',
    },
    {
      q: 'Quelle propriété CSS modifie la couleur du texte ?',
      choices: ['background-color', 'font-size', 'color', 'margin'],
      answer: 2,
      explanation: 'La propriété color définit la couleur du texte d’un élément.',
    },
    {
      q: 'Quel est le type de données d’un résultat logique en JavaScript ?',
      choices: ['String', 'Boolean', 'Number', 'Object'],
      answer: 1,
      explanation: 'Un booléen ne peut prendre que deux valeurs : true ou false.',
    },
    {
      q: 'Quelle boucle repète une action tant qu’une condition est vraie ?',
      choices: ['for', 'while', 'switch', 'return'],
      answer: 1,
      explanation: 'La boucle while continue à s’exécuter tant que la condition qu’elle teste reste vraie.',
    },
    {
      q: 'Que représente un bit ?',
      choices: ['Un octet', 'Une information binaire', 'Une ligne de code', 'Un script de base de données'],
      answer: 1,
      explanation: 'Un bit est la plus petite unité d’information et peut représenter deux états : 0 ou 1.',
    },
    {
      q: 'Quel est le but d’une fonction en programmation ?',
      choices: ['Créer un site web', 'Répéter un bloc de code selon un besoin précis', 'Stocker des images', 'Remplacer un navigateur'],
      answer: 1,
      explanation: 'Une fonction regroupe un ensemble d’instructions réutilisables pour réaliser une tâche précise.',
    },
    {
      q: 'Quelle valeur est associée à l’absence de contenu en JavaScript ?',
      choices: ['undefined', 'null', 'NaN', 'false'],
      answer: 1,
      explanation: 'null indique explicitement qu’une variable ne contient aucune valeur utile.',
    },
    {
      q: 'Quelle méthode permet de sélectionner un élément HTML par son identifiant ?',
      choices: ['document.querySelector()', 'document.getElementById()', 'document.createElement()', 'document.getElementsByTagName()'],
      answer: 1,
      explanation: 'getElementById() retourne l’élément unique dont l’attribut id correspond à la valeur demandée.',
    },
    {
      q: 'Quel mot-clé permet d’exécuter un bloc de code si une condition est vraie ?',
      choices: ['for', 'if', 'while', 'return'],
      answer: 1,
      explanation: 'if teste une condition puis exécute le code uniquement lorsque cette condition est vraie.',
    },
    {
      q: 'Que signifie l’acronyme URL ?',
      choices: ['User Resource Link', 'Uniform Resource Locator', 'Universal Request Layout', 'Unified Routing Language'],
      answer: 1,
      explanation: 'Une URL désigne l’adresse d’une ressource sur le web, comme une page ou un fichier.',
    },
    {
      q: 'Quel est le rôle de Python dans le développement ?',
      choices: ['C’est uniquement un langage de design graphique', 'C’est un langage polyvalent pour scripting et programmation', 'C’est un standard HTML', 'C’est un système de gestion de base de données'],
      answer: 1,
      explanation: 'Python est utilisé pour l’automatisation, l’analyse de données, le développement web et la programmation générale.',
    },
    {
      q: 'Que fait la commande git clone ?',
      choices: [
        'Elle crée une copie locale d’un dépôt distant',
        'Elle efface les branches existantes',
        'Elle valide les fichiers en ligne',
        'Elle fusionne automatiquement deux projets',
      ],
      answer: 0,
      explanation: 'git clone permet de récupérer un projet distant sur votre machine pour commencer à travailler dessus.',
    },
  ];

const flashcardsData = [
    {
      question: "Qu'est-ce qu'un algorithme ?",
      answer: 'Une suite d’instructions ordonnées permettant de résoudre un problème ou d’effectuer une tâche.',
      explanation: 'C’est comme une recette : on suit plusieurs étapes dans un ordre précis pour obtenir un résultat.',
      example: 'Pour préparer un thé : chauffer l’eau, mettre le thé dans une tasse, verser l’eau chaude, puis ajouter du sucre si nécessaire.',
      takeaway: 'Un algorithme décrit étape par étape comment résoudre un problème.',
      category: 'algorithmique',
    },
    {
      question: 'Qu’est-ce que le binaire ?',
      answer: 'Un système de numération en base 2 qui utilise uniquement 0 et 1.',
      explanation: 'Les ordinateurs utilisent ces deux chiffres pour représenter deux états, comme éteint et allumé.',
      example: 'Le nombre binaire 1010 vaut 10 en décimal.',
      takeaway: 'Le binaire utilise seulement 0 et 1.',
      category: 'bases',
    },
    {
      question: 'Que signifie URL ?',
      answer: 'Uniform Resource Locator : l’adresse d’une ressource sur le web.',
      explanation: 'Une URL indique au navigateur où trouver une page, une image ou un fichier.',
      example: 'https://exemple.com est une URL qui permet d’accéder à un site.',
      takeaway: 'Une URL est l’adresse d’une ressource internet.',
      category: 'web',
    },
    {
      question: 'Qu’est-ce qu’une variable ?',
      answer: 'Un nom qui permet de stocker une valeur et de la retrouver dans un programme.',
      explanation: 'Imaginez une boîte étiquetée : son contenu peut être lu ou modifié pendant l’exécution.',
      example: 'let age = 18 crée une variable age contenant la valeur 18.',
      takeaway: 'Une variable stocke une information sous un nom.',
      category: 'programmation',
    },
    { question: 'Que signifie DOM ?', answer: 'Document Object Model : la représentation de la page HTML manipulable avec JavaScript.', explanation: 'Le DOM transforme les balises de la page en objets que JavaScript peut lire et modifier.', example: 'document.querySelector("h1") permet de sélectionner un titre.', takeaway: 'Le DOM est le pont entre JavaScript et la page HTML.', category: 'web' },
    { question: 'Qu’est-ce qu’une fonction ?', answer: 'Un bloc de code réutilisable qui réalise une tâche précise.', explanation: 'Une fonction évite de recopier les mêmes instructions et peut recevoir des informations.', example: 'function saluer() { return "Bonjour"; } définit une fonction saluer.', takeaway: 'Une fonction regroupe du code réutilisable.', category: 'programmation' },
    { question: 'À quoi sert une boucle ?', answer: 'À répéter une ou plusieurs instructions plusieurs fois.', explanation: 'Elle est utile quand une action doit être répétée tant qu’une condition est vraie ou pour chaque élément.', example: 'Une boucle peut afficher les nombres de 1 à 5.', takeaway: 'Une boucle répète une action automatiquement.', category: 'algorithmique' },
    { question: 'Qu’est-ce qu’une condition ?', answer: 'Une expression qui permet de choisir entre plusieurs actions.', explanation: 'Le programme vérifie une situation puis exécute le bloc adapté.', example: 'Si la note est supérieure ou égale à 10, afficher « réussi ».', takeaway: 'Une condition permet au programme de prendre une décision.', category: 'algorithmique' },
    { question: 'Que contient une chaîne de caractères ?', answer: 'Du texte, par exemple "Bonjour" ou "JavaScript".', explanation: 'Une chaîne est une suite de caractères placée entre guillemets.', example: 'const ville = "Dakar" stocke un texte dans ville.', takeaway: 'Une chaîne représente du texte.', category: 'programmation' },
    { question: 'Que contient un nombre ?', answer: 'Une valeur numérique entière ou décimale.', explanation: 'Les nombres permettent de compter, mesurer et effectuer des calculs.', example: 'let prix = 12.5 stocke un nombre décimal.', takeaway: 'Le type nombre sert aux valeurs et aux calculs.', category: 'programmation' },
    { question: 'À quoi sert addEventListener ?', answer: 'À écouter un événement et à exécuter une fonction lorsqu’il se produit.', explanation: 'On peut ainsi réagir à un clic, une saisie ou une autre action.', example: 'button.addEventListener("click", afficher) réagit au clic.', takeaway: 'addEventListener rend une interface interactive.', category: 'web' },
    { question: 'Qu’est-ce qu’un événement ?', answer: 'Une action détectée par le navigateur, comme un clic ou une saisie.', explanation: 'Le navigateur signale cette action afin que le programme puisse y répondre.', example: 'click, submit et input sont des événements courants.', takeaway: 'Un événement représente une action de l’utilisateur ou du navigateur.', category: 'web' },
    { question: 'À quoi sert querySelector ?', answer: 'À sélectionner le premier élément HTML correspondant à un sélecteur CSS.', explanation: 'JavaScript peut ensuite lire ou modifier l’élément sélectionné.', example: 'document.querySelector(".menu") sélectionne le premier élément de classe menu.', takeaway: 'querySelector recherche un élément dans la page.', category: 'web' },
    { question: 'À quoi sert createElement ?', answer: 'À créer un nouvel élément HTML en JavaScript.', explanation: 'L’élément créé peut ensuite être configuré et ajouté à la page.', example: 'document.createElement("p") crée un paragraphe.', takeaway: 'createElement fabrique une nouvelle balise avec JavaScript.', category: 'web' },
    { question: 'Que fait appendChild ?', answer: 'Il ajoute un élément enfant à un élément parent dans le DOM.', explanation: 'C’est une manière d’insérer un élément créé dans la structure de la page.', example: 'section.appendChild(paragraphe) place le paragraphe dans section.', takeaway: 'appendChild ajoute un élément dans un autre.', category: 'web' },
    { question: 'Qu’est-ce qu’un objet JavaScript ?', answer: 'Une structure qui regroupe des propriétés et leurs valeurs.', explanation: 'Un objet décrit souvent une chose en regroupant ses informations.', example: 'Une carte peut avoir les propriétés question et réponse.', takeaway: 'Un objet organise plusieurs informations liées.', category: 'programmation' },
    { question: 'Qu’est-ce qu’un booléen ?', answer: 'Un type qui possède seulement deux valeurs : true ou false.', explanation: 'Il sert à représenter une réponse oui/non ou vrai/faux.', example: 'isOpen = true indique qu’un panneau est ouvert.', takeaway: 'Un booléen ne peut être que vrai ou faux.', category: 'programmation' },
    { question: 'À quoi sert Math.random ?', answer: 'À produire un nombre pseudo-aléatoire entre 0 inclus et 1 exclu.', explanation: 'Cette fonction permet de varier un résultat, par exemple pour choisir au hasard.', example: 'Math.random() peut servir à choisir une question aléatoire.', takeaway: 'Math.random produit une valeur pseudo-aléatoire.', category: 'programmation' },
    { question: 'Qu’est-ce qu’un index ?', answer: 'La position d’un élément dans un tableau. Le premier index vaut 0.', explanation: 'L’index permet d’accéder à un élément précis d’une liste.', example: 'fruits[0] désigne le premier fruit du tableau fruits.', takeaway: 'Un index indique la position d’un élément.', category: 'structures' },
  ];

  return { quiz: quizQuestions, flashcards: flashcardsData };
})();
