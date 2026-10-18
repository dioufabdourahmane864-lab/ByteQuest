PROJET : ByteQuest - Application interactive JavaScript & DOM
ETUDIANT : Abdourahmane Diouf - L1 Informatique

PRINCIPE :
ByteQuest est une application interactive de revision des bases de l'informatique. Elle propose un quiz, un convertisseur et une calculatrice de bases numeriques, des flashcards, ainsi que des statistiques de participants.

UTILISATION :
1. Ouvrir index.html dans un navigateur recent.
2. Creer un compte participant ou se connecter avec un compte deja enregistre dans ce navigateur.
3. Le numero du participant est attribue automatiquement lors de l'inscription.
4. Utiliser le menu pour naviguer entre le quiz, les calculs, les flashcards et les statistiques.

TECHNOLOGIES ET CAHIER DES CHARGES :
- HTML, CSS et JavaScript natif, sans framework ni bibliotheque externe.
- Aucun serveur, aucune API et aucune base de donnees.
- Les questions et flashcards sont des tableaux statiques d'objets dans script.js.
- Les comptes et resultats de la demonstration sont sauvegardes dans le localStorage du navigateur.
- Le quiz met a jour le DOM sans recharger la page et calcule les scores et la progression.

LIMITE :
Les comptes et roles geres dans un navigateur ne sont pas securises ni partages entre plusieurs appareils. Ne pas utiliser de vrais mots de passe ou des informations confidentielles. Une protection administrateur reelle demanderait un serveur et une API, interdits par le cahier des charges de ce mini-projet.
