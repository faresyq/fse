// ===== APPLICATION INSTALLABLE, HORS LIGNE ET ÉCRAN D’ACCUEIL =====
// 1. Enregistre le service worker (/sw.js) : le site fonctionne sans connexion et le navigateur
//    propose de l’installer comme application.
// 2. Sur téléphone (écrans ≤ 900 px), affiche une invite pour ajouter le site à l’écran
//    d’accueil, avec les étapes adaptées à l’iPhone/iPad ou à Android. L’invite ne s’affiche
//    pas si le site est déjà installé ; « Plus tard » la cache 7 jours et « Ne plus afficher »
//    la masque définitivement (choix gardé dans le stockage local du navigateur).
//    La première visite est réservée à la visite guidée (tutoriel.js) : l’invite attend la visite suivante.
// Pour une nouvelle version : changer VERSION dans sw.js, passer les ?v= des pages à la nouvelle
// valeur, mettre à jour la liste A_METTRE_EN_CACHE et augmenter les ?v= ci-dessous.
(function () {
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js?v=52', { updateViaCache: 'none' }).catch(function () {});
        });
    }

    // ----- Invite « Ajouter à l’écran d’accueil » (téléphone uniquement) -----
    const mobile = window.matchMedia('(max-width: 900px)');
    const CLE = 'fse_ecran_accueil'; // 'jamais' ou date (ms) du dernier report
    const REPORT_MS = 7 * 24 * 60 * 60 * 1000;
    const DELAI_MS = 1600;
    const ua = navigator.userAgent || '';
    const estIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const estAndroid = /Android/i.test(ua);

    const ICONE_TELEPHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 16.5v-8"/><path d="m9 11.5 3-3 3 3"/><path d="M10.5 19h3"/></svg>';
    const ICONE_FERMER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    const ICONE_PARTAGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m8 7 4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>';
    const ICONE_INSTALLER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

    const INFOS = estIOS ? {
        plateforme: 'Sur iPhone et iPad',
        etapes: [
            { texte: 'Ouvre cette page dans Safari.' },
            { texte: 'Touche le bouton Partager (le carré avec une flèche vers le haut).', icone: ICONE_PARTAGE },
            { texte: 'Fais défiler le menu et touche « Sur l’écran d’accueil ».' },
            { texte: 'Touche « Ajouter » en haut à droite.' }
        ],
        astuce: 'Le bouton Partager est en bas sur iPhone et en haut à droite sur iPad.'
    } : estAndroid ? {
        plateforme: 'Sur Android',
        etapes: [
            { texte: 'Touche le bouton de menu en haut à droite du navigateur (trois points).' },
            { texte: 'Touche « Installer l’application » ou « Ajouter à l’écran d’accueil ».' },
            { texte: 'Touche « Installer » ou « Ajouter ».' }
        ],
        astuce: 'Dans Firefox ou un autre navigateur, cherche « Ajouter à l’écran d’accueil » dans son menu.'
    } : {
        plateforme: 'Sur ton téléphone',
        etapes: [
            { texte: 'Ouvre le menu de ton navigateur (souvent trois points en haut à droite).' },
            { texte: 'Cherche « Ajouter à l’écran d’accueil » ou « Installer l’application ».' },
            { texte: 'Touche « Ajouter » ou « Installer ».' }
        ],
        astuce: 'Sur iPhone, passe par Safari et le bouton Partager.'
    };

    let inviteNative = null; // événement beforeinstallprompt (Android, Chrome et assimilés)
    let fond = null, boite = null, boutonInstaller = null;
    let dernierFocus = null;
    let ouverte = false;
    let minuteur = null;

    function estInstallee() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true ||
            document.referrer.indexOf('android-app://') === 0;
    }

    function lireChoix() {
        try { return window.localStorage.getItem(CLE); } catch (e) { return null; }
    }

    function ecrireChoix(valeur) {
        try { window.localStorage.setItem(CLE, valeur); } catch (e) {}
    }

    function reportEnCours() {
        const choix = lireChoix();
        if (choix === 'jamais') return true;
        const date = parseInt(choix, 10);
        return Number.isFinite(date) && Date.now() - date < REPORT_MS;
    }

    // Première visite : la visite guidée (tutoriel.js) passe d’abord ; l’invite s’affiche à la visite suivante.
    // Si le stockage local refuse l’écriture (navigation privée), la visite guidée ne tourne pas : l’invite reste possible.
    function tutorielEnAttente() {
        try {
            window.localStorage.setItem('__fse_essai__', '1');
            window.localStorage.removeItem('__fse_essai__');
            return window.localStorage.getItem('fse_tutoriel_vu') !== '1';
        } catch (e) { return false; }
    }

    function eligible() {
        return mobile.matches && !estInstallee() && !reportEnCours() && window.location.pathname !== '/hors-ligne.html'
            && !tutorielEnAttente() && !document.body.classList.contains('tutoriel-ouvert');
    }

    function doitAfficher() {
        return eligible() && !ouverte;
    }

    function creer(tag, classe, texte) {
        const noeud = document.createElement(tag);
        if (classe) noeud.className = classe;
        if (texte !== undefined) noeud.textContent = texte;
        return noeud;
    }

    function construire() {
        if (fond) return;
        fond = creer('div', 'install-fond');
        fond.id = 'install-fond';
        fond.hidden = true;

        boite = creer('div', 'install-boite');
        boite.id = 'install-boite';
        boite.setAttribute('role', 'dialog');
        boite.setAttribute('aria-modal', 'true');
        boite.setAttribute('aria-labelledby', 'install-titre');
        boite.setAttribute('aria-describedby', 'install-texte');
        boite.tabIndex = -1;

        const fermer = creer('button', 'install-fermer');
        fermer.type = 'button';
        fermer.id = 'install-fermer';
        fermer.setAttribute('aria-label', 'Fermer');
        fermer.innerHTML = ICONE_FERMER;
        fermer.addEventListener('click', plusTard);

        const tete = creer('div', 'install-tete');
        const ico = creer('span', 'install-ico');
        ico.setAttribute('aria-hidden', 'true');
        ico.innerHTML = ICONE_TELEPHONE;
        const titres = creer('div', 'install-titres');
        const titre = creer('h2', 'install-titre', 'Ajoute FSE à ton écran d’accueil');
        titre.id = 'install-titre';
        const texte = creer('p', 'install-texte', 'Retrouve le site en un geste, comme une application.');
        texte.id = 'install-texte';
        titres.append(titre, texte);
        tete.append(ico, titres);

        const corps = creer('div', 'install-corps');
        corps.append(creer('p', 'install-plateforme', INFOS.plateforme));
        const liste = creer('ol', 'install-etapes');
        liste.setAttribute('role', 'list');
        INFOS.etapes.forEach(function (etape, index) {
            const li = creer('li', 'install-etape');
            const txt = creer('span', 'install-etape-txt', etape.texte);
            if (etape.icone) {
                const icoEtape = creer('span', 'install-etape-ico');
                icoEtape.setAttribute('aria-hidden', 'true');
                icoEtape.innerHTML = etape.icone;
                txt.append(' ', icoEtape);
            }
            const num = creer('span', 'install-num', String(index + 1));
            num.setAttribute('aria-hidden', 'true');
            li.append(num, txt);
            liste.append(li);
        });
        corps.append(liste);
        if (INFOS.astuce) corps.append(creer('p', 'install-astuce', INFOS.astuce));

        boutonInstaller = creer('button', 'install-btn install-btn-primaire');
        boutonInstaller.type = 'button';
        boutonInstaller.id = 'install-installer';
        boutonInstaller.hidden = true;
        boutonInstaller.innerHTML = ICONE_INSTALLER + '<span>Installer l’application</span>';
        boutonInstaller.addEventListener('click', installer);

        const actions = creer('div', 'install-actions');
        const btnPlusTard = creer('button', 'install-btn install-btn-secondaire', 'Plus tard');
        btnPlusTard.type = 'button';
        btnPlusTard.id = 'install-plus-tard';
        btnPlusTard.addEventListener('click', plusTard);
        const btnJamais = creer('button', 'install-btn-lien', 'Ne plus afficher');
        btnJamais.type = 'button';
        btnJamais.id = 'install-jamais';
        btnJamais.addEventListener('click', nePlusAfficher);
        actions.append(btnPlusTard, btnJamais);

        boite.append(fermer, tete, corps, boutonInstaller, actions);
        fond.append(boite);
        fond.addEventListener('click', function (e) { if (e.target === fond) plusTard(); });
        document.body.append(fond);
        document.addEventListener('keydown', surTouche);
    }

    function majBoutonInstaller() {
        if (boutonInstaller) boutonInstaller.hidden = !inviteNative;
    }

    function ouvrir() {
        if (ouverte || !doitAfficher()) return;
        construire();
        majBoutonInstaller();
        dernierFocus = document.activeElement;
        fond.hidden = false;
        ouverte = true;
        document.body.classList.add('install-ouverte');
        boite.focus({ preventScroll: true });
    }

    function fermer() {
        if (!ouverte || !fond) return;
        fond.hidden = true;
        ouverte = false;
        document.body.classList.remove('install-ouverte');
        const aRendre = dernierFocus;
        dernierFocus = null;
        if (aRendre && typeof aRendre.focus === 'function' && document.contains(aRendre)) aRendre.focus({ preventScroll: true });
    }

    function plusTard() {
        if (!ouverte) return;
        ecrireChoix(String(Date.now()));
        fermer();
    }

    function nePlusAfficher() {
        ecrireChoix('jamais');
        fermer();
    }

    async function installer() {
        if (!inviteNative) return;
        const evenement = inviteNative;
        inviteNative = null;
        majBoutonInstaller();
        if (ouverte && !boite.contains(document.activeElement)) boite.focus({ preventScroll: true });
        try {
            evenement.prompt();
            const choix = await evenement.userChoice;
            if (choix && choix.outcome === 'accepted') {
                ecrireChoix('jamais');
                fermer();
            }
        } catch (e) {}
    }

    function surTouche(e) {
        if (!ouverte || !boite) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            plusTard();
            return;
        }
        if (e.key !== 'Tab') return;
        const focusables = Array.from(boite.querySelectorAll('button:not([hidden]), [href], input:not([hidden]), select, textarea, [tabindex]:not([tabindex="-1"])'))
            .filter(function (n) { return !n.disabled && n.getClientRects().length > 0; });
        if (!focusables.length) { e.preventDefault(); boite.focus(); return; }
        const premier = focusables[0];
        const dernier = focusables[focusables.length - 1];
        const actif = document.activeElement;
        if (e.shiftKey) {
            if (actif === premier || actif === boite) { e.preventDefault(); dernier.focus(); }
        } else if (actif === dernier) {
            e.preventDefault(); premier.focus();
        }
    }

    function planifier() {
        if (minuteur || !doitAfficher()) return;
        minuteur = window.setTimeout(function () {
            minuteur = null;
            if (!doitAfficher()) return;
            if (document.body.classList.contains('menu-open')) { planifier(); return; }
            ouvrir();
        }, DELAI_MS);
    }

    window.addEventListener('beforeinstallprompt', function (e) {
        if (!eligible()) return;
        e.preventDefault();
        inviteNative = e;
        majBoutonInstaller();
    });
    window.addEventListener('appinstalled', function () {
        inviteNative = null;
        ecrireChoix('jamais');
        fermer();
    });

    function surChangementMobile() {
        if (ouverte && !mobile.matches) fermer();
        else if (!ouverte && mobile.matches) planifier();
    }
    if (typeof mobile.addEventListener === 'function') mobile.addEventListener('change', surChangementMobile);
    else if (typeof mobile.addListener === 'function') mobile.addListener(surChangementMobile);

    if (document.readyState === 'complete') planifier();
    else window.addEventListener('load', planifier, { once: true });
})();
