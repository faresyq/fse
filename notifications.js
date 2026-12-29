// ===== NOTIFICATIONS DANS LE SITE =====
// Cloche flottante en bas à droite pour les comptes connectés : compteur des notifications non lues
// et panneau avec les dernières notifications (annonce, sondage, rôle, réaction, réponse, mention, demande, agenda, idée).
// Les notifications sont créées par la base de données (déclencheurs) ; ce script les lit et les marque
// comme lues. Sans la table « notifications », la cloche n'apparaît pas.
(function () {
    const fc = window.FSEComptes;
    if (!fc || typeof fc.sb !== 'function') return;
    const { el, dateHeureFr, sb, chargerNotifications, tableDisponible } = fc;
    const ICONES = { annonce: '📣', sondage: '📊', role: '🏅', reaction: '💬', reponse: '💬', mention: '🔔', demande: '📝', agenda: '📅', idee: '💡', systeme: '🔔' };

    let boite = null, panneau = null, bouton = null, badge = null, liste = null, btnToutLu = null, btnFiltre = null;
    let notifications = [];
    let ouvert = false;
    let filtreNonLues = false;

    function construire() {
        boite = el('div', 'notif-boite');
        boite.id = 'notif-boite';
        bouton = el('button', 'notif-cloche');
        bouton.type = 'button';
        bouton.id = 'notif-cloche';
        bouton.setAttribute('aria-label', 'Notifications');
        bouton.setAttribute('aria-expanded', 'false');
        bouton.setAttribute('aria-controls', 'notif-panneau');
        bouton.title = 'Notifications';
        const modele = document.createElement('span');
        modele.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
        bouton.append(modele.firstElementChild);
        badge = el('span', 'notif-badge');
        badge.id = 'notif-badge';
        badge.hidden = true;
        bouton.append(badge);

        panneau = el('section', 'notif-panneau');
        panneau.id = 'notif-panneau';
        panneau.setAttribute('aria-label', 'Notifications');
        panneau.hidden = true;
        const tete = el('div', 'notif-tete');
        tete.append(el('strong', '', 'Notifications'));
        btnToutLu = el('button', 'notif-tout-lu', 'Tout marquer comme lu');
        btnToutLu.type = 'button';
        btnToutLu.id = 'notif-tout-lu';
        tete.append(btnToutLu);
        // Filtre « Non lues seulement » et lien vers la liste complète dans « Mon compte ».
        const outils = el('div', 'notif-outils');
        btnFiltre = el('button', 'notif-filtre', 'Non lues seulement');
        btnFiltre.type = 'button';
        btnFiltre.id = 'notif-filtre';
        btnFiltre.setAttribute('aria-pressed', 'false');
        btnFiltre.hidden = true;
        const lienTout = el('a', 'notif-voir-tout', 'Tout voir');
        lienTout.href = '/compte/#notifications';
        lienTout.addEventListener('click', () => { ouvert = false; majOuverture(); });
        outils.append(btnFiltre, lienTout);
        liste = el('div', 'notif-liste');
        liste.id = 'notif-liste';
        panneau.append(tete, outils, liste);
        boite.append(bouton, panneau);
        document.body.append(boite);

        bouton.addEventListener('click', () => {
            ouvert = !ouvert;
            majOuverture();
            if (ouvert) charger();
        });
        btnToutLu.addEventListener('click', toutMarquerLu);
        btnFiltre.addEventListener('click', () => {
            filtreNonLues = !filtreNonLues;
            btnFiltre.setAttribute('aria-pressed', String(filtreNonLues));
            rendre();
        });
        document.addEventListener('click', e => {
            if (ouvert && !boite.contains(e.target)) { ouvert = false; majOuverture(); }
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && ouvert) { ouvert = false; majOuverture(); bouton.focus(); }
        });
    }

    function majOuverture() {
        panneau.hidden = !ouvert;
        bouton.setAttribute('aria-expanded', String(ouvert));
    }

    function majBadge() {
        const nonLues = notifications.filter(n => !n.lu).length;
        badge.hidden = nonLues === 0;
        badge.textContent = nonLues > 9 ? '9+' : String(nonLues);
        bouton.classList.toggle('a-non-lues', nonLues > 0);
        bouton.setAttribute('aria-label', nonLues > 0
            ? 'Notifications (' + nonLues + ' non lue' + (nonLues > 1 ? 's' : '') + ')'
            : 'Notifications');
        if (btnToutLu) btnToutLu.hidden = nonLues === 0;
        if (btnFiltre) {
            if (nonLues === 0) filtreNonLues = false;
            btnFiltre.hidden = nonLues === 0;
            btnFiltre.textContent = 'Non lues (' + nonLues + ')';
            btnFiltre.setAttribute('aria-pressed', String(filtreNonLues));
        }
    }

    function rendre() {
        if (!liste) return;
        liste.textContent = '';
        if (!notifications.length) {
            liste.append(el('p', 'notif-vide', 'Aucune notification pour le moment.'));
            return;
        }
        const visibles = filtreNonLues ? notifications.filter(n => !n.lu) : notifications;
        if (!visibles.length) {
            liste.append(el('p', 'notif-vide', 'Aucune notification non lue.'));
            return;
        }
        visibles.forEach(n => {
            const item = el('a', 'notif-item' + (n.lu ? '' : ' non-lue'));
            item.href = n.lien || '#';
            item.dataset.id = n.id;
            const ico = el('span', 'notif-ico', ICONES[n.type] || '🔔');
            ico.setAttribute('aria-hidden', 'true');
            const corps = el('span', 'notif-corps');
            corps.append(el('strong', 'notif-titre', n.titre));
            if (n.texte) corps.append(el('span', 'notif-texte', n.texte));
            corps.append(el('time', 'notif-date', dateHeureFr(n.creeLe)));
            item.append(ico, corps);
            item.addEventListener('click', async e => {
                if (!n.lu) {
                    // On marque comme lue sans bloquer la navigation.
                    e.preventDefault();
                    await marquerLues([n.id]);
                    if (n.lien) { location.href = n.lien; return; }
                } else if (!n.lien) {
                    e.preventDefault();
                }
            });
            liste.append(item);
        });
    }

    async function marquerLues(ids) {
        if (!ids.length) return false;
        const c = sb();
        if (!c) return false;
        const r = await c.from('notifications').update({ lu: true }).in('id', ids);
        if (r.error) return false;
        notifications.forEach(n => { if (ids.includes(n.id)) n.lu = true; });
        majBadge();
        rendre();
        window.dispatchEvent(new CustomEvent('fse-notifications-change'));
        return true;
    }

    async function toutMarquerLu() {
        const ids = notifications.filter(n => !n.lu).map(n => n.id);
        if (!ids.length) return;
        btnToutLu.disabled = true;
        await marquerLues(ids);
        btnToutLu.disabled = false;
    }

    async function charger() {
        const lues = await chargerNotifications();
        if (!Array.isArray(lues)) return;
        notifications = lues.map(n => ({ id: n.id, type: n.type, titre: n.titre, texte: n.texte, lien: n.lien, lu: n.lu, creeLe: n.creeLe }));
        majBadge();
        rendre();
    }

    (async function init() {
        const c = sb();
        if (!c) return;
        let session = null;
        try { session = (await c.auth.getSession()).data.session || null; } catch (e) { session = null; }
        if (!session) return;
        if (!(await tableDisponible('notifications'))) return;
        construire();
        await charger();
        window.addEventListener('fse-notifications-change', charger);
        window.addEventListener('focus', () => { if (boite) charger(); });
    })();
})();
