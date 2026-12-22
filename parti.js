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
                        const couleur = /^#[0-9a-f]{3,8}$/i.test(p.couleur || '') ? p.couleur : '';
                        if (couleur) pastille.style.background = couleur;
                        li.append(pastille);
                        const nom = el('span', 'parti-nom');
                        nom.append(el('strong', '', p.sigle), el('span', 'parti-nom-long', p.nom || ''));
                        if (p.nous) nom.append(el('em', 'parti-nous', 'notre parti'));
                        li.append(nom);
                        const barre = el('span', 'parti-barre');
                        const rempli = el('span', 'parti-rempli');
                        rempli.style.width = Math.max(2, Math.round((p.adherents / max) * 100)) + '%';
                        if (couleur) rempli.style.background = couleur;
                        barre.append(rempli);
                        li.append(barre);
                        li.append(el('span', 'parti-nb', nombre(p.adherents)));
                        listeClassement.append(li);
                    });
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
    if (blocMembres || pageGroupe || nbGroupe || presGroupe) {
        fetch('/groupe.json')
            .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
            .then(d => {
                if (pageGroupe && estUrl(d.page)) pageGroupe.href = d.page;
                if (nbGroupe && Number.isFinite(d.nb)) nbGroupe.textContent = d.nb + (d.nb > 1 ? ' députés' : ' député');
                if (presGroupe && d.president) presGroupe.textContent = d.president;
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
