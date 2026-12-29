// ===== VISITE GUIDÉE DE LA PREMIÈRE VISITE =====
// La première fois qu’une personne arrive sur le site, une courte visite guidée lui montre
// les boutons utiles : le menu, l’agenda, les sondages, le bouton « Mon compte » pour se connecter,
// puis la cloche et les notifications sur le téléphone. Chaque étape éclaire l’élément concerné
// (ou affiche une carte au centre s’il n’y en a pas).
// Une seule fois : le choix est gardé dans le stockage local du navigateur (clé « fse_tutoriel_vu »).
// « Passer la visite », la croix, Échap ou « Terminer » ferment la visite définitivement.
// Le bouton « Revoir la visite guidée » du pied de page (attribut data-revoir-visite) la relance
// à la demande, même si elle a déjà été vue. Si le stockage local est indisponible
// (navigation privée stricte), la visite ne se lance pas toute seule : seul ce bouton la lance.
(function () {
    const CLE = 'fse_tutoriel_vu';
    const DELAI_MS = 1200;

    function vu() {
        try { return window.localStorage.getItem(CLE) === '1'; } catch (e) { return true; }
    }
    function stockageOk() {
        try {
            window.localStorage.setItem('__fse_essai__', '1');
            window.localStorage.removeItem('__fse_essai__');
            return true;
        } catch (e) { return false; }
    }
    function marquerVu() {
        try { window.localStorage.setItem(CLE, '1'); } catch (e) {}
    }

    const mobile = window.matchMedia('(max-width: 1100px)');

    function estVisible(el) {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden';
    }
    // Premier élément visible parmi une liste de sélecteurs (le premier qui existe et s’affiche).
    function premierVisible(selecteurs) {
        for (let i = 0; i < selecteurs.length; i++) {
            const el = document.querySelector(selecteurs[i]);
            if (estVisible(el)) return el;
        }
        return null;
    }

    // Étapes de la visite, adaptées à la page et à la taille de l’écran.
    // « cible » renvoie l’élément à éclairer (ou null pour une carte au centre).
    // « bouton » est le texte du bouton principal ; « action » (facultative) le remplace à la dernière étape.
    function construireEtapes() {
        const chemin = window.location.pathname;
        const surAccueil = chemin === '/' || chemin === '/index.html';
        const surCompte = chemin === '/compte/' || chemin === '/compte/index.html';
        const petit = mobile.matches;
        // Téléphone (≤ 900 px) : le site a une barre d’onglets fixe en bas (Accueil, Agenda, Votes, Membres, Compte, Menu).
        const barreBas = estVisible(document.querySelector('.app-tabbar'));
        const liste = [];

        liste.push({
            titre: 'Bienvenue sur le site de la FSE !',
            texte: 'En quelques étapes, découvre comment utiliser le site : te connecter, suivre l’agenda, voter aux sondages et recevoir les notifications.',
            cible: function () { return null; },
            bouton: 'Commencer'
        });

        if (barreBas) {
            liste.push({
                titre: 'Tout le site dans le menu',
                texte: 'La barre du bas mène à l’essentiel : Accueil, Agenda, Votes, Membres, Compte et le bouton Menu. Le bouton Menu ouvre aussi le Parti, le Bureau, l’Assemblée & SEC, les Textes, les Sondages, le Manifeste, la FAQ et la Presse.',
                cible: function () { return premierVisible(['.app-tabbar']); },
                bouton: 'Suivant'
            });
        } else {
            liste.push({
                titre: 'Tout le site dans le menu',
                texte: petit
                    ? 'Touche le bouton Menu (les trois traits, en haut à droite) : tu y trouves le Parti, le Bureau, l’Assemblée & SEC, les Textes, l’Agenda, les Sondages, le Manifeste, la FAQ, les Membres et la Presse.'
                    : 'La barre du haut mène à chaque partie du site : Parti, Bureau, Assemblée & SEC, Textes, Agenda, Sondages, Manifeste, FAQ, Membres et Presse.',
                cible: function () { return premierVisible(petit ? ['#menuToggle'] : ['#navLinks']); },
                bouton: 'Suivant'
            });
        }

        if (surAccueil) {
            liste.push({
                titre: 'L’agenda des événements',
                texte: barreBas
                    ? 'Touche « Agenda » dans la barre du bas : retrouve les séances et les temps forts. Sur chaque événement, réponds « Je participe », « Peut-être » ou « Absent » : le site te rappelle l’événement la veille au soir et le matin même.'
                    : 'Retrouve ici les séances et les temps forts. Sur chaque événement, réponds « Je participe », « Peut-être » ou « Absent » : le site te rappelle l’événement la veille au soir et le matin même.',
                cible: function () {
                    return barreBas
                        ? premierVisible(['.app-tabbar a[href="/agenda/"]', '#agenda .section-header'])
                        : premierVisible(['#agenda .section-header', '#agenda']);
                },
                bouton: 'Suivant'
            });
            liste.push({
                titre: 'Les sondages internes',
                texte: barreBas
                    ? 'Touche « Menu » dans la barre du bas, puis « Sondages » : tu peux voter sur les textes et les questions du groupe. Une voix par personne, modifiable tant que le sondage est ouvert.'
                    : petit
                        ? 'Touche Menu en haut, puis « Sondages » : tu peux voter sur les textes et les questions du groupe. Une voix par personne, modifiable tant que le sondage est ouvert.'
                        : 'Le lien « Sondages » ouvre les votes en cours : tu peux voter sur les textes et les questions du groupe. Une voix par personne, modifiable tant que le sondage est ouvert.',
                cible: function () {
                    return premierVisible(barreBas ? ['#app-menu-btn', '#menuToggle'] : petit ? ['#menuToggle'] : ['#navLinks a[href="/sondages/"]']);
                },
                bouton: 'Suivant'
            });
        }

        if (surCompte && premierVisible(['#compte-connecte'])) {
            liste.push({
                titre: 'Ton compte',
                texte: 'Cette page rassemble ton profil, ton adresse e-mail, ton mot de passe, les notifications sur ton téléphone et tes idées.',
                cible: function () { return premierVisible(['#compte-connecte .compte-entete', '#compte-connecte']); },
                bouton: 'Suivant'
            });
        } else if (surCompte) {
            liste.push({
                titre: 'Se connecter',
                texte: 'Touche « Se connecter avec Discord » (ton compte est relié à ta fiche de membre), ou entre ton adresse e-mail et ton mot de passe. Pas encore de compte ? Le formulaire « Créer un compte » est juste en dessous.',
                cible: function () { return premierVisible(['#btn-discord', '#form-connexion', '#compte-auth']); },
                bouton: 'Suivant'
            });
        } else if (barreBas) {
            liste.push({
                titre: 'Se connecter : l’onglet « Compte »',
                texte: 'Touche « Compte » dans la barre du bas. Sur la page qui s’ouvre, touche « Se connecter avec Discord », ou entre ton adresse e-mail et ton mot de passe. Avec un compte, tu votes aux sondages, tu réponds à l’agenda, tu proposes des idées et tu reçois les notifications.',
                cible: function () { return premierVisible(['.app-tabbar a[href="/compte/"]', '#app-tab-compte', '.compte-nav-barre', '#lienCompte']); },
                bouton: 'Suivant'
            });
        } else {
            liste.push({
                titre: 'Se connecter : le bouton « Mon compte »',
                texte: 'Touche « Mon compte » en haut à droite. Sur la page qui s’ouvre, touche « Se connecter avec Discord », ou entre ton adresse e-mail et ton mot de passe. Avec un compte, tu votes aux sondages, tu réponds à l’agenda, tu proposes des idées et tu reçois les notifications.',
                cible: function () { return premierVisible(['#lienCompte', '#lienCompteBarre', '.compte-nav-barre', '.nav-right-actions .compte-nav']); },
                bouton: 'Suivant'
            });
        }

        liste.push({
            titre: 'Une fois connecté',
            texte: 'La cloche en bas à droite rassemble tes notifications. Dans « Mon compte », tu peux activer les notifications sur ton téléphone et choisir les types que tu veux recevoir (annonces, sondages, agenda…).',
            cible: function () { return null; },
            bouton: surCompte ? 'Terminer' : 'Ouvrir « Mon compte »',
            action: surCompte ? null : function () { marquerVu(); window.location.href = '/compte/'; }
        });

        return liste;
    }

    let etapes = [];
    let index = 0;
    let etaitMobile = null;
    let etaitBarreBas = null;
    let fond = null, anneau = null, boite = null, compteur = null, points = null,
        titreEl = null, texteEl = null, btnPrincipal = null, btnSecondaire = null, btnPasser = null;
    let dernierFocus = null, ouverte = false, minuteur = null, minuteurRedim = null, minuteurPlace = null, rAFPlace = null;

    function creer(tag, classe) {
        const n = document.createElement(tag);
        if (classe) n.className = classe;
        return n;
    }

    function construire() {
        if (fond) return;
        fond = creer('div', 'tuto-fond');
        fond.id = 'tuto-fond';
        fond.hidden = true;

        // Anneau autour de l’élément à montrer : son ombre assombrit tout le reste de l’écran.
        anneau = creer('div', 'tuto-cible');
        anneau.id = 'tuto-cible';
        anneau.hidden = true;
        anneau.setAttribute('aria-hidden', 'true');

        boite = creer('div', 'tuto-boite');
        boite.id = 'tuto-boite';
        boite.setAttribute('role', 'dialog');
        boite.setAttribute('aria-modal', 'true');
        boite.setAttribute('aria-labelledby', 'tuto-titre');
        boite.setAttribute('aria-describedby', 'tuto-texte');
        boite.tabIndex = -1;

        const fermer = creer('button', 'tuto-fermer');
        fermer.type = 'button';
        fermer.id = 'tuto-fermer';
        fermer.setAttribute('aria-label', 'Fermer la visite');
        fermer.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        fermer.addEventListener('click', fermerDefinitivement);

        compteur = creer('p', 'tuto-compteur');
        compteur.id = 'tuto-compteur';

        points = creer('div', 'tuto-points');
        points.setAttribute('aria-hidden', 'true');

        titreEl = creer('h2', 'tuto-titre');
        titreEl.id = 'tuto-titre';

        texteEl = creer('p', 'tuto-texte');
        texteEl.id = 'tuto-texte';

        const actions = creer('div', 'tuto-actions');
        btnPrincipal = creer('button', 'tuto-btn tuto-btn-primaire');
        btnPrincipal.type = 'button';
        btnPrincipal.id = 'tuto-principal';
        btnPrincipal.addEventListener('click', surPrincipal);

        const secondaires = creer('div', 'tuto-actions-sec');
        btnSecondaire = creer('button', 'tuto-btn tuto-btn-secondaire');
        btnSecondaire.type = 'button';
        btnSecondaire.id = 'tuto-secondaire';
        btnSecondaire.addEventListener('click', surSecondaire);

        btnPasser = creer('button', 'tuto-lien');
        btnPasser.type = 'button';
        btnPasser.id = 'tuto-passer';
        btnPasser.textContent = 'Passer la visite';
        btnPasser.addEventListener('click', fermerDefinitivement);

        secondaires.append(btnSecondaire, btnPasser);
        actions.append(btnPrincipal, secondaires);
        boite.append(fermer, compteur, points, titreEl, texteEl, actions);
        fond.append(anneau, boite);
        fond.addEventListener('click', surFond);
        document.body.append(fond);

        document.addEventListener('keydown', surTouche);
        window.addEventListener('resize', surRedimensionnement);
        window.addEventListener('scroll', surDefilement, { passive: true });
    }

    function cibleDeLEtape() {
        const e = etapes[index];
        if (!e || typeof e.cible !== 'function') return null;
        const c = e.cible();
        return c && estVisible(c) ? c : null;
    }

    // Si la cible est une section qui n’apparaît qu’au défilement (classe « reveal »), on l’affiche tout de suite.
    function reveler(c) {
        if (!c || !c.classList.contains('reveal') || c.classList.contains('active')) return;
        const avant = c.style.transition;
        c.style.transition = 'none';
        c.classList.add('active');
        void c.offsetWidth;
        window.requestAnimationFrame(function () { c.style.transition = avant; });
    }

    // Carte au centre de l’écran, sans anneau (écran assombri par le voile).
    function placerAuCentre(vw, vh, marge) {
        fond.classList.add('tuto-fond--voile');
        anneau.hidden = true;
        const w = Math.min(420, vw - 2 * marge);
        boite.style.width = w + 'px';
        boite.style.left = Math.round((vw - w) / 2) + 'px';
        const h = boite.offsetHeight;
        boite.style.top = Math.round(Math.max(marge, Math.min((vh - h) / 2, vh - h - marge))) + 'px';
    }

    // Place l’anneau sur la cible et la carte sous (ou au-dessus) d’elle ;
    // sans cible (ou si la cible n’est pas à l’écran), la carte est au centre.
    function placer() {
        if (!ouverte || !boite) return;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const marge = 12;
        const c = cibleDeLEtape();
        const rc = c ? c.getBoundingClientRect() : null;
        const surEcran = rc && rc.bottom > 0 && rc.top < vh && rc.right > 0 && rc.left < vw;
        if (!surEcran) { placerAuCentre(vw, vh, marge); return; }

        fond.classList.remove('tuto-fond--voile');
        const r = rc;
        const pad = 6;
        anneau.hidden = false;
        anneau.style.left = Math.max(2, Math.round(r.left - pad)) + 'px';
        anneau.style.top = Math.max(2, Math.round(r.top - pad)) + 'px';
        anneau.style.width = Math.round(Math.min(vw - 4, r.width + 2 * pad)) + 'px';
        anneau.style.height = Math.round(Math.min(vh - 4, r.height + 2 * pad)) + 'px';

        const w = Math.min(400, vw - 2 * marge);
        boite.style.width = w + 'px';
        const h = boite.offsetHeight;
        const ecart = 14;
        let top;
        if (r.bottom + pad + ecart + h <= vh - marge) top = r.bottom + pad + ecart;
        else if (r.top - pad - ecart - h >= marge) top = r.top - pad - ecart - h;
        else top = vh - h - marge;
        top = Math.max(marge, Math.min(top, vh - h - marge));
        let left = r.left + r.width / 2 - w / 2;
        left = Math.max(marge, Math.min(left, vw - w - marge));
        boite.style.top = Math.round(top) + 'px';
        boite.style.left = Math.round(left) + 'px';
    }

    // Pendant un défilement, l’anneau et la carte suivent la cible.
    function surDefilement() {
        if (!ouverte || rAFPlace) return;
        rAFPlace = window.requestAnimationFrame(function () {
            rAFPlace = null;
            if (ouverte) placer();
        });
    }

    // Clic sur le fond assombri : le clavier revient dans la carte.
    // Clic sur l’élément éclairé (ou juste autour) : passe à l’étape suivante, comme le bouton principal.
    function surFond(e) {
        if (!ouverte) return;
        const c = cibleDeLEtape();
        if (c) {
            const r = c.getBoundingClientRect();
            const pad = 6;
            if (e.clientX >= r.left - pad && e.clientX <= r.right + pad && e.clientY >= r.top - pad && e.clientY <= r.bottom + pad) {
                surPrincipal();
                return;
            }
        }
        try { boite.focus({ preventScroll: true }); } catch (err) {}
    }

    function estDerniere() {
        return index === etapes.length - 1;
    }

    function afficherEtape(n) {
        index = Math.max(0, Math.min(n, etapes.length - 1));
        const e = etapes[index];
        const total = etapes.length;
        compteur.textContent = 'Visite guidée · Étape ' + (index + 1) + ' sur ' + total;
        points.replaceChildren.apply(points, etapes.map(function (_, i) {
            return creer('span', 'tuto-point' + (i === index ? ' actif' : ''));
        }));
        titreEl.textContent = e.titre;
        texteEl.textContent = e.texte;
        btnPrincipal.textContent = e.bouton;
        const derniere = estDerniere();
        btnSecondaire.hidden = index === 0;
        btnSecondaire.textContent = derniere ? 'Terminer' : 'Précédent';
        btnPasser.hidden = derniere;

        // Amène la cible à l’écran si elle n’y est pas (l’agenda est plus bas dans l’accueil).
        // Le site utilise le défilement « doux » : on force un déplacement instantané pour placer l’anneau au bon endroit.
        const c = cibleDeLEtape();
        if (c) {
            reveler(c);
            const r = c.getBoundingClientRect();
            const fixe = !!c.closest('nav') || !!c.closest('.app-tabbar'); // barres fixes, toujours visibles à l’écran
            const entier = r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
            if (!fixe && !entier) {
                const y = Math.max(0, Math.round(window.scrollY + r.top - Math.max(12, (window.innerHeight - r.height) / 2)));
                try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
                catch (err) { window.scrollTo(0, y); }
            }
        }
        placer();
        window.clearTimeout(minuteurPlace);
        minuteurPlace = window.setTimeout(function () { if (ouverte) placer(); }, 80);
    }

    function surPrincipal() {
        const e = etapes[index];
        if (e && typeof e.action === 'function') { e.action(); return; }
        if (estDerniere()) { fermerDefinitivement(); return; }
        afficherEtape(index + 1);
    }

    function surSecondaire() {
        if (estDerniere()) { fermerDefinitivement(); return; }
        if (index > 0) afficherEtape(index - 1);
    }

    function surTouche(e) {
        if (!ouverte || !boite) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            fermerDefinitivement();
            return;
        }
        if (e.key === 'ArrowRight') {
            if (!estDerniere()) { e.preventDefault(); afficherEtape(index + 1); }
            return;
        }
        if (e.key === 'ArrowLeft') {
            if (index > 0) { e.preventDefault(); afficherEtape(index - 1); }
            return;
        }
        if (e.key !== 'Tab') return;
        // Le focus reste dans la carte de la visite (boutons et liens visibles seulement).
        const focusables = Array.from(boite.querySelectorAll('button:not([hidden])'))
            .filter(function (n) { return !n.disabled && n.getClientRects().length > 0; });
        if (!focusables.length) { e.preventDefault(); boite.focus(); return; }
        const premier = focusables[0];
        const dernier = focusables[focusables.length - 1];
        const actif = document.activeElement;
        // Si le focus est sorti de la carte (clic sur le fond), il revient dans la carte.
        if (!boite.contains(actif)) { e.preventDefault(); (e.shiftKey ? dernier : premier).focus(); return; }
        if (e.shiftKey) {
            if (actif === premier || actif === boite) { e.preventDefault(); dernier.focus(); }
        } else if (actif === dernier) {
            e.preventDefault(); premier.focus();
        }
    }

    function ouvrir() {
        if (ouverte) return;
        etapes = construireEtapes();
        etaitMobile = mobile.matches;
        etaitBarreBas = estVisible(document.querySelector('.app-tabbar'));
        construire();
        dernierFocus = document.activeElement;
        // Largeur de la barre de défilement : mesurée AVANT de bloquer le défilement (sinon elle vaut 0).
        const largeur = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
        fond.hidden = false;
        ouverte = true;
        // Bloque le défilement de la page derrière la visite et compense la barre de défilement.
        document.documentElement.classList.add('tutoriel-ouvert');
        document.body.classList.add('tutoriel-ouvert');
        if (largeur > 0) document.body.style.paddingRight = largeur + 'px';
        afficherEtape(0);
        try { boite.focus({ preventScroll: true }); } catch (e) { boite.focus(); }
    }

    function fermer() {
        if (!ouverte) return;
        fond.hidden = true;
        ouverte = false;
        document.documentElement.classList.remove('tutoriel-ouvert');
        document.body.classList.remove('tutoriel-ouvert');
        document.body.style.paddingRight = '';
        const aRendre = dernierFocus;
        dernierFocus = null;
        if (aRendre && typeof aRendre.focus === 'function' && document.contains(aRendre)) {
            try { aRendre.focus({ preventScroll: true }); } catch (e) {}
        }
    }

    function fermerDefinitivement() {
        marquerVu();
        fermer();
    }

    function surRedimensionnement() {
        if (!ouverte) return;
        window.clearTimeout(minuteurRedim);
        minuteurRedim = window.setTimeout(function () {
            if (!ouverte) return;
            const barre = estVisible(document.querySelector('.app-tabbar'));
            if (mobile.matches !== etaitMobile || barre !== etaitBarreBas) {
                // Passage ordinateur ↔ tablette ↔ téléphone (ou barre du bas qui apparaît) :
                // on reprend les étapes adaptées à la nouvelle taille.
                const n = index;
                etapes = construireEtapes();
                etaitMobile = mobile.matches;
                etaitBarreBas = barre;
                afficherEtape(Math.min(n, etapes.length - 1));
            } else {
                placer();
            }
        }, 150);
    }

    function planifier() {
        if (minuteur) return;
        minuteur = window.setTimeout(function () {
            minuteur = null;
            if (vu()) return;
            if (document.visibilityState === 'hidden') {
                document.addEventListener('visibilitychange', function auRetour() {
                    if (document.visibilityState === 'hidden') return;
                    document.removeEventListener('visibilitychange', auRetour);
                    planifier();
                });
                return;
            }
            // Si le menu mobile ou l’invite « Ajouter à l’écran d’accueil » est ouvert, on attend un peu.
            if (document.body.classList.contains('menu-open') || document.body.classList.contains('install-ouverte')) {
                planifier();
                return;
            }
            ouvrir();
        }, DELAI_MS);
    }

    // ----- Bouton « Revoir la visite guidée » (pied de page) : relance la visite à la demande, même déjà vue -----
    function revoir() {
        if (ouverte) { afficherEtape(0); return; }
        window.clearTimeout(minuteur);
        minuteur = null;
        ouvrir();
    }
    const boutonsRevoir = document.querySelectorAll('[data-revoir-visite]');
    for (let i = 0; i < boutonsRevoir.length; i++) {
        boutonsRevoir[i].addEventListener('click', function (e) {
            e.preventDefault();
            revoir();
        });
    }

    // Visite automatique : seulement si elle n’a jamais été vue et que le stockage local fonctionne.
    if (!vu() && stockageOk()) {
        if (document.readyState === 'complete') planifier();
        else window.addEventListener('load', planifier, { once: true });
    }
})();
