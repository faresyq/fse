// ===== VOTES : affichage des scrutins (aperçu sur l'accueil + page /votes/) =====
// Lit /votes.json, généré par scripts/maj-votes.mjs à partir de l'API publique de L'Hémicycle.
(function () {
    const EMOJI = { pour: '✅', contre: '❌', abstention: '🟡' };
    const CLASSE_VOTE = { pour: 'pour', contre: 'contre', abstention: 'abstention' };
    const TYPES = { texte: 'Texte', amendement: 'Amendement', motion: 'Motion' };

    function el(tag, cls, txt) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined && txt !== null && txt !== '') e.textContent = txt;
        return e;
    }

    function dateFr(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d)) return '';
        try {
            return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
        } catch (e) {
            return d.toLocaleDateString('fr-FR');
        }
    }

    // Petite barre pour / contre / abstention (segments proportionnels)
    function creerBarre(r, classes) {
        const total = (r.pour || 0) + (r.contre || 0) + (r.abstentions || 0);
        const barre = el('div', classes);
        barre.setAttribute('role', 'img');
        barre.setAttribute('aria-label', `Pour ${r.pour}, contre ${r.contre}, abstention ${r.abstentions}`);
        if (total <= 0) return barre;
        [['pour', r.pour], ['contre', r.contre], ['abstention', r.abstentions]].forEach(([cle, n]) => {
            if (n > 0) {
                const seg = el('span', cle);
                seg.style.flexGrow = String(n);
                barre.append(seg);
            }
        });
        return barre;
    }

    function creerCarte(scrutin, couleurs, avecDetail) {
        const r = scrutin.resultat || {};
        const carte = el('article', 'vote-card');
        carte.dataset.type = scrutin.type || 'autre';

        // En-tête : résultat, type, date
        const tete = el('div', 'vote-tete');
        tete.append(el('span', 'vote-badge ' + (r.adopte ? 'adopte' : 'rejete'), r.adopte ? 'Adopté' : 'Rejeté'));
        tete.append(el('span', 'vote-type', TYPES[scrutin.type] || scrutin.type || 'Scrutin'));
        tete.append(el('span', 'vote-date', dateFr(scrutin.date)));
        carte.append(tete);

        carte.append(el('h3', 'vote-titre', scrutin.titre));
        if (scrutin.objet) carte.append(el('p', 'vote-objet', scrutin.objet));

        // Barre et nombres
        carte.append(creerBarre(r, 'vote-barre'));
        const nombres = el('div', 'vote-nombres');
        [['p', 'Pour', r.pour], ['c', 'Contre', r.contre], ['a', 'Abstention', r.abstentions]].forEach(([cls, label, val]) => {
            const nb = el('span', 'vote-nb');
            nb.append(el('i', cls), document.createTextNode(label + ' '), el('strong', '', String(val ?? 0)));
            nombres.append(nb);
        });
        carte.append(nombres);

        const infos = [];
        if (r.exprimes !== undefined) infos.push('Exprimés : ' + r.exprimes);
        if (r.requis !== undefined) infos.push('Voix requises : ' + r.requis);
        if (r.votants !== undefined) infos.push('Votants : ' + r.votants + (r.inscrits ? '/' + r.inscrits : ''));
        if (r.regle) infos.push(r.regle);
        if (infos.length) carte.append(el('p', 'vote-infos', infos.join(' · ')));

        // Vote du groupe SEC
        // Accueil (aperçu) : le détail du groupe SEC est replié et s'ouvre au clic.
        // Page /votes/ : le détail est visible d'emblée.
        const sec = scrutin.sec || { pour: 0, contre: 0, abstention: 0, votes: [] };
        const blocSec = el(avecDetail ? 'div' : 'details', 'vote-sec');
        const secTete = el(avecDetail ? 'div' : 'summary', 'vote-sec-tete');
        secTete.append(el('span', 'vote-sec-titre', 'Vote du groupe SEC'));
        secTete.append(el('span', 'vote-sec-resume', `Pour ${sec.pour} · Contre ${sec.contre} · Abstention ${sec.abstention}`));
        if (!avecDetail) {
            const chevron = el('span', 'vote-sec-chevron');
            chevron.setAttribute('aria-hidden', 'true');
            chevron.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
            secTete.append(chevron);
        }
        blocSec.append(secTete);
        if (Array.isArray(sec.votes) && sec.votes.length) {
            const chips = el('div', 'vote-chips');
            sec.votes.forEach(v => {
                const chip = el('span', 'vote-chip ' + (CLASSE_VOTE[v.vote] || ''));
                chip.append(el('span', 'vote-chip-emoji', EMOJI[v.vote] || ''), document.createTextNode(v.nom));
                if (v.procuration) {
                    chip.append(el('em', '', v.par ? ` (procuration de ${v.par})` : ' (procuration)'));
                }
                chips.append(chip);
            });
            blocSec.append(chips);
        } else {
            blocSec.append(el('p', 'vote-sec-aucun', 'Aucun député SEC n’a pris part à ce scrutin.'));
        }
        carte.append(blocSec);

        // Détail par groupe (page /votes/ seulement)
        if (avecDetail && Array.isArray(scrutin.groupes) && scrutin.groupes.length) {
            const details = el('details', 'vote-detail');
            details.append(el('summary', '', 'Détail par groupe'));
            const liste = el('div', 'vote-groupes');
            scrutin.groupes.forEach(g => {
                const ligne = el('div', 'vote-groupe');
                const nom = el('span', 'vote-groupe-nom');
                const pastille = el('i', 'vote-groupe-pastille');
                if (couleurs && couleurs[g.sigle]) pastille.style.background = couleurs[g.sigle];
                nom.append(pastille, document.createTextNode(g.sigle));
                if (g.nom) nom.title = g.nom;
                const gr = { pour: g.pour, contre: g.contre, abstentions: g.abstention };
                const barre = creerBarre(gr, 'vote-groupe-barre');
                const chiffres = el('span', 'vote-groupe-chiffres', `Pour ${g.pour} · Contre ${g.contre} · Abst. ${g.abstention}`);
                ligne.append(nom, barre, chiffres);
                liste.append(ligne);
            });
            details.append(liste);
            carte.append(details);
        }

        return carte;
    }

    function message(conteneur, texte) {
        conteneur.textContent = '';
        conteneur.append(el('p', 'votes-vide', texte));
    }

    fetch('/votes.json')
        .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
        .then(donnees => {
            const scrutins = Array.isArray(donnees.scrutins) ? donnees.scrutins : [];
            const couleurs = {};
            (donnees.groupes || []).forEach(g => { couleurs[g.sigle] = g.couleur; });

            // ----- Aperçu sur l'accueil : les 2 derniers scrutins -----
            const apercu = document.getElementById('votes-apercu');
            if (apercu) {
                apercu.textContent = '';
                if (!scrutins.length) {
                    message(apercu, 'Aucun vote publié pour le moment.');
                } else {
                    scrutins.slice(0, 2).forEach(s => apercu.append(creerCarte(s, couleurs, false)));
                }
            }

            // ----- Page /votes/ : une carte par séance, qui s'ouvre au clic -----
            const liste = document.getElementById('votes-liste');
            if (liste) {
                liste.textContent = '';
                if (!scrutins.length) {
                    message(liste, 'Aucun vote publié pour le moment.');
                    return;
                }

                // Regroupe les scrutins par séance (ils sont déjà triés du plus récent au plus ancien)
                const seances = [];
                scrutins.forEach(s => {
                    const cle = (s.date || '').slice(0, 10) + '|' + (s.seance || '');
                    let seance = seances.find(x => x.cle === cle);
                    if (!seance) {
                        seance = { cle, titre: s.seance || 'Séance', date: s.date, scrutins: [] };
                        seances.push(seance);
                    }
                    seance.scrutins.push(s);
                });

                // Bilan affiché dans l'en-tête d'une séance : nombre de scrutins, adoptés, rejetés
                function majBilan(bloc) {
                    const bilan = bloc.querySelector('.vote-seance-bilan');
                    if (!bilan) return;
                    const visibles = [...bloc.querySelectorAll('.vote-card')].filter(c => !c.hidden);
                    const nb = visibles.length;
                    const adoptes = visibles.filter(c => c.querySelector('.vote-badge.adopte')).length;
                    const rejetes = nb - adoptes;
                    bilan.textContent = '';
                    bilan.append(el('span', 'vote-seance-nb', nb + (nb > 1 ? ' scrutins' : ' scrutin')));
                    if (adoptes) bilan.append(el('span', 'vote-seance-pilule adopte', adoptes + (adoptes > 1 ? ' adoptés' : ' adopté')));
                    if (rejetes) bilan.append(el('span', 'vote-seance-pilule rejete', rejetes + (rejetes > 1 ? ' rejetés' : ' rejeté')));
                }

                seances.forEach((seance, i) => {
                    const bloc = el('details', 'vote-seance-bloc');
                    bloc.id = 'seance-' + ((seance.date || '').slice(0, 10) || i);

                    const entete = el('summary', 'vote-seance-entete');
                    entete.append(el('span', 'vote-seance-titre', seance.titre), el('span', 'vote-seance-bilan'));
                    const chevron = el('span', 'vote-seance-chevron');
                    chevron.setAttribute('aria-hidden', 'true');
                    chevron.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
                    entete.append(chevron);
                    bloc.append(entete);

                    const contenu = el('div', 'vote-seance-contenu');
                    seance.scrutins.forEach(s => contenu.append(creerCarte(s, couleurs, true)));
                    bloc.append(contenu);
                    liste.append(bloc);
                    majBilan(bloc);
                });

                const blocs = [...liste.querySelectorAll('.vote-seance-bloc')];

                // ----- Participation des députés SEC (page /votes/ seulement) -----
                // Pour chaque député : nombre de scrutins où il a voté (procuration comprise) sur le total.
                const blocPart = document.getElementById('votes-participation');
                if (blocPart) {
                    const total = scrutins.length;
                    const comptes = new Map();
                    scrutins.forEach(s => {
                        const vus = new Set();
                        const votes = (s.sec && Array.isArray(s.sec.votes)) ? s.sec.votes : [];
                        votes.forEach(v => {
                            if (!v || !v.nom || vus.has(v.nom)) return;
                            vus.add(v.nom);
                            comptes.set(v.nom, (comptes.get(v.nom) || 0) + 1);
                        });
                    });
                    if (total && comptes.size) {
                        const lignes = [...comptes.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'fr'));
                        blocPart.textContent = '';
                        const resume = el('summary', 'participation-entete');
                        resume.append(el('span', 'participation-titre', 'Participation des députés SEC'), el('span', 'participation-sous', `${total} scrutins · ${lignes.length} députés`));
                        const chevron = el('span', 'participation-chevron');
                        chevron.setAttribute('aria-hidden', 'true');
                        chevron.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
                        resume.append(chevron);
                        blocPart.append(resume);
                        const contenu = el('div', 'participation-contenu');
                        const ul = el('ul', 'participation-liste');
                        lignes.forEach(([nom, n]) => {
                            const li = el('li', 'participation-ligne');
                            li.append(el('span', 'part-nom', nom));
                            const barre = el('span', 'part-barre');
                            const rempli = el('span', 'part-rempli');
                            rempli.style.width = Math.round((n / total) * 100) + '%';
                            barre.append(rempli);
                            li.append(barre);
                            const nb = el('span', 'part-nb');
                            nb.append(el('strong', '', `${n}/${total}`), document.createTextNode(` · ${Math.round((n / total) * 100)} %`));
                            li.append(nb);
                            ul.append(li);
                        });
                        contenu.append(ul, el('p', 'participation-note', 'Un vote par procuration compte comme une participation. Source : scrutins publics de L’Hémicycle.'));
                        blocPart.append(contenu);
                        blocPart.hidden = false;
                    }
                }

                // Une seule séance ouverte à la fois
                blocs.forEach(bloc => {
                    bloc.addEventListener('toggle', () => {
                        if (!bloc.open) return;
                        blocs.forEach(autre => { if (autre !== bloc && autre.open) autre.open = false; });
                    });
                });

                // Message si le filtre ne laisse aucun scrutin
                const vide = el('p', 'votes-vide');
                vide.hidden = true;
                liste.append(vide);

                // Filtres Tout / Textes / Amendements / Motions
                const filtres = document.getElementById('votes-filtres');
                function appliquerFiltre(type) {
                    let seancesVisibles = 0;
                    blocs.forEach(bloc => {
                        let visibles = 0;
                        bloc.querySelectorAll('.vote-card').forEach(c => {
                            const ok = type === 'tout' || c.dataset.type === type;
                            c.hidden = !ok;
                            if (ok) visibles++;
                        });
                        bloc.hidden = visibles === 0;
                        if (visibles) seancesVisibles++;
                        majBilan(bloc);
                    });
                    // Ferme tout, puis ouvre la première séance qui correspond au filtre
                    blocs.forEach(b => { b.open = false; });
                    if (type !== 'tout') {
                        const premiere = blocs.find(b => !b.hidden);
                        if (premiere) {
                            premiere.open = true;
                            premiere.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                        }
                    }
                    vide.hidden = seancesVisibles > 0;
                    vide.textContent = seancesVisibles > 0 ? '' : 'Aucun scrutin pour ce filtre.';
                }
                if (filtres) {
                    filtres.hidden = false;
                    filtres.querySelectorAll('button[data-filtre]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            filtres.querySelectorAll('button[data-filtre]').forEach(b => {
                                const actif = b === btn;
                                b.classList.toggle('actif', actif);
                                b.setAttribute('aria-pressed', String(actif));
                            });
                            appliquerFiltre(btn.dataset.filtre);
                        });
                    });
                    appliquerFiltre('tout');
                }

                // Lien direct vers une séance : /votes/#seance-2026-12-13
                if (location.hash) {
                    let cible = null;
                    try { cible = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
                    if (cible && cible.classList.contains('vote-seance-bloc')) {
                        cible.open = true;
                        setTimeout(() => cible.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
                    }
                }
            }
        })
        .catch(() => {
            const apercu = document.getElementById('votes-apercu');
            if (apercu) message(apercu, 'Les votes n’ont pas pu être chargés.');
            const liste = document.getElementById('votes-liste');
            if (liste) message(liste, 'Les votes n’ont pas pu être chargés.');
        });
})();
