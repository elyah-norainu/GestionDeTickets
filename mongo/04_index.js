const d = db.getSiblingDB("uaz_tickets");
const stats = (q) => {
  const e = q.explain("executionStats").executionStats;
  return {
    etape: e.executionStages.stage,
    lus: e.totalDocsExamined,
    renvoyes: e.nReturned,
    cles: e.totalKeysExamined,
  };
};
const u = d.utilisateurs.findOne({ email: "tojo@uaz.mg" })._id;
const mesTickets = () =>
  d.tickets
    .find({ assignes: u, statut: { $ne: "Terminé" } })
    .sort({ estimation: 1 });
print("AVANT index :");
printjson(stats(mesTickets()));

// « Mes tickets » : égalité (assignes), tri (estimation), plage (statut $ne) = règle ESR
d.tickets.createIndex({ assignes: 1, estimation: 1, statut: 1 });
// Kanban et tableau de bord par projet
d.tickets.createIndex({ projet: 1, statut: 1 });
// Page d'un ticket : commentaires triés par date
d.commentaires.createIndex({ ticket: 1, creeLe: 1 });
// Mes projets : recherche par membre
d.projets.createIndex({ "membres.utilisateur": 1 });
// Recherche par mots (E2)
d.tickets.createIndex(
  { titre: "text", description: "text" },
  { default_language: "french", name: "recherche_texte" },
);
// Jetons de mot de passe oublié : suppression par la base après 1 heure (E3)
d.jetons.createIndex({ creeLe: 1 }, { expireAfterSeconds: 3600 });
d.jetons.createIndex({ jeton: 1 }, { unique: true });

print("APRÈS index :");
printjson(stats(mesTickets()));
