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

// Sièges SEC : un clic ouvre la fiche du député ; l'avatar est repris de la carte du membre
document.querySelectorAll('.seat').forEach(seat => {
    const nom = seat.dataset.name;
    const carte = [...document.querySelectorAll('.membre-mini')]
        .find(c => c.querySelector('h4') && c.querySelector('h4').textContent.trim() === nom);
    seat.addEventListener('click', () => { if (carte) carte.click(); });
    const photo = carte && carte.querySelector('img');
    const src = photo && photo.getAttribute('src');
    if (src) {
        const img = new Image();
        img.alt = '';
        img.decoding = 'async';
        img.onload = () => {
            const zone = seat.querySelector('.seat-pic');
            // La photo de profil du compte (comptes.js) peut déjà avoir remplacé l'image Discord.
            if (zone && !zone.querySelector('img')) zone.append(img);
        };
        img.src = src;
    }
});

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
