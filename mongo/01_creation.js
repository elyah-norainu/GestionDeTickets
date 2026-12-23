// Création des collections avec validation $jsonSchema. Exécution : mongosh mongo/01_creation.js
const d = db.getSiblingDB("uaz_tickets");
["utilisateurs", "projets", "tickets", "commentaires", "jetons"].forEach((c) =>
  d[c].drop(),
);

const oid = { bsonType: "objectId" };
const dt = { bsonType: "date" };
const str = { bsonType: "string", minLength: 1 };
const make = (nom, required, properties) =>
  d.createCollection(nom, {
    validator: { $jsonSchema: { bsonType: "object", required, properties } },
    validationAction: "error",
  });

make(
  "utilisateurs",
  ["nom", "prenom", "telephone", "email", "motDePasse", "creeLe"],
  {
    nom: str,
    prenom: str,
    motDePasse: str,
    creeLe: dt,
    telephone: {
      bsonType: "string",
      pattern: "^034 [0-9]{2} [0-9]{3} [0-9]{2}$",
    },
    email: { bsonType: "string", pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$" },
  },
);
make(
  "projets",
  ["nom", "description", "statut", "creePar", "creeLe", "membres"],
  {
    nom: str,
    description: { bsonType: "string" },
    creePar: oid,
    creeLe: dt,
    statut: { enum: ["Actif", "Inactif", "Archivé"] },
    membres: {
      bsonType: "array",
      minItems: 1,
      items: {
        bsonType: "object",
        required: ["utilisateur", "role"],
        properties: {
          utilisateur: oid,
          role: { enum: ["proprietaire", "admin", "membre"] },
        },
      },
    },
  },
);
make(
  "tickets",
  [
    "projet",
    "titre",
    "description",
    "statut",
    "estimation",
    "creeLe",
    "creePar",
    "assignes",
  ],
  {
    projet: oid,
    titre: str,
    description: { bsonType: "string" },
    estimation: dt,
    creeLe: dt,
    creePar: oid,
    statut: { enum: ["À faire", "En cours", "En validation", "Terminé"] },
    assignes: { bsonType: "array", items: oid },
  },
);
make("commentaires", ["ticket", "auteur", "contenu", "creeLe"], {
  ticket: oid,
  auteur: oid,
  contenu: str,
  creeLe: dt,
});
make("jetons", ["utilisateur", "jeton", "creeLe"], {
  utilisateur: oid,
  jeton: str,
  creeLe: dt,
});

d.utilisateurs.createIndex({ email: 1 }, { unique: true });

// Preuves : une insertion refusée par collection
const essais = {
  utilisateurs: {
    nom: "X",
    prenom: "Y",
    telephone: "0123",
    email: "pas-un-email",
    motDePasse: "x",
    creeLe: new Date(),
  },
  projets: {
    nom: "P",
    description: "",
    statut: "Inconnu",
    creePar: new ObjectId(),
    creeLe: new Date(),
    membres: [],
  },
  tickets: {
    projet: new ObjectId(),
    titre: "T",
    description: "",
    statut: "Fini",
    estimation: "demain",
    creeLe: new Date(),
    creePar: new ObjectId(),
    assignes: [],
  },
  commentaires: {
    ticket: "pas-un-id",
    auteur: new ObjectId(),
    contenu: "x",
    creeLe: new Date(),
  },
  jetons: { utilisateur: new ObjectId(), jeton: "abc", creeLe: "hier" },
};
for (const [c, doc] of Object.entries(essais)) {
  try {
    d[c].insertOne(doc);
    print(c + " : ACCEPTÉ (anormal)");
  } catch (e) {
    print(c + " : REFUSÉ -> code " + e.code + " " + e.codeName);
  }
}
