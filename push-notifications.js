// ===== NOTIFICATIONS SUR LE TÉLIPHONE (WEB PUSH) =====
// Carte « Notifications sur le téléphone » dans « Mon compte » : active ou désactive les notifications
// de ce navigateur / téléphone, envoie une notification de test.
// - L'abonnement du navigateur est rangé dans la table « push_abonnements » (une ligne par compte et par appareil).
// - L'Edge Function « push » garde les clés VAPID : elle donne la clé publique (action « cle ») et envoie les notifications.
// - Le service worker (sw.js) affiche la notification et ouvre le bon lien au clic.
// Chaque personne choisit aussi les types de notifications envoyés sur le téléphone (table push_preferences).
// Si la table ou la fonction n'existent pas encore, la carte le dit sans casser le reste du compte.
(function () {
    const fc = window.FSEComptes;
    if (!fc || typeof fc.sb !== 'function') return;
    const { sb, appelFonction } = fc;

    let compteId = null;
    let abonnement = null;
    let occupe = false;

    function $(id) { return document.getElementById(id); }

    function supporte() {
        return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    }

    // Clé publique VAPID (texte base64url) -> tableau d'octets attendu par pushManager.subscribe.
    function urlBase64VersUint8(base64) {
        const padding = '='.repeat((4 - (base64.length % 4)) % 4);
        const normal = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
        const brut = window.atob(normal);
        const octets = new Uint8Array(brut.length);
        for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
        return octets;
    }

    function nomAppareil() {
        const ua = navigator.userAgent || '';
        let nav = 'Navigateur';
        if (/Edg\//.test(ua)) nav = 'Microsoft Edge';
        else if (/OPR\//.test(ua)) nav = 'Opera';
        else if (/Firefox\//.test(ua)) nav = 'Firefox';
        else if (/Chrome\//.test(ua)) nav = 'Chrome';
        else if (/Safari\//.test(ua)) nav = 'Safari';
        let sys = '';
        if (/Android/i.test(ua)) sys = 'Android';
        else if (/iPhone|iPad|iPod/i.test(ua)) sys = 'iOS';
        else if (/Windows/i.test(ua)) sys = 'Windows';
        else if (/Mac OS X|Macintosh/i.test(ua)) sys = 'macOS';
        else if (/Linux/i.test(ua)) sys = 'Linux';
        const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua);
        return (nav + (sys ? ' · ' + sys : '') + (mobile ? ' · mobile' : '')).slice(0, 200);
    }

    function etat(texte) {
        const zone = $('push-etat');
        if (zone) zone.textContent = texte;
    }

    function message(texte, estErreur) {
        const err = $('erreur-push'), ok = $('succes-push');
        if (err) { err.hidden = true; err.textContent = ''; }
        if (ok) { ok.hidden = true; ok.textContent = ''; }
        const cible = estErreur ? err : ok;
        if (cible && texte) { cible.textContent = texte; cible.hidden = false; }
    }

    function detailErreur(r) {
        const e = r && r.erreur;
        const code = e && (e.code || e.message);
        return code ? ' (code ' + String(code).slice(0, 60) + ')' : '';
    }

    function montrerBoutons(activer, test, desactiver) {
        const bA = $('btn-push-activer'), bT = $('btn-push-test'), bD = $('btn-push-desactiver');
        if (bA) bA.hidden = !activer;
        if (bT) bT.hidden = !test;
        if (bD) bD.hidden = !desactiver;
    }

    function cleDeAbonnement(abo) {
        const j = abo && typeof abo.toJSON === 'function' ? abo.toJSON() : abo;
        const p256dh = j && j.keys && j.keys.p256dh;
        const auth = j && j.keys && j.keys.auth;
        return { endpoint: j && j.endpoint, p256dh, auth };
    }

    // Range l'abonnement dans la table « push_abonnements ».
    // Insertion d'abord ; si l'appareil est déjà connu pour ce compte (doublon), mise à jour des clés.
    async function enregistrerAbonnement(abo) {
        const c = sb();
        if (!c || !compteId) return { ok: false, silencieux: true };
        const { endpoint, p256dh, auth } = cleDeAbonnement(abo);
        if (!endpoint || !p256dh || !auth) return { ok: false, silencieux: true };
        const ligne = { p256dh, auth, appareil: nomAppareil(), maj_le: new Date().toISOString() };
        // Création : la base n'autorise que ces colonnes ; « maj_le » est remplie par la base à la création.
        const ins = await c.from('push_abonnements').insert({ user_id: compteId, endpoint, p256dh, auth, appareil: ligne.appareil });
        if (!ins.error) return { ok: true };
        const code = String(ins.error.code || '');
        const dejaLa = code === '23505' || /duplicate key|unique constraint/i.test(ins.error.message || '');
        if (!dejaLa) return { ok: false, erreur: ins.error };
        const maj = await c.from('push_abonnements').update(ligne).eq('user_id', compteId).eq('endpoint', endpoint);
        return maj.error ? { ok: false, erreur: maj.error } : { ok: true };
    }

    async function enregistrement() {
        if (!supporte()) return null;
        try {
            const reg = await navigator.serviceWorker.getRegistration();
            return reg && reg.pushManager ? reg : null;
        } catch (e) { return null; }
    }

    // ----- Préférences : types de notifications envoyés sur le téléphone -----
    function casesTypes() {
        return document.querySelectorAll('#push-types input[data-push-type]');
    }

    function typesDeLaCase(caseType) {
        return (caseType.dataset.pushType || '').split(' ').filter(Boolean);
    }

    async function chargerPreferences() {
        const bloc = $('push-types');
        if (!bloc) return;
        const zoneEtat = $('push-types-etat');
        if (zoneEtat) zoneEtat.textContent = '';
        const c = sb();
        if (!c || !compteId) { bloc.hidden = true; return; }
        const r = await c.from('push_preferences').select('types_desactives').eq('user_id', compteId).maybeSingle();
        if (r.error) {
            // Table pas encore créée : on masque le bloc sans bloquer le reste de la carte.
            bloc.hidden = true;
            return;
        }
        const desactives = (r.data && Array.isArray(r.data.types_desactives)) ? r.data.types_desactives : [];
        casesTypes().forEach(caseType => {
            caseType.checked = typesDeLaCase(caseType).every(t => !desactives.includes(t));
        });
        bloc.hidden = false;
    }

    async function enregistrerPreferences() {
        const c = sb();
        if (!c || !compteId) return;
        const zoneEtat = $('push-types-etat');
        const desactives = [];
        casesTypes().forEach(caseType => {
            if (!caseType.checked) typesDeLaCase(caseType).forEach(t => desactives.push(t));
        });
        if (zoneEtat) zoneEtat.textContent = 'Enregistrement…';
        const r = await c.from('push_preferences').upsert(
            { user_id: compteId, types_desactives: desactives, maj_le: new Date().toISOString() },
            { onConflict: 'user_id' }
        );
        if (zoneEtat) {
            zoneEtat.textContent = r.error
                ? 'Enregistrement impossible' + detailErreur({ erreur: r.error }) + '. Réessaie dans un instant.'
                : 'Préférences enregistrées.';
        }
    }

    async function majAffichage() {
        if (!supporte()) {
            etat('Non disponible');
            montrerBoutons(false, false, false);
            message('Ce navigateur ne gère pas les notifications sur le téléphone. Sur iPhone et iPad, ajoute d’abord le site à l’écran d’accueil.', true);
            return;
        }
        const reg = await enregistrement();
        if (!reg) {
            etat('Indisponible');
            montrerBoutons(false, false, false);
            message('Le service de notifications n’est pas actif sur cette page : recharge la page puis réessaie.', true);
            return;
        }
        const perm = Notification.permission;
        try { abonnement = await reg.pushManager.getSubscription(); } catch (e) { abonnement = null; }
        if (perm === 'denied') {
            etat('Bloquées');
            montrerBoutons(false, false, false);
            message('Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du navigateur (icône à côté de l’adresse), puis recharge la page.', true);
            return;
        }
        if (abonnement) {
            // Abonnement déjà présent sur cet appareil : on s'assure que la base le connaît pour ce compte.
            const r = await enregistrerAbonnement(abonnement);
            if (r.ok) {
                etat('Activées');
                montrerBoutons(false, true, true);
            } else {
                etat('Non enregistré');
                montrerBoutons(false, false, true);
                message('Abonnement actif sur cet appareil, mais la base ne l’a pas enregistré' + detailErreur(r) + '. Recharge la page pour réessayer.', true);
            }
            return;
        }
        etat('Désactivées');
        montrerBoutons(true, false, false);
    }

    async function activer() {
        if (occupe) return;
        message('');
        if (!supporte()) return majAffichage();
        occupe = true;
        const btn = $('btn-push-activer');
        if (btn) btn.disabled = true;
        try {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                await majAffichage();
                if (permission === 'default') message('Autorisation non donnée : les notifications restent désactivées. Tu peux réessayer quand tu veux.', true);
                return;
            }
            let r = null;
            try { r = await appelFonction('push', { action: 'cle' }); } catch (e) { r = null; }
            if (!r || !r.ok) {
                if (r && (r.statut === 404 || (r.donnees && r.donnees.erreur === 'non_configure'))) {
                    message('Les notifications sur le téléphone ne sont pas encore configurées côté site (fonction « push » et clés VAPID).', true);
                } else {
                    message('Réponse du serveur impossible pour le moment. Réessaie dans un instant.', true);
                }
                await majAffichage();
                return;
            }
            const cle = (r.donnees && r.donnees.cle) || '';
            if (!r.donnees || !r.donnees.configure || !cle) {
                message('Les notifications sur le téléphone ne sont pas encore configurées côté site (clés VAPID manquantes).', true);
                await majAffichage();
                return;
            }
            const reg = await enregistrement();
            if (!reg) {
                message('Le service de notifications n’est pas actif sur cette page : recharge la page puis réessaie.', true);
                await majAffichage();
                return;
            }
            let abo = null;
            try {
                abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64VersUint8(cle) });
            } catch (e) {
                message('Abonnement impossible sur cet appareil : ' + ((e && e.message) || 'autorisation refusée') + '.', true);
                await majAffichage();
                return;
            }
            if (!abo) {
                message('Abonnement impossible sur cet appareil.', true);
                await majAffichage();
                return;
            }
            abonnement = abo;
            const enr = await enregistrerAbonnement(abo);
            if (!enr.ok) {
                etat('Non enregistré');
                montrerBoutons(false, false, true);
                message('Abonnement créé sur l’appareil, mais la base ne l’a pas enregistré' + detailErreur(enr) + '. Recharge la page pour réessayer.', true);
            } else {
                etat('Activées');
                montrerBoutons(false, true, true);
                message('Notifications activées sur cet appareil. Utilise « Envoyer une notification de test » pour vérifier.', false);
            }
        } finally {
            occupe = false;
            if (btn) btn.disabled = false;
        }
    }

    async function desactiver() {
        if (occupe) return;
        occupe = true;
        message('');
        const btn = $('btn-push-desactiver');
        if (btn) btn.disabled = true;
        try {
            const reg = await enregistrement();
            let abo = abonnement;
            if (!abo && reg) { try { abo = await reg.pushManager.getSubscription(); } catch (e) { abo = null; } }
            const infos = abo ? cleDeAbonnement(abo) : null;
            if (abo) { try { await abo.unsubscribe(); } catch (e) {} }
            const c = sb();
            if (c && infos && infos.endpoint) {
                try { await c.from('push_abonnements').delete().eq('endpoint', infos.endpoint); } catch (e) {}
            }
            abonnement = null;
            etat('Désactivées');
            montrerBoutons(true, false, false);
            message('Notifications désactivées sur cet appareil.', false);
        } finally {
            occupe = false;
            if (btn) btn.disabled = false;
        }
    }

    async function envoyerTest() {
        if (occupe) return;
        occupe = true;
        message('');
        const btn = $('btn-push-test');
        const texteBouton = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Envoi…'; }
        try {
            let r = null;
            try { r = await appelFonction('push', { action: 'test' }); } catch (e) { r = null; }
            if (r && r.ok) {
                message('Notification de test envoyée (' + ((r.donnees && r.donnees.envoyees) || 1) + ' appareil). Regarde les notifications de ton téléphone ou de ton ordinateur.', false);
                return;
            }
            const codeErreur = (r && r.donnees && r.donnees.erreur) || '';
            if (r && (r.statut === 404 || codeErreur === 'non_configure')) {
                message('Les notifications sur le téléphone ne sont pas encore configurées côté site (fonction « push » et clés VAPID).', true);
            } else if (codeErreur === 'aucun_abonnement') {
                message('Aucun appareil abonné : active d’abord les notifications sur cet appareil.', true);
            } else if (r && r.donnees && r.donnees.message) {
                message(r.donnees.message, true);
            } else {
                message('Envoi impossible pour le moment. Réessaie dans un instant.', true);
            }
        } finally {
            occupe = false;
            if (btn) { btn.disabled = false; btn.textContent = texteBouton || 'Envoyer une notification de test'; }
        }
    }

    // Appelée par compte.js quand le tableau de bord est rempli (compte connecté).
    async function rafraichir() {
        const carte = $('carte-notifs-tel');
        if (!carte) return;
        const c = sb();
        if (!c) { carte.hidden = true; return; }
        let session = null;
        try { session = (await c.auth.getSession()).data.session || null; } catch (e) { session = null; }
        if (!session || !session.user) {
            compteId = null;
            abonnement = null;
            carte.hidden = true;
            const bloc = $('push-types');
            if (bloc) bloc.hidden = true;
            return;
        }
        compteId = session.user.id;
        carte.hidden = false;
        message('');
        await majAffichage();
        await chargerPreferences();
    }

    function brancher() {
        const bA = $('btn-push-activer'), bD = $('btn-push-desactiver'), bT = $('btn-push-test');
        if (bA) bA.addEventListener('click', activer);
        if (bD) bD.addEventListener('click', desactiver);
        if (bT) bT.addEventListener('click', envoyerTest);
        casesTypes().forEach(caseType => caseType.addEventListener('change', enregistrerPreferences));
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher);
    else brancher();

    window.FSEPush = { rafraichir };
})();
