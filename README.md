# ByteQuest

## Principe

ByteQuest est une application interactive de révision des bases de l'informatique. Elle rassemble un quiz à choix multiples, un convertisseur et une calculatrice de bases numériques, des flashcards et un espace de statistiques des participants.

Le projet respecte le format du mini-projet : HTML, CSS et JavaScript natif, sans framework, bibliothèque externe, serveur, API ni base de données. Les questions et les flashcards sont des tableaux statiques d'objets dans `script.js`. Les inscriptions et les résultats sont conservés dans le `localStorage` du navigateur pour la démonstration.

## Utilisation

1. Ouvrir `index.html` dans un navigateur récent.
2. Créer un compte participant avec un nom, une adresse e-mail et un mot de passe, ou se connecter avec un compte déjà créé dans ce navigateur.
3. Le numéro est attribué automatiquement à l'inscription. Le participant peut ensuite passer le quiz et consulter la liste, les numéros, la progression et les résultats.
4. Utiliser le menu pour accéder au convertisseur, à la calculatrice et aux flashcards.

Les données sont locales à un navigateur et à un profil. Elles ne sont pas partagées entre appareils ou utilisateurs. Pour effacer les comptes et résultats de démonstration, supprimer les clés `bytequestParticipants`, `bytequestParticipantSession` et `bytequestQuizHistory` dans le stockage local du navigateur.

## Limite importante

Cette version est une démonstration pédagogique locale, pas un système d'authentification sécurisé. Le navigateur contrôle le JavaScript et le stockage local : un utilisateur peut contourner les vérifications ou modifier les données. Il n'y a donc pas de droits administrateur réels ni de données personnelles protégées. Ne pas utiliser de vrai mot de passe ou d'information confidentielle. La gestion sécurisée de rôles et de comptes nécessiterait un serveur et une API, qui sont volontairement exclus par le cahier des charges du cours.

## Notions démontrées

- Événements : clics, saisies, sélection et soumission de formulaires.
- Manipulation du DOM et mise à jour de la page sans rechargement.
- Conditions, boucles et fonctions séparées.
- Tableaux statiques d'objets pour les questions et les flashcards.
- Calcul des scores, progression, résultats et statistiques.

## Fichiers

- `index.html` : structure de l'application.
- `style.css` : présentation responsive.
- `script.js` : données statiques, logique et interactions.
- `README.txt` : résumé pour la présentation du projet.

Auteur : Abdourahmane Diouf  
Date : Septembre 2026
