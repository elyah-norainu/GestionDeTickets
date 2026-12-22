# Tickets UAZ — gestion de tickets (Express + EJS + MongoDB)

## Installation (5 étapes)
1. `npm install`
2. Charger les données : `mongosh examen_taches.js` puis, dans l'ordre, `mongosh mongo/01_creation.js`, `02_donnees.js`, `03_migration.js`, `04_index.js`
3. Créer les utilisateurs MongoDB : `mongosh -u <admin> --authenticationDatabase admin mongo/05_admin.js` (le mot de passe est demandé, jamais écrit)
4. `cp .env.example .env` puis mettre dans `MONGODB_URI` le mot de passe choisi pour `app_tickets`
5. `npm start` puis ouvrir http://localhost:3000

Sauvegarde : `sh mongo/06_sauvegarde.sh`

## Comptes de test (mot de passe : `Passw0rd!`)
| Rôle | Email | Projet |
|---|---|---|
| Propriétaire | aina@uaz.mg | Parc informatique |
| Administrateur | miora@uaz.mg | Parc informatique |
| Membre | tojo@uaz.mg | Parc informatique |
| Hors projet | noro@uaz.mg | aucun |

## Structure
- `src/regles.js` : droits et règles de gestion, dans les filtres des requêtes
- `src/dashboard.js` : pipelines D1 à D6
- `views/`, `public/` : interface
