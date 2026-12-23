// Jeu de données : 6 utilisateurs, 3 projets, 20 tickets, 30 commentaires. Mot de passe de tous les comptes : Passw0rd!
const d = db.getSiblingDB("uaz_tickets");
const J = 24 * 3600 * 1000,
  now = new Date(),
  apres = (j) => new Date(now.getTime() + j * J);
const H = "$2b$10$93CcjvnmT.SmOn5C7Nxv7.iLQOnJkr.uVkls7Un1ysJWptpyMWEXq";
const U = Array.from({ length: 6 }, () => new ObjectId());
const noms = [
  ["Rakoto", "Aina", "aina@uaz.mg"],
  ["Rasoa", "Miora", "miora@uaz.mg"],
  ["Andria", "Tojo", "tojo@uaz.mg"],
  ["Rabe", "Hery", "hery@uaz.mg"],
  ["Fidy", "Noro", "noro@uaz.mg"],
  ["Razafy", "Soa", "soa@uaz.mg"],
];
d.utilisateurs.insertMany(
  noms.map((n, i) => ({
    _id: U[i],
    nom: n[0],
    prenom: n[1],
    email: n[2],
    telephone: "034 1" + i + " 345 6" + i,
    motDePasse: H,
    creeLe: apres(-60),
  })),
);

const P = [new ObjectId(), new ObjectId(), new ObjectId()];
const m = (u, r) => ({ utilisateur: U[u], role: r });
const projets = [
  {
    _id: P[0],
    nom: "Parc informatique",
    description: "Inventaire et maintenance des postes",
    statut: "Actif",
    creePar: U[0],
    membres: [
      m(0, "proprietaire"),
      m(1, "admin"),
      m(2, "membre"),
      m(3, "membre"),
    ],
  },
  {
    _id: P[1],
    nom: "Site web de l'UAZ",
    description: "Refonte du site institutionnel",
    statut: "Actif",
    creePar: U[1],
    membres: [
      m(1, "proprietaire"),
      m(0, "admin"),
      m(2, "membre"),
      m(5, "membre"),
    ],
  },
  {
    _id: P[2],
    nom: "Migration réseau 2025",
    description: "Projet terminé et archivé",
    statut: "Archivé",
    creePar: U[0],
    membres: [m(0, "proprietaire"), m(1, "membre"), m(3, "membre")],
  },
];
d.projets.insertMany(projets.map((p) => ({ ...p, creeLe: apres(-50) })));

const titres = [
  "Inventorier les postes",
  "Mettre à jour l'antivirus",
  "Remplacer les switchs",
  "Configurer le WiFi",
  "Sauvegarder la scolarité",
  "Maquette de l'accueil",
  "Page des formations",
  "Formulaire de contact",
  "Optimiser les images",
  "Tests d'accessibilité",
  "Audit de sécurité",
  "Câblage salle B",
  "Documentation réseau",
  "Migration des mails",
  "Réinstaller le labo 2",
  "Menu de navigation",
  "Mentions légales",
  "Flux RSS actualités",
  "Plan de câblage",
  "Rapport final",
];
const statuts = ["À faire", "En cours", "En validation", "Terminé"];
const T = titres.map((titre, i) => {
  const pi = i < 9 ? 0 : i < 16 ? 1 : 2,
    p = projets[pi],
    ms = p.membres.map((x) => x.utilisateur);
  return {
    _id: new ObjectId(),
    projet: p._id,
    titre,
    description: "Ticket n°" + (i + 1) + " : " + titre.toLowerCase() + ".",
    statut: statuts[i % 4],
    creeLe: apres(-40),
    estimation: i % 3 === 0 ? apres(-(i % 4) - 1) : apres(i + 3),
    creePar: ms[i % ms.length],
    assignes:
      i % 5 === 0
        ? []
        : [ms[(i + 1) % ms.length]].concat(
            i % 4 === 1 ? [ms[(i + 2) % ms.length]] : [],
          ),
    _m: ms,
  };
});
d.tickets.insertMany(T.map(({ _m, ...t }) => t));

const mots = [
  "C'est fait de mon côté.",
  "Besoin d'un point demain.",
  "J'ai ajouté les détails.",
  "À valider svp.",
  "Bloqué par le réseau.",
  "Merci, je m'en occupe.",
];
d.commentaires.insertMany(
  Array.from({ length: 30 }, (_, j) => {
    const t = T[j < 8 ? 0 : j % 20];
    return {
      ticket: t._id,
      auteur: t._m[j % t._m.length],
      contenu: mots[j % mots.length],
      creeLe: new Date(now.getTime() - (30 - j) * 3600 * 1000),
    };
  }),
);
print(
  "OK : " +
    d.utilisateurs.countDocuments() +
    " utilisateurs, " +
    d.projets.countDocuments() +
    " projets, " +
    d.tickets.countDocuments() +
    " tickets, " +
    d.commentaires.countDocuments() +
    " commentaires",
);
