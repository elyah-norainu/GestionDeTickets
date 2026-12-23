// Version de test, à remplacer par le fichier du cours
const d = db.getSiblingDB("uaz_tickets");
d.dropDatabase();
const titres = [
  "Sauvegarder la base de la scolarité",
  "Mettre à jour l'antivirus",
  "Changer le câble de la salle B",
  "Installer les postes du labo 2",
  "Configurer le WiFi",
  "Réparer l'imprimante",
  "Créer les comptes étudiants",
  "Sauvegarder le serveur de mails",
  "Remplacer un switch",
  "Nettoyer les anciens comptes",
  "Mettre à jour le site web",
  "Inventorier les ordinateurs",
  "Former le personnel",
  "Tester le réseau",
  "Archiver les logs",
  "Renouveler les licences",
];
const faits = [0, 1, 4, 6, 9, 13]; // 6 tâches faites
d.taches.insertMany(
  titres.map((titre, i) => ({
    titre,
    fait: faits.includes(i),
    creeLe: new Date(Date.UTC(2026, 9, 5 + i, 14, 0, 0)),
  })),
);
print(
  "taches : " +
    d.taches.countDocuments() +
    " dont " +
    d.taches.countDocuments({ fait: true }) +
    " faites",
);
