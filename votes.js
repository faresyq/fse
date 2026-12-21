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
        const sec = scrutin.sec || { pour: 0, contre: 0, abstention: 0, votes: [] };
        const blocSec = el('div', 'vote-sec');
        const secTete = el('div', 'vote-sec-tete');
        secTete.append(el('span', 'vote-sec-titre', 'Vote du groupe SEC'));
        secTete.append(el('span', 'vote-sec-resume', `Pour ${sec.pour} · Contre ${sec.contre} · Abstention ${sec.abstention}`));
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

            // ----- Aperçu sur l'accueil : les 3 derniers scrutins -----
            const apercu = document.getElementById('votes-apercu');
            if (apercu) {
                apercu.textContent = '';
                if (!scrutins.length) {
                    message(apercu, 'Aucun vote publié pour le moment.');
                } else {
                    scrutins.slice(0, 3).forEach(s => apercu.append(creerCarte(s, couleurs, false)));
                }
            }

            // ----- Page /votes/ : tous les scrutins, groupés par séance -----
            const liste = document.getElementById('votes-liste');
            if (liste) {
                liste.textContent = '';
                if (!scrutins.length) {
                    message(liste, 'Aucun vote publié pour le moment.');
                    return;
                }
                const blocs = [];
                let blocCourant = null;
                scrutins.forEach(s => {
                    if (!blocCourant || blocCourant.seance !== s.seance) {
                        const bloc = el('section', 'vote-seance-bloc');
                        const titre = el('h2', 'vote-seance-titre');
                        titre.append(document.createTextNode(s.seance || 'Séance'), el('span', 'vote-seance-nb'));
                        bloc.append(titre);
                        const cartes = el('div', 'votes-liste-interne');
                        bloc.append(cartes);
                        liste.append(bloc);
                        blocCourant = { seance: s.seance, bloc, cartes };
                        blocs.push(blocCourant);
                    }
                    blocCourant.cartes.append(creerCarte(s, couleurs, true));
                });
                // Filtres Tout / Textes / Amendements / Motions
                const filtres = document.getElementById('votes-filtres');
                function appliquerFiltre(type) {
                    document.querySelectorAll('.vote-seance-bloc').forEach(bloc => {
                        let visibles = 0;
                        bloc.querySelectorAll('.vote-card').forEach(c => {
                            const ok = type === 'tout' || c.dataset.type === type;
                            c.hidden = !ok;
                            if (ok) visibles++;
                        });
                        bloc.hidden = visibles === 0;
                        const nb = bloc.querySelector('.vote-seance-nb');
                        if (nb) nb.textContent = visibles + (visibles > 1 ? ' scrutins' : ' scrutin');
                    });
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
            }
        })
        .catch(() => {
            const apercu = document.getElementById('votes-apercu');
            if (apercu) message(apercu, 'Les votes n’ont pas pu être chargés.');
            const liste = document.getElementById('votes-liste');
            if (liste) message(liste, 'Les votes n’ont pas pu être chargés.');
        });
})();
