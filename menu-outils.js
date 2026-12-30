// ===== MENU « OUTILS » DE LA BARRE DU HAUT (ordinateur) =====
// Le lien « Outils » mène à /outils/. Au survol ou au clavier, la liste des 4 outils s’ouvre ;
// Échap la referme (et rend le focus au lien s’il était dans la liste).
// aria-expanded et aria-controls ne sont posés que sur ordinateur (le menu n’existe pas sur mobile).
(function () {
    const nav = document.querySelector('.nav-outils');
    if (!nav) return;
    const lien = nav.querySelector('.nav-outils-lien');
    const menu = nav.querySelector('.nav-outils-menu');
    if (!lien || !menu) return;
    const bureau = window.matchMedia('(min-width: 1101px)');
    const ouvert = () => getComputedStyle(menu).display !== 'none';
    const maj = () => { if (bureau.matches) lien.setAttribute('aria-expanded', String(ouvert())); };
    const reprendre = () => { nav.classList.remove('nav-outils-ferme'); maj(); };
    nav.addEventListener('pointerenter', reprendre);
    nav.addEventListener('focusin', (e) => {
        if (!nav.contains(e.relatedTarget)) reprendre();
        else maj();
    });
    nav.addEventListener('pointerleave', maj);
    nav.addEventListener('focusout', (e) => {
        if (nav.contains(e.relatedTarget)) return;
        window.setTimeout(() => { nav.classList.remove('nav-outils-ferme'); maj(); }, 0);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !ouvert()) return;
        const dansListe = menu.contains(document.activeElement);
        nav.classList.add('nav-outils-ferme');
        if (dansListe) lien.focus();
        maj();
    });
    const reglerAria = () => {
        if (bureau.matches) {
            lien.setAttribute('aria-controls', 'nav-outils-menu');
            maj();
        } else {
            lien.removeAttribute('aria-expanded');
            lien.removeAttribute('aria-controls');
        }
    };
    if (bureau.addEventListener) bureau.addEventListener('change', reglerAria);
    else bureau.addListener(reglerAria);
    reglerAria();
})();
