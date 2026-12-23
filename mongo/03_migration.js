// Migration des 16 tâches de l'ancienne application vers des tickets.
const d = db.getSiblingDB("uaz_tickets");
const proprio = d.utilisateurs.findOne({ email: "aina@uaz.mg" });
const projet = new ObjectId();
d.projets.insertOne({
  _id: projet,
  nom: "Reprise de l'ancienne application",
  description: "Tâches reprises de l'ancienne liste",
  statut: "Actif",
  creePar: proprio._id,
  creeLe: new Date(),
  membres: [{ utilisateur: proprio._id, role: "proprietaire" }],
});
d.taches.aggregate([
  {
    $project: {
      projet: { $literal: projet },
      titre: 1,
      description: { $literal: "Reprise de l'ancienne application" },
      statut: { $cond: ["$fait", "Terminé", "À faire"] },
      creeLe: 1,
      estimation: { $add: ["$creeLe", 14 * 24 * 3600 * 1000] },
      creePar: { $literal: proprio._id },
      assignes: { $literal: [] },
    },
  },
  { $merge: { into: "tickets" } },
]);
const n = d.tickets.countDocuments({ projet });
if (n === 16) {
  d.taches.renameCollection("taches_archive");
  print("Migration OK : 16 tickets, taches -> taches_archive");
} else print("ERREUR : " + n + " tickets au lieu de 16, rien n'est renommé");
