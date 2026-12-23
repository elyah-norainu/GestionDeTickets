require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { MongoClient, ObjectId } = require("mongodb");

const client = new MongoClient(process.env.MONGODB_URI);
const SECRET = process.env.JWT_SECRET || "secret_de_dev";
const STATUTS = ["À faire", "En cours", "En validation", "Terminé"];
const ICONES = {
  grid: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z",
  list: "M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.3-4.3",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 3a4 4 0 100 8 4 4 0 000-8z",
  out: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z",
  msg: "M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z",
  cal: "M3 5h18v16H3zM16 3v4M8 3v4M3 10h18",
  alert:
    "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  back: "M19 12H5M12 19l-7-7 7-7",
  key: "M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3M7.5 11.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11z",
  x: "M18 6L6 18M6 6l12 12",
  check: "M20 6L9 17l-5-5",
  logo: "M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5",
};
const ico = (n) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONES[n]}"/></svg>`;
const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const str = (v) => (typeof v === "string" ? v.trim() : "");
const oid = (v) =>
  typeof v === "string" && ObjectId.isValid(v) ? new ObjectId(v) : null;
// Traduit les refus de la base en messages clairs
const msgErreur = (e) =>
  e.code === 11000
    ? "Cet email est déjà utilisé."
    : e.code === 121
      ? "Données invalides (champ manquant ou format incorrect, ex. téléphone 034 12 345 67)."
      : "Erreur inattendue.";

async function main() {
  await client.connect();
  const db = client.db();
  const R = require("./regles")(db),
    D = require("./dashboard")(db);
  const users = db.collection("utilisateurs"),
    jetons = db.collection("jetons"),
    tickets = db.collection("tickets"),
    coms = db.collection("commentaires");
  const app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "..", "views"));
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.locals.ico = ico;
  app.locals.fmt = fmt;
  app.locals.iso = iso;
  app.locals.STATUTS = STATUTS;

  const html = (req) => (req.headers.accept || "").includes("text/html");
  const retour = (req, res, url, msg, ok) =>
    html(req)
      ? res.redirect(
          url +
            (url.includes("?") ? "&" : "?") +
            (ok ? "ok=" : "e=") +
            encodeURIComponent(msg),
        )
      : res.status(ok ? 200 : 403).json({ message: msg });
  const refus = (req, res, url) => retour(req, res, url, "Action refusée.");
  const wrap = (f) => (req, res, next) =>
    f(req, res, next).catch((e) =>
      e.code
        ? retour(req, res, req.get("referer") || "/", msgErreur(e))
        : next(e),
    );

  app.use(
    wrap(async (req, res, next) => {
      res.locals.me = null;
      res.locals.e = req.query.e;
      res.locals.ok = req.query.ok;
      res.locals.path = req.path;
      try {
        const id = oid(jwt.verify(req.cookies.jeton || "", SECRET).id);
        res.locals.me = req.me =
          id &&
          (await users.findOne({ _id: id }, { projection: { motDePasse: 0 } }));
      } catch (_) {}
      next();
    }),
  );
  const proteger = (req, res, next) =>
    req.me
      ? next()
      : html(req)
        ? res.redirect("/connexion")
        : res.status(401).json({ message: "Connexion requise" });
  const connecter = (res, u) =>
    res.cookie(
      "jeton",
      jwt.sign({ id: String(u._id) }, SECRET, { expiresIn: "8h" }),
      { httpOnly: true, sameSite: "lax" },
    );
  const p = (req, k = "id") => oid(req.params[k]);

  // ---------- Comptes ----------
  app.get("/", (req, res) => res.redirect(req.me ? "/projets" : "/connexion"));
  app.get("/connexion", (req, res) =>
    res.render("auth", { mode: "connexion" }),
  );
  app.get("/inscription", (req, res) =>
    res.render("auth", { mode: "inscription" }),
  );
  app.get("/oubli", (req, res) =>
    res.render("auth", { mode: "oubli", lien: null }),
  );
  app.get("/reset/:jeton", (req, res) => res.render("auth", { mode: "reset" }));

  app.post(
    "/connexion",
    wrap(async (req, res) => {
      const email = req.body.email,
        mdp = req.body.motDePasse;
      // Anti-injection NoSQL : on exige des chaînes, et le mot de passe n'est jamais dans le filtre
      if (typeof email !== "string" || typeof mdp !== "string")
        return res
          .status(400)
          .render("auth", {
            mode: "connexion",
            erreur: "Identifiants invalides.",
          });
      const u = await users.findOne({ email });
      if (!u || !(await bcrypt.compare(mdp, u.motDePasse)))
        return res
          .status(401)
          .render("auth", {
            mode: "connexion",
            erreur: "Email ou mot de passe incorrect.",
          });
      connecter(res, u);
      res.redirect("/projets");
    }),
  );
  app.post(
    "/inscription",
    wrap(async (req, res) => {
      const b = req.body,
        champs = ["nom", "prenom", "telephone", "email", "motDePasse"];
      if (
        !champs.every((c) => typeof b[c] === "string" && b[c].trim()) ||
        b.motDePasse.length < 6
      )
        return res
          .status(400)
          .render("auth", {
            mode: "inscription",
            erreur:
              "Tous les champs sont obligatoires (mot de passe : 6 caractères minimum).",
          });
      try {
        const r = await users.insertOne({
          nom: str(b.nom),
          prenom: str(b.prenom),
          telephone: str(b.telephone),
          email: str(b.email).toLowerCase(),
          motDePasse: await bcrypt.hash(b.motDePasse, 10),
          creeLe: new Date(),
        });
        connecter(res, { _id: r.insertedId });
        res.redirect("/projets");
      } catch (e) {
        res
          .status(400)
          .render("auth", { mode: "inscription", erreur: msgErreur(e) });
      }
    }),
  );
  app.post("/deconnexion", (req, res) =>
    res.clearCookie("jeton").redirect("/connexion"),
  );

  app.post(
    "/oubli",
    wrap(async (req, res) => {
      const u =
        typeof req.body.email === "string"
          ? await users.findOne({ email: req.body.email.toLowerCase() })
          : null;
      let lien = null;
      if (u) {
        const jeton = crypto.randomBytes(24).toString("hex");
        await jetons.insertOne({
          utilisateur: u._id,
          jeton,
          creeLe: new Date(),
        });
        lien = "/reset/" + jeton;
      }
      res.render("auth", { mode: "oubli", lien, envoye: true });
    }),
  );
  app.post(
    "/reset/:jeton",
    wrap(async (req, res) => {
      const mdp = req.body.motDePasse;
      const j = await jetons.findOne({
        jeton: req.params.jeton,
        creeLe: { $gt: new Date(Date.now() - 3600 * 1000) },
      });
      if (!j || typeof mdp !== "string" || mdp.length < 6)
        return res
          .status(400)
          .render("auth", {
            mode: "reset",
            erreur: "Lien expiré ou mot de passe trop court.",
          });
      await users.updateOne(
        { _id: j.utilisateur },
        { $set: { motDePasse: await bcrypt.hash(mdp, 10) } },
      );
      await jetons.deleteOne({ _id: j._id });
      res.redirect(
        "/connexion?ok=" + encodeURIComponent("Mot de passe modifié."),
      );
    }),
  );

  app.use(proteger);
  app.get("/profil", (req, res) => res.render("profil"));
  app.post(
    "/profil",
    wrap(async (req, res) => {
      const b = req.body;
      await users.updateOne(
        { _id: req.me._id },
        {
          $set: {
            nom: str(b.nom),
            prenom: str(b.prenom),
            telephone: str(b.telephone),
            email: str(b.email).toLowerCase(),
          },
        },
      );
      retour(req, res, "/profil", "Profil mis à jour.", true);
    }),
  );

  app.post(
    "/profil/mot-de-passe",
    wrap(async (req, res) => {
      const { actuel, nouveau, confirmation } = req.body;
      if ([actuel, nouveau, confirmation].some((v) => typeof v !== "string"))
        return retour(req, res, "/profil", "Champs invalides.");
      if (nouveau.length < 6)
        return retour(
          req,
          res,
          "/profil",
          "Le nouveau mot de passe doit avoir 6 caractères minimum.",
        );
      if (nouveau !== confirmation)
        return retour(
          req,
          res,
          "/profil",
          "La confirmation ne correspond pas au nouveau mot de passe.",
        );
      const u = await users.findOne({ _id: req.me._id });
      if (!(await bcrypt.compare(actuel, u.motDePasse)))
        return retour(req, res, "/profil", "Mot de passe actuel incorrect.");
      await users.updateOne(
        { _id: u._id },
        { $set: { motDePasse: await bcrypt.hash(nouveau, 10) } },
      );
      retour(req, res, "/profil", "Mot de passe modifié.", true);
    }),
  );

  app.post(
    "/profil/supprimer",
    wrap(async (req, res) => {
      const u = await users.findOne({ _id: req.me._id });
      if (
        typeof req.body.motDePasse !== "string" ||
        !(await bcrypt.compare(req.body.motDePasse, u.motDePasse))
      )
        return retour(req, res, "/profil", "Mot de passe incorrect.");
      if (!(await R.supprimerCompte(req.me._id)))
        return retour(
          req,
          res,
          "/profil",
          "Vous êtes propriétaire d'un projet : supprimez-le d'abord.",
        );
      res.clearCookie("jeton").redirect("/inscription");
    }),
  );

  // ---------- Projets et membres ----------
  app.get(
    "/projets",
    wrap(async (req, res) =>
      res.render("projets", { projets: await R.mesProjets(req.me._id) }),
    ),
  );
  app.post(
    "/projets",
    wrap(async (req, res) => {
      const id = await R.creerProjet(req.me._id, {
        nom: str(req.body.nom),
        description: str(req.body.description),
      });
      html(req) ? res.redirect("/projets/" + id) : res.status(201).json({ id });
    }),
  );
  app.post(
    "/projets/:id/modifier",
    wrap(async (req, res) => {
      const ok = await R.modifierProjet(p(req), req.me._id, {
        nom: str(req.body.nom),
        description: str(req.body.description),
        statut: req.body.statut,
      });
      ok
        ? retour(req, res, "/projets", "Projet modifié.", true)
        : refus(req, res, "/projets");
    }),
  );
  app.post(
    "/projets/:id/supprimer",
    wrap(async (req, res) =>
      (await R.supprimerProjet(p(req), req.me._id))
        ? retour(req, res, "/projets", "Projet supprimé.", true)
        : refus(req, res, "/projets"),
    ),
  );

  app.get(
    "/projets/:id",
    wrap(async (req, res) => {
      const pr = p(req) && (await R.projetVisible(p(req), req.me._id));
      if (!pr)
        return res
          .status(403)
          .render("projets", {
            projets: await R.mesProjets(req.me._id),
            erreur: "Accès refusé.",
          });
      const [liste, resume, membres] = await Promise.all([
        tickets.find({ projet: pr._id }).sort({ estimation: 1 }).toArray(),
        D.resumeProjet(pr._id),
        users
          .find({ _id: { $in: pr.membres.map((m) => m.utilisateur) } })
          .project({ motDePasse: 0 })
          .toArray(),
      ]);
      const roles = Object.fromEntries(
        pr.membres.map((m) => [String(m.utilisateur), m.role]),
      );
      res.render("kanban", {
        pr,
        liste,
        resume,
        membres,
        role: roles[String(req.me._id)],
      });
    }),
  );
  app.get(
    "/projets/:id/membres",
    wrap(async (req, res) => {
      const pr = p(req) && (await R.projetVisible(p(req), req.me._id));
      if (!pr)
        return res
          .status(403)
          .redirect("/projets?e=" + encodeURIComponent("Accès refusé."));
      const us = await users
        .find({ _id: { $in: pr.membres.map((m) => m.utilisateur) } })
        .project({ motDePasse: 0 })
        .toArray();
      const nom = Object.fromEntries(us.map((u) => [String(u._id), u]));
      res.render("membres", {
        pr,
        nom,
        role: pr.membres.find(
          (m) => String(m.utilisateur) === String(req.me._id),
        ).role,
      });
    }),
  );
  app.post(
    "/projets/:id/membres",
    wrap(async (req, res) => {
      const back = "/projets/" + req.params.id + "/membres";
      const cible =
        typeof req.body.email === "string"
          ? await users.findOne({ email: req.body.email.toLowerCase() })
          : null;
      if (!cible)
        return retour(req, res, back, "Aucun utilisateur avec cet email.");
      (await R.ajouterMembre(p(req), req.me._id, cible._id, req.body.role))
        ? retour(req, res, back, "Membre ajouté.", true)
        : refus(req, res, back);
    }),
  );
  app.post(
    "/projets/:id/membres/:uid/retirer",
    wrap(async (req, res) => {
      const back = "/projets/" + req.params.id + "/membres";
      (await R.retirerMembre(p(req), req.me._id, p(req, "uid")))
        ? retour(req, res, back, "Membre retiré.", true)
        : refus(req, res, back);
    }),
  );

  app.post(
    "/projets/:id/membres/:uid/role",
    wrap(async (req, res) => {
      const back = "/projets/" + req.params.id + "/membres";
      (await R.changerRole(p(req), req.me._id, p(req, "uid"), req.body.role))
        ? retour(req, res, back, "Rôle modifié.", true)
        : refus(req, res, back);
    }),
  );

  // ---------- Tickets ----------
  app.post(
    "/projets/:id/tickets",
    wrap(async (req, res) => {
      const back = "/projets/" + req.params.id;
      const id = await R.creerTicket(p(req), req.me._id, {
        titre: str(req.body.titre),
        description: str(req.body.description),
        estimation: req.body.estimation,
        assignes: req.body.assignes,
      });
      id
        ? html(req)
          ? res.redirect(back)
          : res.status(201).json({ id })
        : refus(req, res, back);
    }),
  );
  app.get(
    "/tickets/:id",
    wrap(async (req, res) => {
      const t = p(req) && (await R.accesTicket(p(req), req.me._id));
      if (!t)
        return res
          .status(403)
          .redirect("/projets?e=" + encodeURIComponent("Accès refusé."));
      const pr = await db.collection("projets").findOne({ _id: t.projet });
      const ids = pr.membres.map((m) => m.utilisateur);
      const [membres, liste] = await Promise.all([
        users
          .find({ _id: { $in: ids } })
          .project({ motDePasse: 0 })
          .toArray(),
        coms
          .aggregate([
            { $match: { ticket: t._id } },
            { $sort: { creeLe: 1 } },
            {
              $lookup: {
                from: "utilisateurs",
                localField: "auteur",
                foreignField: "_id",
                as: "a",
              },
            },
            { $unwind: { path: "$a", preserveNullAndEmptyArrays: true } },
          ])
          .toArray(),
      ]);
      res.render("ticket", { t, pr, membres, liste });
    }),
  );
  const dest = (req) => "/tickets/" + req.params.id;
  app.post(
    "/tickets/:id/modifier",
    wrap(async (req, res) =>
      (await R.modifierTicket(p(req), req.me._id, {
        titre: str(req.body.titre),
        description: str(req.body.description),
        estimation: req.body.estimation,
        assignes: req.body.assignes,
      }))
        ? retour(req, res, dest(req), "Ticket modifié.", true)
        : refus(req, res, dest(req)),
    ),
  );
  app.post(
    "/tickets/:id/statut",
    wrap(async (req, res) => {
      const t = await tickets.findOne({ _id: p(req) });
      (await R.changerStatut(p(req), req.me._id, req.body.statut))
        ? res.redirect(html(req) ? "/projets/" + t.projet : dest(req))
        : refus(req, res, t ? "/projets/" + t.projet : "/projets");
    }),
  );
  app.post(
    "/tickets/:id/supprimer",
    wrap(async (req, res) => {
      const t = await tickets.findOne({ _id: p(req) });
      (await R.supprimerTicket(p(req), req.me._id))
        ? retour(req, res, "/projets/" + t.projet, "Ticket supprimé.", true)
        : refus(req, res, t ? dest(req) : "/projets");
    }),
  );
  app.post(
    "/tickets/:id/commentaires",
    wrap(async (req, res) =>
      (await R.commenter(p(req), req.me._id, str(req.body.contenu)))
        ? res.redirect(dest(req))
        : refus(req, res, dest(req)),
    ),
  );
  app.post(
    "/commentaires/:id/modifier",
    wrap(async (req, res) => {
      const c = await coms.findOne({ _id: p(req) }),
        back = c ? "/tickets/" + c.ticket : "/projets";
      (await R.modifierCommentaire(p(req), req.me._id, str(req.body.contenu)))
        ? res.redirect(back)
        : refus(req, res, back);
    }),
  );
  app.post(
    "/commentaires/:id/supprimer",
    wrap(async (req, res) => {
      const c = await coms.findOne({ _id: p(req) }),
        tid = await R.supprimerCommentaire(p(req), req.me._id);
      tid
        ? res.redirect("/tickets/" + tid)
        : refus(req, res, c ? "/tickets/" + c.ticket : "/projets");
    }),
  );

  // ---------- Mes tickets, tableau de bord, recherche ----------
  const mesPids = async (u) => (await R.mesProjets(u)).map((x) => x._id);
  app.get(
    "/mes-tickets",
    wrap(async (req, res) => {
      const liste = await tickets
        .aggregate([
          { $match: { assignes: req.me._id, statut: { $ne: "Terminé" } } },
          { $sort: { estimation: 1 } },
          {
            $lookup: {
              from: "projets",
              localField: "projet",
              foreignField: "_id",
              as: "p",
            },
          },
          { $unwind: "$p" },
        ])
        .toArray();
      res.render("mes-tickets", { liste, now: new Date() });
    }),
  );
  app.get(
    "/tableau",
    wrap(async (req, res) => {
      const pids = await mesPids(req.me._id);
      const [parStatut, enRetard, charge, top, avancement] = await Promise.all([
        D.parStatut(pids),
        D.enRetard(pids),
        D.charge(pids),
        D.plusCommentes(pids),
        D.avancement(pids),
      ]);
      res.render("tableau", { parStatut, enRetard, charge, top, avancement });
    }),
  );
  app.get(
    "/recherche",
    wrap(async (req, res) => {
      const q = str(req.query.q),
        pids = await mesPids(req.me._id);
      let liste = [];
      if (q) {
        // 1) index texte (mots entiers, racines françaises) ; 2) repli sur les mots partiels : « sauve » trouve « sauvegarder »
        try {
          liste = await tickets
            .find(
              { projet: { $in: pids }, $text: { $search: q } },
              { projection: { score: { $meta: "textScore" } } },
            )
            .sort({ score: { $meta: "textScore" } })
            .limit(50)
            .toArray();
        } catch (_) {}
        if (!liste.length) {
          const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
          liste = await tickets
            .find({
              projet: { $in: pids },
              $or: [{ titre: rx }, { description: rx }],
            })
            .limit(50)
            .toArray();
        }
      }
      res.render("recherche", { q, liste });
    }),
  );

  app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  });
  app.listen(process.env.PORT || 3000, () =>
    console.log("http://localhost:" + (process.env.PORT || 3000)),
  );
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
