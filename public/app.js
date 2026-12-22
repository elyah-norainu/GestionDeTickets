// Bouton « œil » sur tous les champs mot de passe
const svg = (d) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const OEIL = svg(
  "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
);
const BARRE = svg(
  "M17.9 17.9A10 10 0 0112 19C6 19 2 12 2 12a18 18 0 014.1-5M9.9 5.2A9 9 0 0112 5c6 0 10 7 10 7a18 18 0 01-2.2 3.2M1 1l22 22",
);
document.querySelectorAll("input[type=password]").forEach((champ) => {
  const boite = document.createElement("div");
  boite.className = "pw";
  champ.parentNode.insertBefore(boite, champ);
  boite.appendChild(champ);
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = "eye";
  bouton.innerHTML = OEIL;
  bouton.setAttribute("aria-label", "Afficher le mot de passe");
  bouton.onclick = () => {
    const cache = champ.type === "password";
    champ.type = cache ? "text" : "password";
    bouton.innerHTML = cache ? BARRE : OEIL;
    bouton.setAttribute(
      "aria-label",
      cache ? "Masquer le mot de passe" : "Afficher le mot de passe",
    );
  };
  boite.appendChild(bouton);
});
