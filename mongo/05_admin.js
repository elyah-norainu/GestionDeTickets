// À exécuter avec un compte administrateur : mongosh -u admin --authenticationDatabase admin mongo/05_admin.js
const d = db.getSiblingDB("uaz_tickets");
d.createUser({
  user: "app_tickets",
  pwd: passwordPrompt(),
  roles: [{ role: "readWrite", db: "uaz_tickets" }],
});

// Vue sans le mot de passe haché + rôle en lecture seule
d.createView("utilisateurs_public", "utilisateurs", [
  { $project: { motDePasse: 0 } },
]);
const res = (c) => ({
  resource: { db: "uaz_tickets", collection: c },
  actions: ["find"],
});
d.createRole({
  role: "lectureSansMotDePasse",
  roles: [],
  privileges: ["projets", "tickets", "commentaires", "utilisateurs_public"].map(
    res,
  ),
});
d.createUser({
  user: "tableau_de_bord",
  pwd: passwordPrompt(),
  roles: ["lectureSansMotDePasse"],
});
print(
  "Utilisateurs créés : app_tickets (readWrite), tableau_de_bord (lecture seule, sans hachés)",
);
