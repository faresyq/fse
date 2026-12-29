// ===== ANIMATIONS : bouton Animations, barre de progression, retour en haut, sièges SEC (accueil + page /agenda/) =====
// Dépend de hiver-neige.js (startSnow / stopSnow) chargé avant ce fichier.
(function () {
// Animations : activées par défaut, désactivables avec le bouton
const racine = document.documentElement;
let reduit = false;
try { reduit = localStorage.getItem('motion') === 'reduced'; } catch (e) {}

const neigeOriginale = (typeof startSnow === 'function') ? startSnow : null;
if (neigeOriginale) startSnow = function () { if (!reduit) neigeOriginale(); };

const bouton = document.createElement('button');
bouton.id = 'motion-toggle';
bouton.type = 'button';
// Même bouton dans le menu mobile (tiroir)
let boutonMobile = null;
const optionsMenu = document.querySelector('.mobile-menu-options');
if (optionsMenu) {
    const titre = document.createElement('span');
    titre.className = 'mtp-label';
    titre.textContent = 'Animations';
    boutonMobile = document.createElement('button');
    boutonMobile.type = 'button';
    boutonMobile.className = 'mtp-btn';
    boutonMobile.style.width = '100%';
    optionsMenu.append(titre, boutonMobile);
}
function appliquer() {
    racine.classList.toggle('motion-reduced', reduit);
    bouton.setAttribute('aria-pressed', String(reduit));
    bouton.innerHTML = '<span aria-hidden="true">' + (reduit ? '⏸' : '✨') + '</span><span class="mt-word">Animations</span><span class="mt-state">' + (reduit ? 'NON' : 'OUI') + '</span>';
    const txt = reduit ? 'Animations désactivées : cliquer pour les réactiver' : 'Animations activées : cliquer pour les désactiver';
    bouton.setAttribute('aria-label', txt);
    bouton.title = txt;
    if (boutonMobile) {
        boutonMobile.textContent = (reduit ? '⏸ Animations : NON' : '✨ Animations : OUI');
        boutonMobile.classList.toggle('active', !reduit);
        boutonMobile.setAttribute('aria-pressed', String(reduit));
        boutonMobile.setAttribute('aria-label', txt);
    }
    if (reduit && typeof stopSnow === 'function') stopSnow();
    if (!reduit && neigeOriginale && racine.getAttribute('data-theme') === 'winter') neigeOriginale();
}
function basculer() {
    reduit = !reduit;
    try { localStorage.setItem('motion', reduit ? 'reduced' : 'full'); } catch (e) {}
    appliquer();
}
bouton.addEventListener('click', basculer);
if (boutonMobile) boutonMobile.addEventListener('click', basculer);
// Ordinateur : dans la zone d'actions. Mobile : directement dans la barre (la zone d'actions y est masquée).
const actions = document.querySelector('.nav-right-actions');
const menuBtn = document.getElementById('menuToggle');
const mobile = window.matchMedia('(max-width: 1100px)');
function placer() {
    if (mobile.matches && menuBtn && menuBtn.parentNode) {
        bouton.classList.add('en-barre');
        menuBtn.parentNode.insertBefore(bouton, menuBtn);
    } else if (actions) {
        bouton.classList.remove('en-barre');
        actions.prepend(bouton);
    }
}
placer();
if (mobile.addEventListener) mobile.addEventListener('change', placer);
appliquer();

const barre = document.createElement('div');
barre.id = 'scroll-progress';
barre.setAttribute('aria-hidden', 'true');
const haut = document.createElement('button');
haut.id = 'back-to-top';
haut.type = 'button';
haut.textContent = '↑';
haut.setAttribute('aria-label', 'Retour en haut');
haut.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' }));
document.body.append(barre, haut);

let attente = false;
function maj() {
    attente = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    barre.style.width = (max > 0 ? Math.min(100, y / max * 100) : 0) + '%';
    haut.classList.toggle('visible', y > 600);
}
window.addEventListener('scroll', () => { if (!attente) { attente = true; requestAnimationFrame(maj); } }, { passive: true });
window.addEventListener('resize', maj);
maj();

// Sièges SEC : un clic ouvre la fiche du député ; l'avatar est repris de la carte du membre.
// La carte est relue à chaque clic (jamais gardée en mémoire) : comptes.js remplace les cartes de
// « Nos membres » après le chargement des comptes, avec la photo et la bio reliées au compte.
function carteDuSiege(nom) {
    const cartes = [...document.querySelectorAll('.membre-mini')];
    return cartes.find(c => String(c.getAttribute('data-fiche') || '').trim() === nom)
        || cartes.find(c => c.querySelector('h4') && c.querySelector('h4').textContent.trim() === nom)
        || null;
}
function montrerPhotoSiege(seat, src) {
    const zone = seat.querySelector('.seat-pic');
    if (!zone || !src) return;
    const actuelle = zone.querySelector('img');
    // La photo de profil du compte (comptes.js) peut déjà avoir remplacé l'image Discord.
    if (actuelle && actuelle.getAttribute('src') === src) return;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.onload = () => {
        // Une photo plus récente (compte relié) est peut-être arrivée entre-temps.
        const deja = zone.querySelector('img');
        if (!deja || deja.getAttribute('src') !== src) {
            zone.textContent = '';
            zone.append(img);
        }
    };
    img.src = src;
}
function majPhotoSiege(seat) {
    const carte = carteDuSiege(seat.dataset.name);
    const photo = carte && carte.querySelector('.avatar img');
    montrerPhotoSiege(seat, photo && photo.getAttribute('src'));
}
const sieges = [...document.querySelectorAll('.seat')];
sieges.forEach(seat => {
    const nom = seat.dataset.name;
    // Carte statique de la page : sert de repli si la fiche n'existe plus dans « Nos membres ».
    const carteInitiale = carteDuSiege(nom);
    seat.addEventListener('click', () => {
        const carte = carteDuSiege(nom) || carteInitiale;
        if (carte) carte.click();
    });
    majPhotoSiege(seat);
});
// comptes.js réécrit la grille « Nos membres » (fiches officielles, puis photo du compte relié,
// avec retour éventuel à la photo d'origine) : les photos des sièges suivent ces changements.
const grilleMembres = document.querySelector('#membres .membres-grid');
if (sieges.length && grilleMembres) {
    new MutationObserver(() => sieges.forEach(majPhotoSiege)).observe(grilleMembres, { childList: true, subtree: true });
}

// Barre d'onglets (mobile) : le bouton « Menu » ouvre le menu, comme le bouton hamburger.
const ongletMenu = document.getElementById('app-menu-btn');
const navLinksMobile = document.getElementById('navLinks');
if (ongletMenu) {
    ongletMenu.addEventListener('click', () => { if (menuBtn) menuBtn.click(); });
    if (navLinksMobile) {
        // Une seule source de vérité : la classe « active » du menu (hamburger, onglet Menu ou choix d'un thème).
        const majMenu = () => ongletMenu.setAttribute('aria-expanded', String(navLinksMobile.classList.contains('active')));
        new MutationObserver(majMenu).observe(navLinksMobile, { attributes: true, attributeFilter: ['class'] });
        majMenu();
    }
}

// Barre d'onglets (mobile) : point vert sur l'onglet « Compte » quand un compte est connecté.
const ongletCompte = document.getElementById('app-tab-compte');
const lienCompteBarre = document.getElementById('lienCompteBarre');
if (ongletCompte && lienCompteBarre) {
    const majCompte = () => ongletCompte.classList.toggle('connecte', lienCompteBarre.classList.contains('connecte'));
    new MutationObserver(majCompte).observe(lienCompteBarre, { attributes: true, attributeFilter: ['class'] });
    majCompte();
}
})();
