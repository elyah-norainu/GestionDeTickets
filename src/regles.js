// Toutes les règles de gestion sont dans les filtres des requêtes MongoDB.
// Chaque fonction renvoie false (ou null) si l'action est refusée : rien n'est alors modifié.
const { ObjectId } = require("mongodb");

const ROLES_ADMIN = ["proprietaire", "admin"];
const roleDans = (u, roles) => ({
  $elemMatch: { utilisateur: u, role: { $in: roles } },
});

module.exports = (db) => {
  const { projets, tickets, commentaires } = {
    projets: db.collection("projets"),
    tickets: db.collection("tickets"),
    commentaires: db.collection("commentaires"),
  };
  // Estimation = fin de la journée choisie ; jamais antérieure à la création (maintenant) — règle 3
  const dateFin = (s) =>
    typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)
      ? new Date(s + "T23:59:59Z")
      : null;
  const ids = (l) =>
    []
      .concat(l || [])
      .filter((x) => ObjectId.isValid(x))
      .map((x) => new ObjectId(x));

  // Voir : tout rôle (droit 1)
  const projetVisible = (pid, u) =>
    projets.findOne({ _id: pid, "membres.utilisateur": u });
  const mesProjets = (u) =>
    projets.find({ "membres.utilisateur": u }).sort({ creeLe: -1 }).toArray();

  const creerProjet = async (u, { nom, description, statut }) =>
    (
      await projets.insertOne({
        nom,
        description: description || "",
        statut: statut || "Actif",
        creePar: u,
        creeLe: new Date(),
        membres: [{ utilisateur: u, role: "proprietaire" }],
      })
    ).insertedId;

  // Modifier le projet : propriétaire ou admin (droit 2)
  const modifierProjet = async (pid, u, d) =>
    (
      await projets.updateOne(
        { _id: pid, membres: roleDans(u, ROLES_ADMIN) },
        {
          $set: {
            nom: d.nom,
            description: d.description || "",
            statut: d.statut,
          },
        },
      )
    ).matchedCount === 1;

  // Supprimer le projet : propriétaire seul, puis cascade tickets -> commentaires (droit 3, règle 4)
  const supprimerProjet = async (pid, u) => {
    const r = await projets.deleteOne({
      _id: pid,
      membres: roleDans(u, ["proprietaire"]),
    });
    if (r.deletedCount !== 1) return false;
    const t = await tickets
      .find({ projet: pid }, { projection: { _id: 1 } })
      .toArray();
    await commentaires.deleteMany({ ticket: { $in: t.map((x) => x._id) } });
    await tickets.deleteMany({ projet: pid });
    return true;
  };

  // Ajouter un admin : propriétaire ; ajouter un membre : propriétaire ou admin (droits 4 et 5)
  const ajouterMembre = async (pid, u, cible, role) => {
    if (!["admin", "membre"].includes(role)) return false;
    const autorises = role === "admin" ? ["proprietaire"] : ROLES_ADMIN;
    return (
      (
        await projets.updateOne(
          {
            _id: pid,
            membres: roleDans(u, autorises),
            "membres.utilisateur": { $ne: cible },
          },
          { $push: { membres: { utilisateur: cible, role } } },
        )
      ).modifiedCount === 1
    );
  };
  const retirerMembre = async (pid, u, cible) => {
    let r = await projets.updateOne(
      { _id: pid, membres: roleDans(u, ["proprietaire"]) },
      {
        $pull: {
          membres: { utilisateur: cible, role: { $in: ["admin", "membre"] } },
        },
      },
    );
    if (r.modifiedCount !== 1)
      r = await projets.updateOne(
        { _id: pid, membres: roleDans(u, ["admin"]) },
        { $pull: { membres: { utilisateur: cible, role: "membre" } } },
      );
    if (r.modifiedCount !== 1) return false;
    await tickets.updateMany({ projet: pid }, { $pull: { assignes: cible } }); // règle 1 : plus d'assigné hors équipe
    return true;
  };

  // Changer le rôle d'une personne (admin <-> membre) : propriétaire seul
  const changerRole = async (pid, u, cible, role) =>
    ["admin", "membre"].includes(role) &&
    (
      await projets.updateOne(
        { _id: pid, membres: roleDans(u, ["proprietaire"]) },
        { $set: { "membres.$[m].role": role } },
        {
          arrayFilters: [
            { "m.utilisateur": cible, "m.role": { $in: ["admin", "membre"] } },
          ],
        },
      )
    ).modifiedCount === 1;

  // Supprimer son compte : refusé tant qu'on est propriétaire d'un projet
  const supprimerCompte = async (u) => {
    if (
      await projets.countDocuments({ membres: roleDans(u, ["proprietaire"]) })
    )
      return false;
    await projets.updateMany(
      { "membres.utilisateur": u },
      { $pull: { membres: { utilisateur: u } } },
    );
    await tickets.updateMany({ assignes: u }, { $pull: { assignes: u } });
    await db.collection("jetons").deleteMany({ utilisateur: u });
    return (
      (await db.collection("utilisateurs").deleteOne({ _id: u }))
        .deletedCount === 1
    );
  };

  // Créer un ticket : membre du projet, projet Actif, assignés membres, estimation >= création (droit 6, règles 1-3)
  const creerTicket = async (pid, u, d) => {
    const assignes = ids(d.assignes),
      est = dateFin(d.estimation);
    if (!est || est < new Date() || !d.titre) return false;
    const ok = await projets.countDocuments({
      _id: pid,
      statut: "Actif",
      "membres.utilisateur": { $all: [u, ...assignes] },
    });
    if (ok !== 1) return false;
    return (
      await tickets.insertOne({
        projet: pid,
        titre: d.titre,
        description: d.description || "",
        statut: "À faire",
        estimation: est,
        creeLe: new Date(),
        creePar: u,
        assignes,
      })
    ).insertedId;
  };
  // Le ticket n'est accessible que si u est membre de son projet
  const accesTicket = async (tid, u) => {
    const t = await tickets.findOne({ _id: tid });
    if (!t) return null;
    return (await projets.countDocuments({
      _id: t.projet,
      "membres.utilisateur": u,
    })) === 1
      ? t
      : null;
  };
  const modifierTicket = async (tid, u, d) => {
    const t = await accesTicket(tid, u),
      est = dateFin(d.estimation),
      assignes = ids(d.assignes);
    if (!t || !est || est < t.creeLe || !d.titre) return false;
    if (
      (await projets.countDocuments({
        _id: t.projet,
        "membres.utilisateur": { $all: [u, ...assignes] },
      })) !== 1
    )
      return false;
    await tickets.updateOne(
      { _id: tid },
      {
        $set: {
          titre: d.titre,
          description: d.description || "",
          estimation: est,
          assignes,
        },
      },
    );
    return true;
  };
  const changerStatut = async (tid, u, statut) => {
    if (
      !["À faire", "En cours", "En validation", "Terminé"].includes(statut) ||
      !(await accesTicket(tid, u))
    )
      return false;
    return (
      (await tickets.updateOne({ _id: tid }, { $set: { statut } }))
        .modifiedCount >= 0
    );
  };
  // Supprimer un ticket : seulement son créateur (droit 7)
  const supprimerTicket = async (tid, u) => {
    if (!(await accesTicket(tid, u))) return false;
    const r = await tickets.deleteOne({ _id: tid, creePar: u });
    if (r.deletedCount === 1) await commentaires.deleteMany({ ticket: tid });
    return r.deletedCount === 1;
  };

  // Commentaires : membres du projet (droit 8) ; modifier/supprimer seulement les siens (droit 9)
  const commenter = async (tid, u, contenu) =>
    (await accesTicket(tid, u)) && contenu
      ? (
          await commentaires.insertOne({
            ticket: tid,
            auteur: u,
            contenu,
            creeLe: new Date(),
          })
        ).insertedId
      : false;
  const commentairePerso = async (cid, u) => {
    const c = await commentaires.findOne({ _id: cid, auteur: u });
    return c && (await accesTicket(c.ticket, u)) ? c : null;
  };
  const modifierCommentaire = async (cid, u, contenu) =>
    !!contenu &&
    !!(await commentairePerso(cid, u)) &&
    (
      await commentaires.updateOne(
        { _id: cid, auteur: u },
        { $set: { contenu } },
      )
    ).matchedCount === 1;
  const supprimerCommentaire = async (cid, u) => {
    const c = await commentairePerso(cid, u);
    return !!c &&
      (await commentaires.deleteOne({ _id: cid, auteur: u })).deletedCount === 1
      ? c.ticket
      : false;
  };

  return {
    projetVisible,
    mesProjets,
    creerProjet,
    modifierProjet,
    supprimerProjet,
    ajouterMembre,
    retirerMembre,
    changerRole,
    supprimerCompte,
    creerTicket,
    accesTicket,
    modifierTicket,
    changerStatut,
    supprimerTicket,
    commenter,
    modifierCommentaire,
    supprimerCommentaire,
  };
};
