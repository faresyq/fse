// ===== PARTI : chiffres, classement des partis et groupe SEC =====
// Lit parti.json et groupe.json, générés par scripts/maj-hemicycle.mjs (API publiques de L'Hémicycle).
// Si un fichier ne charge pas, le HTML garde ses valeurs par défaut.
(function () {
    const el = (tag, cls, txt) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined && txt !== null) e.textContent = txt;
        return e;
    };
    const nombre = n => new Intl.NumberFormat('fr-FR').format(n);
    const estUrl = u => /^https:\/\//.test(u || '');

    // ----- Couleurs des partis adaptées au thème -----
    // Les couleurs officielles des partis ne sont pas toutes lisibles selon les thèmes
    // (jaune sur fond clair, bleu nuit sur fond sombre…). On garde la teinte du parti
    // et on ajuste la luminosité selon le thème actif (clair ou sombre).
    const TEINTES = [];
    const estSombre = () => ['dark', 'winter'].includes(document.documentElement.getAttribute('data-theme') || '');

    function hexVersHsl(hex) {
        const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
        if (!m) return null;
        let h = m[1];
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        const r = parseInt(h.slice(0, 2), 16) / 255;
        const v = parseInt(h.slice(2, 4), 16) / 255;
        const b = parseInt(h.slice(4, 6), 16) / 255;
        const max = Math.max(r, v, b), min = Math.min(r, v, b);
        const l = (max + min) / 2;
        let teinte = 0, sat = 0;
        const d = max - min;
        if (d > 0) {
            sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === r) teinte = ((v - b) / d) + (v < b ? 6 : 0);
            else if (max === v) teinte = ((b - r) / d) + 2;
            else teinte = ((r - v) / d) + 4;
            teinte *= 60;
        }
        return { h: teinte, s: sat * 100, l: l * 100 };
    }

    // Retouches par parti (clé = couleur officielle en minuscules).
    // Le Front Communard (#b4061a) est rouge comme la FSE (#ff3549) : on le fonce pour les distinguer,
    // mais on le garde assez clair sur les thèmes sombres pour qu'il reste visible.
    const RETOUCHES = {
        '#b4061a': { clair: { l: 27, s: 80 }, sombre: { l: 44, s: 66 } }
    };

    function couleurLisible(hex) {
        const hsl = hexVersHsl(hex);
        if (!hsl) return null;
        const sombre = estSombre();
        // Thème clair : couleur assez foncée sur le fond clair ; thème sombre : couleur assez claire
        let l = Math.min(sombre ? 70 : 46, Math.max(sombre ? 60 : 34, hsl.l));
        let s = Math.min(90, Math.max(52, hsl.s));
        const retouche = RETOUCHES[(hex || '').toLowerCase()];
        if (retouche) {
            const r = sombre ? retouche.sombre : retouche.clair;
            l = r.l;
            s = r.s;
        }
        return `hsl(${Math.round(hsl.h)} ${Math.round(s)}% ${Math.round(l)}%)`;
    }

    function appliquerTeintes() {
        TEINTES.forEach(t => {
            const c = couleurLisible(t.hex);
            if (c) t.el.style.background = c;
        });
    }

    // Les thèmes changent l'attribut data-theme sur <html> : on recalcule les couleurs
    new MutationObserver(appliquerTeintes).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // ----- parti.json : adhérents, rang, liens officiels, classement -----
    const nb = document.getElementById('parti-adherents');
    const rang = document.getElementById('parti-rang');
    const lienPage = document.getElementById('parti-page');
    const lienStatuts = document.getElementById('parti-statuts');
    const blocClassement = document.getElementById('partis-bloc');
    const listeClassement = document.getElementById('partis-liste');
    const sousClassement = document.getElementById('partis-sous');

    if (nb || rang || lienPage || lienStatuts || blocClassement) {
        fetch('/parti.json')
            .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
            .then(d => {
                if (nb && Number.isFinite(d.adherents)) nb.textContent = nombre(d.adherents);
                if (lienPage && estUrl(d.page)) lienPage.href = d.page;
                if (lienStatuts && d.statuts && estUrl(d.statuts.url)) {
                    lienStatuts.href = d.statuts.url;
                    if (d.statuts.octets) {
                        lienStatuts.title = `${d.statuts.nom || 'Statuts'} (PDF, ${Math.round(d.statuts.octets / 1024)} Ko)`;
                    }
                }

                // Classement des partis : déjà trié du plus grand au plus petit nombre d'adhérents
                const partis = (Array.isArray(d.classement) ? d.classement : [])
                    .filter(p => p && p.sigle && Number.isFinite(p.adherents));
                const iNous = partis.findIndex(p => p.nous);
                if (iNous !== -1) {
                    if (rang) rang.textContent = `${iNous + 1}e/${partis.length}`;
                    if (sousClassement) sousClassement.textContent = `Classement par nombre d’adhérents : la FSE est ${iNous + 1}e sur ${partis.length} partis.`;
                }
                if (blocClassement && listeClassement && partis.length > 1) {
                    const max = Math.max(...partis.map(p => p.adherents), 1);
                    listeClassement.textContent = '';
                    partis.forEach((p, i) => {
                        const li = el('li', 'parti-rangee' + (p.nous ? ' nous' : ''));
                        li.append(el('span', 'parti-rang', String(i + 1)));
                        const pastille = el('span', 'parti-pastille');
                        // Couleur officielle du parti (celle de l'API), adaptée au thème actif ;
                        // pour la FSE, on prend la couleur donnée par l'API du parti, pas l'accent du thème.
                        const couleur = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(p.couleur || '') ? p.couleur : '';
                        if (couleur) {
                            pastille.style.background = couleur;
                            TEINTES.push({ el: pastille, hex: couleur });
                        }
                        li.append(pastille);
                        const nom = el('span', 'parti-nom');
                        nom.append(el('strong', '', p.sigle), el('span', 'parti-nom-long', p.nom || ''));
                        if (p.nous) nom.append(el('em', 'parti-nous', 'notre parti'));
                        li.append(nom);
                        const barre = el('span', 'parti-barre');
                        const rempli = el('span', 'parti-rempli');
                        rempli.style.width = Math.max(2, Math.round((p.adherents / max) * 100)) + '%';
                        if (couleur) {
                            rempli.style.background = couleur;
                            TEINTES.push({ el: rempli, hex: couleur });
                        }
                        barre.append(rempli);
                        li.append(barre);
                        li.append(el('span', 'parti-nb', nombre(p.adherents)));
                        listeClassement.append(li);
                    });
                    appliquerTeintes();
                    blocClassement.hidden = false;
                }
            })
            .catch(() => { /* valeurs par défaut du HTML */ });
    }

    // ----- groupe.json : composition officielle du groupe SEC -----
    const blocMembres = document.getElementById('groupe-membres');
    const pageGroupe = document.getElementById('groupe-page');
    const nbGroupe = document.getElementById('groupe-nb');
    const presGroupe = document.getElementById('groupe-president');
    const blocPresGroupe = document.getElementById('groupe-president-bloc');
    const badgePresGroupe = document.getElementById('groupe-president-badge');
    const metaGroupe = document.getElementById('groupe-meta');
    if (blocMembres || pageGroupe || nbGroupe || presGroupe) {
        fetch('/groupe.json')
            .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
            .then(d => {
                if (pageGroupe && estUrl(d.page)) pageGroupe.href = d.page;
                const nb = Number.isFinite(d.nb) ? d.nb + (d.nb > 1 ? ' députés' : ' député') : '';
                if (nbGroupe && nb) nbGroupe.textContent = nb;
                // Le groupe peut ne pas avoir de président (aucun élu pour l'instant) : rien n'est affiché.
                const president = typeof d.president === 'string' ? d.president.trim() : '';
                if (presGroupe) presGroupe.textContent = president;
                if (blocPresGroupe) blocPresGroupe.hidden = !president;
                if (badgePresGroupe) {
                    badgePresGroupe.textContent = president ? 'Président : ' + president : '';
                    badgePresGroupe.hidden = !president;
                }
                if (metaGroupe && nb) metaGroupe.textContent = nb + (president ? ' · Prés. : ' + president : '');
                const membres = (Array.isArray(d.membres) ? d.membres : []).filter(m => m && m.nom && estUrl(m.url));
                if (blocMembres && membres.length) {
                    blocMembres.textContent = '';
                    blocMembres.append(el('span', 'groupe-membres-titre', 'Nos députés :'));
                    membres.forEach(m => {
                        const a = el('a', 'groupe-membre');
                        a.href = m.url;
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                        if (m.president) {
                            a.title = 'Président du groupe';
                            const couronne = el('span', 'groupe-couronne', '👑');
                            couronne.setAttribute('aria-hidden', 'true');
                            a.append(couronne);
                        }
                        a.append(document.createTextNode(m.nom));
                        a.append(el('span', 'sr-only', ' (nouvelle fenêtre)'));
                        blocMembres.append(a);
                    });
                    blocMembres.hidden = false;
                }
            })
            .catch(() => { /* pas de liste : le reste de la page reste normal */ });
    }
})();
