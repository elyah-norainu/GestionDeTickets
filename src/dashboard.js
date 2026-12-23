// Indicateurs D1 à D6 : calculés par des pipelines d'agrégation, jamais en JavaScript.
const lookup = (from, localField, as) => ({
  $lookup: { from, localField, foreignField: "_id", as },
});
const JOUR = 24 * 3600 * 1000;

module.exports = (db) => {
  const tickets = db.collection("tickets");
  const hors = { $match: { statut: { $ne: "Terminé" } } };
  const retardExpr = { $match: { $expr: { $lt: ["$estimation", "$$NOW"] } } };

  return {
    // D1 : tickets par statut et par projet
    parStatut: (pids) =>
      tickets
        .aggregate([
          { $match: { projet: { $in: pids } } },
          {
            $group: {
              _id: { projet: "$projet", statut: "$statut" },
              n: { $sum: 1 },
            },
          },
          lookup("projets", "_id.projet", "p"),
          { $unwind: "$p" },
          {
            $project: { _id: 0, projet: "$p.nom", statut: "$_id.statut", n: 1 },
          },
          { $sort: { projet: 1, statut: 1 } },
        ])
        .toArray(),
    // D2 : tickets en retard, du plus en retard au moins en retard
    enRetard: (pids) =>
      tickets
        .aggregate([
          { $match: { projet: { $in: pids } } },
          hors,
          retardExpr,
          {
            $addFields: {
              jours: {
                $ceil: {
                  $divide: [{ $subtract: ["$$NOW", "$estimation"] }, JOUR],
                },
              },
            },
          },
          lookup("projets", "projet", "p"),
          { $unwind: "$p" },
          { $project: { titre: 1, projet: "$p.nom", jours: 1 } },
          { $sort: { jours: -1 } },
        ])
        .toArray(),
    // D3 : charge de travail par personne
    charge: (pids) =>
      tickets
        .aggregate([
          { $match: { projet: { $in: pids } } },
          hors,
          { $unwind: "$assignes" },
          { $group: { _id: "$assignes", n: { $sum: 1 } } },
          lookup("utilisateurs", "_id", "u"),
          { $unwind: "$u" },
          {
            $project: {
              _id: 0,
              nom: { $concat: ["$u.prenom", " ", "$u.nom"] },
              n: 1,
            },
          },
          { $sort: { n: -1 } },
        ])
        .toArray(),
    // D4 : les 3 tickets les plus commentés
    plusCommentes: (pids) =>
      db
        .collection("commentaires")
        .aggregate([
          { $group: { _id: "$ticket", n: { $sum: 1 } } },
          lookup("tickets", "_id", "t"),
          { $unwind: "$t" },
          { $match: { "t.projet": { $in: pids } } },
          { $sort: { n: -1 } },
          { $limit: 3 },
          lookup("projets", "t.projet", "p"),
          { $unwind: "$p" },
          {
            $project: {
              n: 1,
              titre: "$t.titre",
              projet: "$p.nom",
              ticket: "$t._id",
            },
          },
        ])
        .toArray(),
    // D5 : avancement (% de tickets terminés, 1 décimale)
    avancement: (pids) =>
      tickets
        .aggregate([
          { $match: { projet: { $in: pids } } },
          {
            $group: {
              _id: "$projet",
              total: { $sum: 1 },
              fait: {
                $sum: { $cond: [{ $eq: ["$statut", "Terminé"] }, 1, 0] },
              },
            },
          },
          lookup("projets", "_id", "p"),
          { $unwind: "$p" },
          {
            $project: {
              _id: 0,
              projet: "$p.nom",
              total: 1,
              fait: 1,
              pct: {
                $round: [
                  { $multiply: [{ $divide: ["$fait", "$total"] }, 100] },
                  1,
                ],
              },
            },
          },
          { $sort: { pct: -1 } },
        ])
        .toArray(),
    // D6 : un projet, une seule requête $facet
    resumeProjet: async (pid) =>
      (
        await tickets
          .aggregate([
            { $match: { projet: pid } },
            {
              $facet: {
                parStatut: [{ $group: { _id: "$statut", n: { $sum: 1 } } }],
                enRetard: [hors, retardExpr, { $count: "n" }],
                sansAssigne: [
                  { $match: { assignes: { $size: 0 } } },
                  { $count: "n" },
                ],
              },
            },
          ])
          .toArray()
      )[0],
  };
};
