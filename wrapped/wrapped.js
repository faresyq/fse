// ===== FSE WRAPPED 2026 — MOTEUR DES 15 SCÈNES =====
// Lit /wrapped.json (généré par scripts/maj-wrapped.mjs) et construit un récit « story » :
// navigation (boutons, flèches, clavier, balayage), lecture automatique avec pause,
// barre de progression segmentée, compteurs animés et partage.
// Aucune dépendance externe ; tout est calculé à partir des données publiques de L’Hémicycle.
(function () {
    'use strict';

    const page = document.getElementById('page');
    const cadre = document.getElementById('cadre');
    const scenesEl = document.getElementById('scenes');
    const progres = document.getElementById('progres');
    const compteur = document.getElementById('compteur');
    const annonce = document.getElementById('annonce');
    const btnPrec = document.getElementById('btn-prec');
    const btnSuiv = document.getElementById('btn-suiv');
    const btnPause = document.getElementById('btn-pause');
    const flechePrec = document.getElementById('fleche-prec');
    const flecheSuiv = document.getElementById('fleche-suiv');
    const icoPlay = document.getElementById('ico-play');
    const icoPause = document.getElementById('ico-pause');
    const icoReplay = document.getElementById('ico-replay');
    const btnAnim = document.getElementById('btn-anim');

    // Animations activées par défaut ; le bouton « Animations » du Wrapped permet de les couper
    // (le choix est gardé dans le stockage local du navigateur).
    let reduit = false;
    try { reduit = window.localStorage.getItem('fse_wrapped_animations') === 'reduced'; } catch (e) {}

    let W = null;
    let scenes = [];
    let segs = [];
    let index = 0;
    let enPause = true;
    let ecoule = 0;
    let dernier = 0;
    let raf = 0;

    // ----- Petits utilitaires -----
    const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ESCAPES[c]); }
    function nf(x, d = 0) {
        const n = Number(x);
        if (!Number.isFinite(n)) return '';
        return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
    }
    function ord(n) { return `${n}${Number(n) === 1 ? 'er' : '<sup>e</sup>'}`; }
    function dLong(iso, premier = false) {
        if (!iso) return '';
        const dt = new Date(iso + 'T12:00:00');
        if (Number.isNaN(dt.getTime())) return '';
        let s = dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        if (premier && iso.slice(8, 10) === '01') s = s.replace(/^1(?=\s)/, '1er');
        return s;
    }
    function dMoisJour(iso) {
        if (!iso) return '';
        const dt = new Date(iso + 'T12:00:00');
        if (Number.isNaN(dt.getTime())) return '';
        return dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    }
    function sansAnnee(iso) { return dLong(iso).replace(/\s\d{4}$/, ''); }
    function sansAnneePremier(iso) { return dLong(iso, true).replace(/\s\d{4}$/, ''); }
    function pluriel(n, un, plusieurs) { return Number(n) > 1 ? plusieurs : un; }
    function quandCourt(a) {
        let q = String(a.quand || '').replace(/\s\d{4}$/, '');
        if (a.sigle === 'IRL') q = q.replace(/^créé le/, 'créée le');
        return q;
    }

    // ----- Couleurs : lisibilité sur fond sombre ou clair -----
    function hexRgb(hex) {
        let h = String(hex || '').trim().replace('#', '');
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        if (!/^[0-9a-f]{6}$/i.test(h)) return [136, 136, 136];
        const n = parseInt(h, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    function luminance(hex) {
        const [r, g, b] = hexRgb(hex).map(v => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function texteSur(hex) { return luminance(hex) > 0.42 ? '#20100c' : '#ffffff'; }
    // Éclaircit une couleur trop sombre pour rester lisible sur un fond foncé
    function affichage(hex, sombre) {
        if (!sombre) return hex;
        if (luminance(hex) >= 0.12) return hex;
        const [r, g, b] = hexRgb(hex);
        const k = 0.44;
        const m = v => Math.round(v + (255 - v) * k);
        return '#' + [m(r), m(g), m(b)].map(v => v.toString(16).padStart(2, '0')).join('');
    }

    // ================================================================
    // CONSTRUCTION DES SCÈNES
    // ================================================================
    function construireScenes(w) {
        const liste = [];

        // ---------- 0. COUVERTURE ----------
        liste.push({
            id: 'couverture',
            classe: 'couverture',
            theme: 'rouge',
            encre: 'clair',
            duree: 0,
            titre: 'FSE Wrapped 2026',
            html: `
                <div class="cv-logo"><img src="/logo-fse-160.webp" alt="Logo FSE" width="72" height="72" onerror="this.onerror=null;this.src='/logo-fse-160.jpg'"></div>
                <div class="cv-bloc">
                    <p class="pill">Rétrospective 2026 · Données publiques de L’Hémicycle</p>
                    <h1 class="cv-titre"><span class="cv-wrapped">Wrapped</span><span class="cv-annee texte-degrade">${esc(w.annee)}</span></h1>
                    <p class="cv-sous">Ton année à L’Hémicycle.</p>
                </div>
                <p class="cv-texte">${w.legislatures.length} législatures, ${w.electionsDirectoriales.nbPartis} partis, ${w.votes.total} votes, ${w.textes.total} textes… et un nouveau Premier secrétaire.</p>
                <div class="cv-actions">
                    <button type="button" class="btn btn-principal" id="btn-lancer">Lancer le Wrapped <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg></button>
                    <span class="cv-aide"><span data-nb-scenes>15</span> scènes · 2 minutes · glisse ou utilise les flèches</span>
                </div>`
        });

        // ---------- 1. LA FSE EN CHIFFRES ----------
        const maxAdh = Math.max(...w.fse.classement.map(p => p.adherents), 1);
        const lignesClassement = w.fse.classement.map((p, i) => {
            const c = p.couleur || '#888888';
            return `<div class="cl-ligne${p.nous ? ' nous' : ''}" role="listitem" aria-label="${esc(p.nom)} : ${nf(p.adherents)} adhérents${p.nous ? ', notre parti' : ''}">
                <span class="cl-sigle" style="--c:${esc(c)};--txt:${texteSur(c)}" title="${esc(p.nom)}">${esc(p.sigle)}</span>
                <span class="cl-barre" aria-hidden="true"><i style="--v:${(p.adherents / maxAdh).toFixed(3)};--c:${esc(c)};--i:${i}"></i></span>
                <b>${nf(p.adherents)}</b>
            </div>`;
        }).join('');
        liste.push({
            id: 'fse',
            theme: 'rouge',
            encre: 'clair',
            duree: 10000,
            titre: 'La FSE en chiffres',
            html: `
                <p class="surtitre">Chapitre 1 · La FSE</p>
                <h2 class="titre">La FSE, en chiffres.</h2>
                <div class="vedette">
                    <span class="gegant" data-compteur="${w.fse.adherents}">${nf(w.fse.adherents)}</span>
                    <div class="vedette-droite"><strong>adhérents</strong><span>${ord(w.fse.rang)} parti sur ${w.fse.nbPartis}</span><small>${nf(w.fse.part, 1)} % des adhérents</small></div>
                </div>
                <p class="chapo">À l’Assemblée, la FSE compte <strong>${w.fse.deputes} députés</strong>, dont ${w.fse.groupe.membresFse} au groupe <strong>${esc(w.fse.groupe.sigle)}</strong>.</p>
                <div class="classement" role="list" aria-label="Classement des partis par nombre d’adhérents">${lignesClassement}</div>
                <p class="source">Adhérents au ${esc(w.arretFr)} (site Parti) · ${nf(w.fse.totalAdherents)} adhérents dans les ${w.fse.nbPartis} partis.</p>`
        });

        // ---------- 2. TYRPTOBUBALL, ÉLU DÈS LE 1ER TOUR ----------
        const ed = w.electionsDirectoriales;
        const ev = w.fse.electionDirectoriale;
        if (ev) {
            const points = Array.from({ length: ev.exprimes }, (_, i) => `<span style="--d:${(0.35 + i * 0.055).toFixed(2)}s"></span>`).join('');
            liste.push({
                id: 'trypto',
                theme: 'rose',
                encre: 'clair',
                duree: 10000,
                titre: 'TryptoBuball élu Premier secrétaire',
                html: `
                    <p class="surtitre">${esc(dLong(ev.date, true))} · Élection directoriale</p>
                    <h2 class="titre">${esc(ev.elu)}, élu dès le premier tour.</h2>
                    <div class="bulletin">
                        <div class="bul-entete"><span>FSE · Premier secrétaire</span><span>Scrutin n°${esc(ev.scrutinId)}</span></div>
                        <div class="bul-corps">
                            <p class="bul-bonjour">Résultat du scrutin</p>
                            <p class="bul-nom">${esc(ev.elu)}</p>
                            <div class="bul-score"><span class="gegant" data-compteur="${ev.voix}">${ev.voix}</span><span class="bul-sur">/ ${ev.exprimes}</span></div>
                            <p class="bul-suffrages">voix · ${nf(ev.part, 0)} % des suffrages exprimés</p>
                            <div class="bul-points" aria-hidden="true">${points}</div>
                        </div>
                        <div class="bul-pied">
                            <span><strong>${ev.bulletins}</strong> votants sur ${ev.electeurs} électeurs</span>
                            <span><strong>${nf(ev.taux, 0)} %</strong> de participation</span>
                        </div>
                    </div>
                    <p class="chapo">${ev.candidats.length === 1 ? 'Candidat unique, ' : ''}<strong>${esc(ev.elu)}</strong> devient le Premier secrétaire de la Fédération Socialiste et Écologiste.</p>
                    <p class="source">Élection directoriale FSE du ${esc(dLong(ev.date, true))} (premier tour) · ${ev.blancs} ${pluriel(ev.blancs, 'bulletin blanc', 'bulletins blancs')} · API Parti.</p>`
            });
        }

        // ---------- 3. LES ÉLECTIONS DIRECTRORIALES DE TOUS LES PARTIS ----------
        if (ed && ed.parParti.length) {
            const cartes = ed.parParti.map((p, i) => {
                const c = affichage(p.couleur, true);
                const estFse = p.parti === 'FSE';
                const detail = p.secondTour ? `2e tour · ${p.voix}/${p.exprimes}` : `1er tour · ${p.voix}/${p.exprimes}`;
                const complement = estFse ? 'notre parti' : (p.complement || '');
                return `<div class="carte-parti${estFse ? ' nous' : ''}" style="--c:${c};--i:${i}" title="${esc(p.nomParti)}">
                    <span class="cp-sigle" style="--txt:${texteSur(c)}">${esc(p.parti)}</span>
                    <span class="cp-txt"><strong>${esc(p.elu)}</strong><small>${esc(detail)}</small>${complement ? `<em>${esc(complement)}</em>` : ''}</span>
                </div>`;
            }).join('');
            const duels = ed.duelsUneVoix.map(d => `${esc(d.parti)} (${d.voixGagnant}-${d.voixPerdant}${d.secondTour ? ' au 2e tour' : ''})`).join(', ');
            const unanimes = ed.unanimes.map(u => `${esc(u.elu)} (${u.voix}/${u.exprimes}${u.blancs ? `, ${u.blancs} blancs` : ''})`).join(', ');
            // Exactitude : le 1er novembre, 7 partis ont élu leur directeur ; le Front Communard a eu besoin
            // d'un 2e tour, puis deux élections partielles ont complété le mois (11 scrutins au total).
            const seconds = ed.parParti.filter(p => p.secondTour);
            const directs = ed.parParti.length - seconds.length;
            const partielles = ed.parParti.filter(p => /^partielle/i.test(p.complement || '')).length;
            const minuscule = n => String(n || '').replace(/^Les /, 'les ').replace(/^Le /, 'le ').replace(/^La /, 'la ');
            const secondsTxt = seconds.map(p => minuscule(p.nomParti || p.parti)).join(', ');
            const chapoDir = `En novembre, les ${ed.nbPartis} partis ont élu leur directeur : ${directs} dès le 1er tour${secondsTxt ? `, ${secondsTxt} au 2e tour` : ''}${partielles ? `, puis ${partielles === 2 ? 'deux' : partielles} ${pluriel(partielles, 'partielle', 'partielles')}` : ''}. <strong>${ed.nbScrutins} scrutins</strong> en ${ed.nbDates} dimanches.`;
            liste.push({
                id: 'directoriales',
                theme: 'nuit',
                encre: 'clair',
                duree: 12000,
                titre: 'Les élections directoriales de novembre',
                html: `
                    <p class="surtitre">Novembre 2026 · Tous les partis</p>
                    <h2 class="titre">${ed.nbPartis} partis ont élu leur chef.</h2>
                    <p class="chapo">${chapoDir}</p>
                    <div class="grille-partis" role="list" aria-label="Les ${ed.parParti.length} partis et leurs dirigeants élus en novembre 2026">${cartes}</div>
                    <p class="source">Duels à une voix près : ${duels || 'aucun'}. Élus à 100 % des suffrages exprimés : ${unanimes || 'aucun'}.</p>`
            });
        }

        // ---------- 4. LES ÉLECTIONS LÉGISLATIVES DU 29 NOVEMBRE ----------
        const L = w.legislatives;
        if (L && L.listes && L.listes.length) {
            let d = 0;
            // Certaines couleurs (jaune très pâle) manquent de contraste sur le fond papier : on les cerne d'un liseré sombre
            const estPale = l => luminance(l.couleur) > 0.55;
            const carres = L.listes.map(l => Array.from({ length: l.sieges }, () => `<span class="siege-carre${estPale(l) ? ' pale' : ''}" style="--c:${esc(l.couleur)};--d:${d++}" aria-hidden="true"></span>`).join('')).join('');
            const legende = L.listes.map(l => `<li class="leg-ligne" style="--c:${esc(l.couleur)}" title="${esc(l.nom)}">
                <span class="leg-dot${estPale(l) ? ' pale' : ''}" aria-hidden="true"></span>
                <span class="ll-nom">${esc(l.nom)}</span>
                <span class="ll-voix">${l.votes} v. · ${nf(l.pourcent, 1)} %</span>
                <span class="ll-sieges">${l.sieges} <small>siège${l.sieges > 1 ? 's' : ''}</small></span>
            </li>`).join('');
            const tete = L.listes[0];
            const autreTirage = L.tirage ? L.tirage.listes.filter(n => n !== L.tirage.gagnant)[0] : null;
            const ariaGrille = `Répartition des ${L.seats} sièges : ` + L.listes.map(l => `${l.nom}, ${l.sieges} sièges`).join(' ; ');
            const noteFse = L.elusFse && L.elusFse.elusFse && L.elusFse.elusFse.length
                ? `<p class="leg-note"><strong>${L.elusFse.elusFse.length} élus FSE</strong> sur la liste ${esc(L.elusFse.nom)} : ${esc(L.elusFse.elusFse.join(', '))}.</p>`
                : '';
            const tirageTxt = L.tirage
                ? ` · 1 siège attribué au tirage au sort : ${esc(L.tirage.gagnant)} devant ${esc(autreTirage || '')}`
                : '';
            liste.push({
                id: 'legislatives',
                theme: 'papier',
                encre: 'sombre',
                duree: 11000,
                titre: 'Les élections législatives du 29 novembre',
                html: `
                    <p class="surtitre">${esc(dLong(L.date, true))} · Élections législatives</p>
                    <h2 class="titre">La gauche en tête.</h2>
                    <div class="legis-vedette">
                        <div class="lv-gauche">
                            <span class="gegant" data-compteur="${tete.sieges}">${tete.sieges}</span>
                            <span class="lv-unite"><strong>sièges</strong><small>pour l’Union Socialiste<br>Écologiste et Communard</small></span>
                        </div>
                        <div class="lv-score"><strong data-compteur="${tete.pourcent}" data-decimal="1">${nf(tete.pourcent, 1)}</strong><span>% des voix</span></div>
                    </div>
                    <div class="grille-sieges" role="img" aria-label="${esc(ariaGrille)}">${carres}</div>
                    <ul class="legende-legis" aria-label="Résultats par liste">${legende}</ul>
                    ${noteFse}
                    <p class="source">${L.voters} votants · ${L.expressed} suffrages exprimés · ${L.blank} blancs · ${L.candidatsTotal} candidats · ${L.elusTotal} élus et ${L.siegesVacants} sièges vacants${tirageTxt}.</p>`
            });
        }

        // ---------- 5. TROIS LÉGISLATURES EN 2026 ----------
        const legs = w.legislatures;
        if (legs && legs.length) {
            const couleurs = ['#ffd166', '#ff8a5c', '#4ade80'];
            const items = legs.map((l, i) => {
                const groupesPolitiques = l.groupes.filter(g => g.sigle !== 'NI');
                const plusGrand = groupesPolitiques.slice().sort((a, b) => b.sieges - a.sieges)[0] || { sigle: '?', nom: '?', sieges: 0 };
                // On ne mélange pas l'instantané (groupes du snapshot + non-inscrits = total des sièges)
                // et les groupes apparus ou disparus en cours de législature (champ « autres »).
                const groupesTxt = groupesPolitiques.length;
                let phrase;
                if (i === 0) {
                    phrase = `${groupesTxt} groupes et ${l.nbNonInscrits} non-inscrits · ${esc(plusGrand.nom)} domine avec ${plusGrand.sieges} sièges.`;
                } else if (l.autres && l.autres.length) {
                    const quand = String(l.note || '').replace(/^Aux scrutins du /, 'au ').replace(/\s\d{4}.*$/, '');
                    const autresTxt = l.autres.map(a => `${esc(a.sigle)} (${a.sieges} sièges, ${esc(quandCourt(a))})`).join(' · ');
                    phrase = `${groupesTxt} groupes et ${l.nbNonInscrits} non-inscrits ${esc(quand)} (${l.total} sièges) · ${esc(plusGrand.nom)} en tête (${plusGrand.sieges} sièges) · ${autresTxt}.`;
                } else {
                    const secLeg = w.fse && w.fse.groupe ? w.fse.groupe.sieges : null;
                    phrase = `${groupesTxt} groupes et ${l.nbNonInscrits} non-inscrits · le ${esc(plusGrand.sigle)} est le plus nombreux (${plusGrand.sieges} sièges)${secLeg ? `, le SEC en compte ${secLeg}` : ''}.`;
                }
                const badge = l.active ? `En cours · ${l.nbTextes} textes` : `${l.nbTextes} textes`;
                return `<li style="--c:${couleurs[i % couleurs.length]};--i:${i}">
                    <span class="fr-date">${esc(dLong(l.debut, true))} → ${esc(dLong(l.fin))}</span>
                    <div class="fr-titre"><h3>${esc(l.nom)}</h3><span class="fr-badge${l.active ? ' en-cours' : ''}">${esc(badge)}</span></div>
                    <p>${phrase}</p>
                </li>`;
            }).join('');
            liste.push({
                id: 'legislatures',
                theme: 'vert',
                encre: 'clair',
                duree: 10000,
                titre: 'Trois législatures en 2026',
                html: `
                    <p class="surtitre">Juillet 2026 → janvier 2027</p>
                    <h2 class="titre">Trois Assemblées en une seule année.</h2>
                    <p class="chapo">L’Hémicycle a changé trois fois de législature en 2026. Chacune a ses groupes, ses textes et son ambiance.</p>
                    <ol class="frise">${items}</ol>
                    <p class="source">${legs.map(l => l.nbTextes).join(' + ')} textes déposés selon leur législature · votes publiés à partir du ${esc(dLong(w.votes.periode.debut, true))}.</p>`
            });
        }

        // ---------- 6-8. LES GROUPES DES TROIS LÉGISLATURES ----------
        function lignesGroupes(leg, theme, opts) {
            const sombre = theme !== 'papier';
            const max = Math.max(...leg.groupes.map(g => g.sieges), 1);
            return leg.groupes.map((g, i) => {
                const c = affichage(g.couleur, sombre);
                const pale = !sombre && luminance(g.couleur) > 0.55 ? ' class="pale"' : '';
                const fort = opts.fort === g.sigle;
                const badge = fort && opts.badge ? `<em class="gl-badge">${esc(opts.badge)}</em>` : '';
                return `<div class="gl-ligne${fort ? ' fort' : ''}${g.sigle === 'NI' ? ' ni' : ''}" role="listitem" style="--c:${c};--i:${i}" title="${esc(g.nom)}${g.president ? ' · prés. ' + esc(g.president) : ''}">
                    <span class="gl-sigle" style="--c:${c};--txt:${texteSur(c)}">${esc(g.sigle)}</span>
                    <span class="gl-txt"><strong>${esc(g.nom)}</strong>${badge}</span>
                    <span class="gl-barre" aria-hidden="true"><i${pale} style="--v:${(g.sieges / max).toFixed(3)};--i:${i}"></i></span>
                    <b class="gl-nb">${g.sieges}</b>
                </div>`;
            }).join('');
        }
        function blocAutres(leg, theme) {
            if (!leg.autres || !leg.autres.length) return '';
            const sombre = theme !== 'papier';
            const lignes = leg.autres.map(a => {
                const c = affichage(a.couleur, sombre);
                return `<div class="ag-ligne"><span class="gl-sigle" style="--c:${c};--txt:${texteSur(c)}">${esc(a.sigle)}</span><span><strong>${esc(a.nom)}</strong> · ${a.sieges} sièges · ${esc(quandCourt(a))}</span></div>`;
            }).join('');
            return `<div class="autres-groupes"><p class="ag-titre">En cours de législature</p>${lignes}</div>`;
        }

        const leg1 = legs.find(l => l.id === 1) || legs[0];
        const leg2 = legs.find(l => l.id === 3) || legs[1];
        const leg3 = legs.find(l => l.id === 4) || legs[legs.length - 1];

        if (leg1) {
            const pg = leg1.groupes.filter(g => g.sigle !== 'NI').slice().sort((a, b) => b.sieges - a.sieges)[0];
            const nbG = leg1.groupes.filter(g => g.sigle !== 'NI').length;
            liste.push({
                id: 'groupes-ire',
                theme: 'bleu',
                encre: 'clair',
                duree: 9000,
                titre: 'Les groupes de la Ire législature',
                html: `
                    <p class="surtitre">${esc(sansAnnee(leg1.debut))} → ${esc(dLong(leg1.fin))}</p>
                    <h2 class="titre">I<sup>re</sup> législature</h2>
                    <p class="chapo">La première Assemblée de l’année. <strong>${esc(pg.nom)}</strong> domine largement avec ${pg.sieges} sièges sur ${leg1.total}.</p>
                    <div class="groupes-liste" role="list" aria-label="Groupes de la Ire législature">${lignesGroupes(leg1, 'bleu', { fort: pg.sigle })}</div>
                    <p class="source">${nbG} groupes + ${leg1.nbNonInscrits} non-inscrits · ${leg1.total} membres · ${leg1.nbTextes} textes déposés · aucun vote publié en ligne pour cette législature.</p>`
            });
        }

        if (leg2) {
            const gp = leg2.groupes.filter(g => g.sigle !== 'NI');
            const pg = gp.slice().sort((a, b) => b.sieges - a.sieges)[0];
            // Instantané des scrutins du 22 novembre : groupes du snapshot + non-inscrits = total des sièges.
            // Les groupes « en cours de législature » (UFL, IRL) sont présentés à part, hors addition.
            const quand2 = String(leg2.note || '').replace(/^Aux scrutins du /, 'au ').replace(/\s\d{4}.*$/, '').trim();
            const quand2Txt = quand2 ? ` ${quand2}` : '';
            liste.push({
                id: 'groupes-iie',
                theme: 'prune',
                encre: 'clair',
                duree: 10000,
                titre: 'Les groupes de la IIe législature',
                html: `
                    <p class="surtitre">${esc(sansAnnee(leg2.debut))} → ${esc(dLong(leg2.fin))}</p>
                    <h2 class="titre">II<sup>e</sup> législature :<br>l’ère de <em>Nouvelle Ère</em>.</h2>
                    <p class="chapo">${gp.length} groupes${esc(quand2Txt)} et une Assemblée qui bouge : <strong>${esc(pg.nom)}</strong> arrive en tête avec ${pg.sieges} sièges.</p>
                    <div class="groupes-liste" role="list" aria-label="Groupes de la IIe législature${esc(quand2Txt)}">${lignesGroupes(leg2, 'prune', { fort: pg.sigle, badge: '1er groupe' })}</div>
                    ${blocAutres(leg2, 'prune')}
                    <p class="source">${esc(leg2.note)} ${gp.length} groupes + ${leg2.nbNonInscrits} non-inscrits = ${leg2.total} sièges · ${leg2.nbTextes} textes déposés · ${leg2.nbScrutins} scrutins publiés.</p>`
            });
        }

        if (leg3) {
            const gp = leg3.groupes.filter(g => g.sigle !== 'NI');
            const pg = gp.slice().sort((a, b) => b.sieges - a.sieges)[0];
            const nbG = gp.length + (leg3.autres ? leg3.autres.length : 0);
            const sec = w.fse.groupe;
            const rep = (w.fse.repartitionDeputes || []).map(r => r.sigle === 'NI'
                ? `${r.n} non-inscrit${r.n > 1 ? 's' : ''}`
                : `${r.n} au ${esc(r.sigle)}`).join(', ');
            liste.push({
                id: 'groupes-iiie',
                theme: 'papier',
                encre: 'sombre',
                duree: 12000,
                titre: 'Les groupes de la IIIe législature',
                html: `
                    <p class="surtitre">Depuis le ${esc(dLong(leg3.debut, true))}</p>
                    <h2 class="titre">III<sup>e</sup> législature :<br>le <span class="rouge">SEC</span> est là.</h2>
                    <p class="chapo">${leg3.total} députés, ${nbG} groupes et ${leg3.nbNonInscrits} non-inscrits. Le ${esc(pg.sigle)} est le plus nombreux (${pg.sieges} sièges) ; le groupe SEC en compte ${sec.sieges}.</p>
                    <div class="groupes-liste" role="list" aria-label="Groupes de la IIIe législature">${lignesGroupes(leg3, 'papier', { fort: 'SEC', badge: 'FSE' })}</div>
                    <div class="sec-dans-leg">
                        <p class="sdl-titre">La FSE à l’Assemblée</p>
                        <p class="sdl-ligne"><strong>${w.fse.deputes} députés FSE</strong> : ${rep}.</p>
                        <p class="sdl-ligne">Le groupe SEC est présidé par <strong>${esc(sec.president || '—')}</strong>.</p>
                    </div>
                    <p class="source">${esc(leg3.note)} ${nbG} groupes + ${leg3.nbNonInscrits} non-inscrits · ${leg3.nbTextes} textes déposés · ${leg3.nbScrutins} scrutins publiés.</p>`
            });
        }

        // ---------- 9. LES VOTES DE L'ANNÉE ----------
        const v = w.votes;
        if (v && v.total) {
            const tri = v.parType || {};
            liste.push({
                id: 'votes',
                theme: 'rouge',
                encre: 'clair',
                duree: 10000,
                titre: 'Les votes de l’année',
                html: `
                    <p class="surtitre">${esc(dLong(v.periode.debut, true))} → ${esc(dLong(v.periode.fin))}</p>
                    <h2 class="titre">L’Assemblée a voté <em>${v.total} fois</em>.</h2>
                    <div class="votes-duel">
                        <div class="sd-bloc adoptes"><strong data-compteur="${v.adoptes}">${v.adoptes}</strong><span>scrutins adoptés</span></div>
                        <div class="sd-bloc rejetes"><strong data-compteur="${v.rejetes}">${v.rejetes}</strong><span>scrutins rejetés</span></div>
                    </div>
                    <div class="barre-duel" role="img" aria-label="${v.adoptes} scrutins adoptés, ${v.rejetes} scrutins rejetés">
                        <i style="flex:${v.adoptes};background:#4ade80;--i:0"></i><i style="flex:${v.rejetes};background:#ff5d6e;--i:1"></i>
                    </div>
                    <div class="votes-trois">
                        <div style="--c:#4ade80"><strong data-compteur="${v.pour}">${nf(v.pour)}</strong><span>votes pour</span></div>
                        <div style="--c:#ff5d6e"><strong data-compteur="${v.contre}">${nf(v.contre)}</strong><span>votes contre</span></div>
                        <div style="--c:#ffd166"><strong data-compteur="${v.abstentions}">${nf(v.abstentions)}</strong><span>abstentions</span></div>
                    </div>
                    <p class="chapo"><strong>${nf(v.bulletins)} bulletins</strong> dépouillés et <strong>${nf(v.participationMoyenne, 1)} %</strong> de participation moyenne. ${tri.amendement || 0} amendements, ${tri.texte || 0} votes sur l’ensemble, ${tri.motion || 0} motions de rejet préalable.</p>
                    <p class="source">Du ${esc(dLong(v.periode.debut, true))} au ${esc(dLong(v.periode.fin))} · de ${v.votantsMin} à ${v.votantsMax} votants par scrutin · ${v.parLegislature[1] ? v.parLegislature[1].n : 0} scrutins sous la IIe législature, ${v.parLegislature[2] ? v.parLegislature[2].n : 0} sous la IIIe.</p>`
            });
        }

        // ---------- 10. LE SCRUTIN LE PLUS SERRÉ ----------
        const s = v && v.scrutinLePlusSerre;
        if (s) {
            const secG = s.groupes.find(g => g.sigle === 'SEC');
            const pn = v.plusNet;
            const pp = v.plusParticipatif;
            const texteTitre = s.texte ? s.texte.titre.replace(/^Proposition de loi /, 'PPL ') : '';
            const sujet = /^Amendement/i.test(s.titre) ? `L’${esc(s.titre.toLowerCase())}` : `Le ${esc(s.titre.toLowerCase())}`;
            const abstTxt = s.abstentions ? `, ${s.abstentions} abstention${s.abstentions > 1 ? 's' : ''}` : '';
            const phrase = s.adopte
                ? `${sujet} à la <strong>${esc(texteTitre)}</strong> passe avec <strong>une voix d’avance</strong> : ${s.pour} contre ${s.contre}${abstTxt}.`
                : `${sujet} à la <strong>${esc(texteTitre)}</strong> est rejeté à une voix près : ${s.pour} pour, ${s.contre} contre${abstTxt}.`;
            const secTxt = secG ? ` Le SEC vote pour, ${secG.pour} sur ${secG.pour + secG.contre + secG.abstention}.` : '';
            const classes = [
                pn ? `<li><strong>Le plus net :</strong> ${pn.pour} pour, ${pn.contre} contre (${esc(dMoisJour(pn.date))}).</li>` : '',
                pp ? `<li><strong>Le plus suivi :</strong> ${pp.votants} votants sur ${pp.inscrits} (${esc(dMoisJour(pp.date))}).</li>` : '',
                `<li><strong>${esc(s.objet)}</strong> · ${s.votants} votants sur ${s.inscrits}.</li>`
            ].filter(Boolean).join('');
            liste.push({
                id: 'serre',
                theme: 'or',
                encre: 'sombre',
                duree: 11000,
                titre: 'Adopté à une voix',
                html: `
                    <p class="surtitre">${esc(dLong(s.date, true))} · Le scrutin le plus serré</p>
                    <h2 class="titre">${s.adopte ? 'Adopté à une voix.' : 'Rejeté à une voix.'}</h2>
                    <div class="serre-score">
                        <div class="ss-col ss-pour"><span class="gegant" data-compteur="${s.pour}">${s.pour}</span><span class="ss-label">pour</span></div>
                        <div class="ss-milieu"><strong>${s.abstentions}</strong><span>abstention${s.abstentions > 1 ? 's' : ''}</span></div>
                        <div class="ss-col ss-contre"><span class="gegant" data-compteur="${s.contre}">${s.contre}</span><span class="ss-label">contre</span></div>
                    </div>
                    <div class="serre-barre" role="img" aria-label="${s.pour} pour, ${s.contre} contre, ${s.abstentions} abstention${s.abstentions > 1 ? 's' : ''}">
                        <i style="flex:${Math.max(s.pour, 0.01)};background:#0b6b3a;--i:0"></i><i style="flex:${Math.max(s.contre, 0.01)};background:#b10f27;--i:1"></i>${s.abstentions ? `<i style="flex:${s.abstentions};background:#6b4a1e;--i:2"></i>` : ''}
                    </div>
                    <p class="chapo">${phrase}${secTxt}</p>
                    <ul class="serre-faits">
                        <li><strong>${v.nbASerres} scrutins</strong> se sont joués à une voix près cette année.</li>
                        ${classes}
                    </ul>
                    <p class="source">Scrutin n°${s.id} · ${esc(dLong(s.date, true))} · API Assemblée.</p>`
            });
        }

        // ---------- 11. LE GROUPE SEC ----------
        const sec = v && v.sec;
        if (sec) {
            const v45 = sec.votesCles.find(x => x.texte && x.texte.numero === '2026-45');
            const v46 = sec.votesCles.find(x => x.texte && x.texte.numero === '2026-46');
            const auteur46 = (w.textes.fse.find(b => b.numero === '2026-46') || {}).auteur || 'Farès';
            function carteVote(x, desc) {
                if (!x) return '';
                const g = x.groupes.find(y => y.sigle === 'SEC') || { pour: 0, contre: 0, abstention: 0 };
                const exprimes = g.pour + g.contre + g.abstention;
                const tag = x.adopte ? 'Adoptée' : 'Rejetée';
                return `<div class="sv-item">
                    <span class="sv-tag ${x.adopte ? 'gagne' : 'perdu'}">${tag}</span>
                    <p><strong>PPL n°${esc(x.texte ? x.texte.numero : '')}</strong> · ${desc}</p>
                    <span class="sv-detail">${x.pour} pour, ${x.contre} contre${x.abstentions ? `, ${x.abstentions} abstention${x.abstentions > 1 ? 's' : ''}` : ''} · SEC : ${g.pour} pour sur ${exprimes}</span>
                </div>`;
            }
            const noteRang = (rang, premier, quoi) => {
                if (rang === 1 || !premier) return `${ord(rang)} groupe ${quoi}`;
                return `${ord(rang)} groupe ${quoi}<br>(1er : ${esc(premier.sigle)}, ${nf(premier.valeur, 1)} %)`;
            };
            const cohTxt = noteRang(sec.rangCohesion, sec.premierCohesion, 'le plus soudé');
            const partTxt = noteRang(sec.rangParticipation, sec.premierParticipation, 'le plus présent');
            liste.push({
                id: 'sec',
                theme: 'vert',
                encre: 'clair',
                duree: 13000,
                titre: 'Le groupe SEC, soudé et présent',
                html: `
                    <p class="surtitre">Le groupe SEC à l’Assemblée</p>
                    <h2 class="titre">Le SEC, soudé et présent.</h2>
                    <p class="chapo">Présidé par <strong>${esc(w.fse.groupe.president || '—')}</strong>, le groupe SEC réunit <strong>${w.fse.groupe.sieges} députés</strong>, dont ${w.fse.groupe.membresFse} membres FSE.</p>
                    <div class="sec-duo">
                        <div class="sec-bloc">
                            <div class="sec-val"><span class="gegant" data-compteur="${sec.cohesion}" data-decimal="1">${nf(sec.cohesion, 1)}</span><span class="sec-pct">%</span></div>
                            <strong>de cohésion moyenne</strong>
                            <small>${cohTxt}</small>
                        </div>
                        <div class="sec-bloc">
                            <div class="sec-val"><span class="gegant" data-compteur="${sec.participation}" data-decimal="1">${nf(sec.participation, 1)}</span><span class="sec-pct">%</span></div>
                            <strong>de participation moyenne</strong>
                            <small>${partTxt}</small>
                        </div>
                    </div>
                    <div class="sec-tuiles">
                        <div><strong>${w.fse.groupe.sieges}</strong><span>députés au groupe</span></div>
                        <div><strong>${sec.parfaites}/${sec.scrutins}</strong><span>scrutins à l’unanimité</span></div>
                        <div><strong>${sec.pour} / ${sec.contre}</strong><span>votes pour / contre</span></div>
                        <div><strong>${w.fse.groupe.membresFse}</strong><span>députés FSE au SEC</span></div>
                    </div>
                    <div class="sec-votes">
                        ${carteVote(v45, 'négociation annuelle sur la rémunération en entreprise')}
                        ${carteVote(v46, `impôt plancher sur le patrimoine, porté par ${esc(auteur46)}`)}
                    </div>
                    <p class="source">${sec.scrutins} scrutins sous la IIIe législature · cohésion = part du vote majoritaire dans les suffrages exprimés du groupe · participation = suffrages exprimés / (exprimés + absents), moyenne par scrutin.</p>`
            });
        }

        // ---------- 12. LES TEXTES DE L'ANNÉE ----------
        const t = w.textes;
        if (t && t.total) {
            const d = t.detailStatuts || {};
            const segments = [
                { n: t.adoptes, c: '#4ade80', l: 'adoptés' },
                { n: t.rejetes, c: '#ff5d6e', l: 'rejetés' },
                { n: t.enCours, c: '#ffd166', l: 'en cours' },
                { n: t.ajournes, c: '#9aa7c7', l: 'ajourné' }
            ].filter(x => x.n > 0);
            const bande = segments.map((x, i) => `<i style="flex:${x.n};background:${x.c};--i:${i}"></i>`).join('');
            const legende = segments.map(x => `<li><span class="dot" style="background:${x.c}"></span><strong>${x.n}</strong> ${esc(x.l)}</li>`).join('');
            const frise = t.parLegislature.map(l => `<div><span>${esc(l.nom)}</span><strong>${l.n}</strong><span>textes déposés</span></div>`).join('');
            const b46 = t.fse.find(b => b.numero === '2026-46');
            const b52 = t.fse.find(b => b.numero === '2026-52');
            const pd = w.votes.plusDisputes && w.votes.plusDisputes[0];
            const cartesFse = [
                b46 ? `<div class="tf-carte"><span class="tf-num">${esc(b46.numero)}</span><div><strong>Impôt plancher sur le patrimoine</strong><small>${esc(b46.auteur)} · ${esc(b46.statutLibelle.toLowerCase())} le ${esc(sansAnnee(b46.vote))}</small></div></div>` : '',
                b52 ? `<div class="tf-carte"><span class="tf-num">${esc(b52.numero)}</span><div><strong>Chaussures inaptes à la conduite</strong><small>${esc(b52.auteur)} · ${b52.statut === 'published' ? 'en cours d’examen' : esc(b52.statutLibelle.toLowerCase())} (déposé le ${esc(sansAnnee(b52.date))})</small></div></div>` : ''
            ].join('');
            liste.push({
                id: 'textes',
                theme: 'encre',
                encre: 'clair',
                duree: 11000,
                titre: 'Les textes de l’année',
                html: `
                    <p class="surtitre">1er janvier → ${esc(w.arretFr)}</p>
                    <h2 class="titre">${t.total} textes déposés,<br><em>${t.adoptes} adoptés</em>.</h2>
                    <div class="textes-bande" role="img" aria-label="Sur ${t.total} textes : ${segments.map(x => `${x.n} ${x.l}`).join(', ')}">${bande}</div>
                    <ul class="textes-legende" aria-label="Textes par statut">${legende}</ul>
                    <div class="textes-frise" aria-label="Textes déposés par législature">${frise}</div>
                    <div class="textes-fse">
                        <p class="tf-titre">Textes portés par des députés du groupe SEC</p>
                        ${cartesFse}
                    </div>
                    <p class="source">${pd ? `Le plus disputé : la PPL n°${esc(pd.numero)} (${pd.nbScrutins} scrutins le ${esc(sansAnnee(pd.dates[0]))})` : ''}${d.adopted_referendum ? ` · ${d.adopted_referendum} propositions constitutionnelles adoptées par référendum` : ''}.</p>`
            });
        }

        // ---------- 13. LE CONGRÈS DE JANVIER 2027 ----------
        const cg = w.fse.congres;
        if (cg && cg.candidats && cg.candidats.length) {
            const chips = cg.candidats.map((n, i) => `<span class="cand-chip" role="listitem" style="--i:${i}">${esc(n)}</span>`).join('');
            const postes = cg.postes.map(p => `<div class="poste-ligne">
                <div><strong>${esc(p.titre)}</strong><span>${p.statut === 'candidatures' ? 'Candidatures ouvertes' : esc(p.statut)} · vote le ${esc(sansAnnee(p.vote))}</span></div>
                <b>${p.sieges} siège${p.sieges > 1 ? 's' : ''}</b>
            </div>`).join('');
            const candTxt = cg.candidats.length > 1
                ? `<strong>${cg.candidats.length} candidats</strong> sont déclarés pour le poste de Premier secrétaire au ${esc(w.arretFr)}.`
                : `<strong>1 candidat</strong> est déclaré pour le poste de Premier secrétaire au ${esc(w.arretFr)}.`;
            liste.push({
                id: 'congres',
                theme: 'rose',
                encre: 'clair',
                duree: 10000,
                titre: 'Le Congrès FSE de janvier 2027',
                html: `
                    <p class="surtitre">Rendez-vous · ${esc(dLong(cg.vote, true))}</p>
                    <h2 class="titre">Le Congrès FSE,<br>c’est pour bientôt.</h2>
                    <p class="chapo">Le ${esc(dLong(cg.vote, true))}, la FSE élit son Premier secrétaire, son Conseil national et sa Haute autorité. ${candTxt}</p>
                    <div class="cand-2027" role="list" aria-label="Candidats au poste de Premier secrétaire">${chips}</div>
                    <div class="postes-2027">${postes}</div>
                    <div class="rappel-2027">
                        <span><strong>${cg.electeurs ?? '—'}</strong> électeurs</span>
                        <span>Candidatures closes le <strong>${esc(sansAnneePremier(cg.candidaturesFin))}</strong></span>
                    </div>
                    <a class="btn btn-secondaire btn-large" href="https://parti.hemicycle.org/partis/federation-socialiste-et-ecologiste/elections" target="_blank" rel="noopener noreferrer">Suivre l’élection sur le site Parti <span aria-hidden="true">↗</span></a>
                    <p class="source">Données au ${esc(w.arretFr)}, avant la clôture des candidatures · la IIIe législature court jusqu’au ${esc(dLong(leg3 ? leg3.fin : '2027-01-31'))}.</p>`
            });
        }

        // ---------- 14. FIN ----------
        liste.push({
            id: 'final',
            classe: 'final',
            theme: 'rouge',
            encre: 'clair',
            duree: 0,
            titre: 'Fin du Wrapped',
            html: `
                <p class="surtitre">FSE Wrapped 2026 · Fin</p>
                <h2 class="titre final-titre"><span class="texte-degrade">${esc(w.annee)}</span>,<br>c’était ça.</h2>
                <p class="chapo">Merci d’avoir suivi L’Hémicycle avec nous. Rendez-vous en 2027 pour la suite.</p>
                <div class="final-chips">
                    <span><strong>${nf(w.fse.adherents)}</strong> adhérents</span>
                    <span><strong>1</strong> Premier secrétaire</span>
                    <span><strong>${w.legislatures.length}</strong> législatures</span>
                    <span><strong>${w.electionsDirectoriales.nbPartis}</strong> partis</span>
                    <span><strong>${w.votes.total}</strong> votes</span>
                    <span><strong>${w.textes.total}</strong> textes</span>
                </div>
                <div class="final-actions">
                    <button type="button" class="btn btn-principal" id="btn-partager">Partager le Wrapped <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m8 7 4-4 4 4"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg></button>
                    <button type="button" class="btn btn-secondaire" id="btn-rejouer">Rejouer</button>
                </div>
                <p class="final-message" id="final-message" role="status" aria-live="polite"></p>
                <div class="final-liens">
                    <a href="/assemblee/">L’Assemblée en chiffres</a>
                    <a href="/studio/">Le Studio FSE</a>
                    <a href="/votes/">Tous les votes</a>
                    <a href="/">Retour au site</a>
                </div>
                <p class="source">Données publiques de L’Hémicycle (Assemblée et Parti), arrêtées au ${esc(w.arretFr)}.</p>`
        });

        return liste.filter(Boolean);
    }

    // ================================================================
    // MOTEUR : NAVIGATION, LECTURE AUTOMATIQUE, PROGRESSION
    // ================================================================
    function animerCompteurs(scene) {
        scene.querySelectorAll('[data-compteur]').forEach(el => {
            const cible = parseFloat(el.dataset.compteur);
            const dec = parseInt(el.dataset.decimal || '0', 10) || 0;
            if (el._raf) { cancelAnimationFrame(el._raf); el._raf = 0; }
            if (!Number.isFinite(cible)) return;
            if (reduit) { el.textContent = nf(cible, dec); return; }
            const debut = performance.now() + 180;
            const duree = 850;
            el.textContent = nf(0, dec);
            const pas = t => {
                if (!scene.classList.contains('active')) return;
                const p = Math.min(1, Math.max(0, (t - debut) / duree));
                const e = 1 - Math.pow(1 - p, 3);
                el.textContent = p >= 1 ? nf(cible, dec) : nf(cible * e, dec);
                if (p < 1) el._raf = requestAnimationFrame(pas);
            };
            el._raf = requestAnimationFrame(pas);
        });
    }

    // ----- Animations : bouton « Animations » et entrée en cascade des scènes -----
    function appliquerAnimations() {
        document.documentElement.classList.toggle('motion-reduit', reduit);
        if (!btnAnim) return;
        btnAnim.innerHTML = `<span aria-hidden="true">${reduit ? '⏸' : '✨'}</span>`;
        btnAnim.setAttribute('aria-pressed', String(!reduit));
        btnAnim.title = reduit ? 'Animations : NON' : 'Animations : OUI';
    }

    // Relance l'entrée du contenu de la scène en cours (après un changement du réglage).
    function relancerAnimations() {
        const scene = scenes[index];
        if (!scene) return;
        scene.classList.remove('active');
        void scene.offsetWidth;
        scene.classList.add('active');
        animerCompteurs(scene);
    }

    if (btnAnim) {
        btnAnim.addEventListener('click', () => {
            reduit = !reduit;
            try { window.localStorage.setItem('fse_wrapped_animations', reduit ? 'reduced' : 'full'); } catch (e) {}
            appliquerAnimations();
            relancerAnimations();
        });
    }
    appliquerAnimations();

    // Chaque bloc direct du contenu reçoit la classe .anim et sa position --i pour l'entrée en cascade.
    function preparerAnimations(section) {
        let i = 0;
        section.querySelectorAll('.contenu > *').forEach(el => {
            // Ces listes animent déjà leurs propres éléments (cartes, sièges, lignes, puces).
            if (el.matches('.grille-partis, .frise, .groupes-liste, .grille-sieges, .cand-2027')) return;
            el.classList.add('anim');
            el.style.setProperty('--i', String(i++));
        });
    }

    function arreterBoucle() {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
    }
    function lancerBoucle() {
        arreterBoucle();
        dernier = performance.now();
        raf = requestAnimationFrame(boucle);
    }
    function boucle(ts) {
        raf = 0;
        const scene = scenes[index];
        if (!scene || enPause || !scene._duree || document.hidden) return;
        const dt = Math.min(200, Math.max(0, ts - dernier));
        dernier = ts;
        ecoule += dt;
        const p = Math.min(1, ecoule / scene._duree);
        majRemplissage(p);
        if (p >= 1) {
            if (index < scenes.length - 1) { aller(index + 1); }
            else { enPause = true; majBoutons(); }
            return;
        }
        raf = requestAnimationFrame(boucle);
    }
    function majRemplissage(p) {
        const seg = segs[index];
        if (seg) seg.style.setProperty('--p', String(Math.max(0, Math.min(1, p))));
    }
    function majProgression() {
        segs.forEach((seg, k) => {
            const dernier = k === scenes.length - 1;
            const fait = k < index || (k === index && dernier);
            const courant = k === index && !dernier;
            seg.classList.toggle('fait', fait);
            seg.classList.toggle('courant', courant);
            seg.style.setProperty('--p', '0');
            // Tabulation glissante : seule la pastille courante est dans l'ordre de tabulation
            seg.tabIndex = k === index ? 0 : -1;
            if (k === index) seg.setAttribute('aria-current', 'step');
            else seg.removeAttribute('aria-current');
        });
    }
    // Les balises <svg> n'ont pas de propriété .hidden fiable : on passe par l'attribut
    function montrerIcone(el, oui) {
        if (oui) el.removeAttribute('hidden');
        else el.setAttribute('hidden', '');
    }
    function majBoutons() {
        const estDerniere = index === scenes.length - 1;
        const estPremiere = index === 0;
        const enLecture = !estDerniere && !estPremiere && !enPause;
        btnPrec.disabled = estPremiere;
        flechePrec.disabled = estPremiere;
        btnSuiv.disabled = estDerniere;
        flecheSuiv.disabled = estDerniere;
        montrerIcone(icoReplay, estDerniere);
        montrerIcone(icoPause, enLecture);
        montrerIcone(icoPlay, !estDerniere && !enLecture);
        if (estDerniere) {
            btnPause.setAttribute('aria-label', 'Rejouer le Wrapped depuis le début');
            btnPause.title = 'Rejouer';
        } else if (!enLecture) {
            btnPause.setAttribute('aria-label', 'Lancer la lecture automatique');
            btnPause.title = 'Lecture automatique';
        } else {
            btnPause.setAttribute('aria-label', 'Mettre en pause');
            btnPause.title = 'Mettre en pause';
        }
        compteur.textContent = `${index + 1} / ${scenes.length}`;
    }
    function aller(i, opts = {}) {
        if (!scenes.length) return;
        const cible = Math.max(0, Math.min(scenes.length - 1, i));
        const change = cible !== index || opts.force;
        if (!change && !opts.rejouer) return;
        index = cible;
        ecoule = 0;
        dernier = performance.now();
        const scene = scenes[index];
        const estDernier = index === scenes.length - 1;
        if (estDernier || index === 0) {
            enPause = true;
            arreterBoucle();
        }
        scenes.forEach((sc, k) => {
            const actif = k === index;
            sc.classList.toggle('active', actif);
            sc.setAttribute('aria-hidden', actif ? 'false' : 'true');
            if (actif) sc.removeAttribute('inert'); else sc.setAttribute('inert', '');
        });
        scene.scrollTop = 0;
        page.dataset.theme = scene._theme;
        cadre.dataset.encre = scene._encre;
        majProgression();
        majBoutons();
        // Si la navigation part de la barre de progression, le focus suit la pastille courante
        const actif = document.activeElement;
        if (actif && actif.classList && actif.classList.contains('seg') && segs[index]) segs[index].focus({ preventScroll: true });
        annonce.textContent = `Scène ${index + 1} sur ${scenes.length} : ${scene._titre}.`;
        animerCompteurs(scene);
        if (!enPause && scene._duree) lancerBoucle(); else arreterBoucle();
        if (opts.focus && typeof opts.focus === 'string') {
            const el = scene.querySelector(opts.focus);
            if (el) el.focus({ preventScroll: true });
        }
    }
    function suivant() {
        if (index < scenes.length - 1) aller(index + 1);
    }
    function precedent() {
        if (index > 0) aller(index - 1);
    }
    function lancer() {
        if (index === scenes.length - 1) { recommencer(); return; }
        if (index === 0) {
            enPause = false;
            aller(1);
            return;
        }
        enPause = false;
        dernier = performance.now();
        majBoutons();
        lancerBoucle();
    }
    function basculerPause() {
        if (index === scenes.length - 1) { recommencer(); return; }
        if (index === 0) { lancer(); return; }
        enPause = !enPause;
        if (enPause) arreterBoucle();
        else { dernier = performance.now(); lancerBoucle(); }
        majBoutons();
    }
    function recommencer(focus = false) {
        enPause = true;
        arreterBoucle();
        aller(0, { force: true, rejouer: true });
        if (focus) {
            const el = document.getElementById('btn-lancer');
            if (el) el.focus({ preventScroll: true });
        }
    }

    // ===== Partage =====
    async function partager() {
        const message = document.getElementById('final-message');
        if (!message) return;
        const url = location.origin + location.pathname;
        const texte = `FSE Wrapped 2026 : mon année à L’Hémicycle — ${nf(W.fse.adherents)} adhérents, 1 Premier secrétaire, ${W.legislatures.length} législatures, ${W.electionsDirectoriales.nbPartis} partis, ${W.votes.total} votes, ${W.textes.total} textes.`;
        message.textContent = '';
        try {
            if (navigator.share) {
                await navigator.share({ title: 'FSE Wrapped 2026', text: texte, url });
                message.textContent = 'Merci du partage !';
            } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(`${texte} ${url}`);
                message.textContent = 'Lien copié dans le presse-papiers !';
            } else {
                message.textContent = url;
            }
        } catch (e) {
            if (e && e.name === 'AbortError') return;
            message.textContent = `Copie impossible. Le lien est : ${url}`;
        }
    }

    // ===== Écouteurs d'événements =====
    scenesEl.addEventListener('click', e => {
        const cible = e.target.closest ? e.target.closest('button, a') : null;
        if (!cible) return;
        if (cible.id === 'btn-lancer') { lancer(); return; }
        if (cible.id === 'btn-rejouer') { recommencer(true); return; }
        if (cible.id === 'btn-partager') { partager(); return; }
    });

    btnPrec.addEventListener('click', precedent);
    flechePrec.addEventListener('click', precedent);
    btnSuiv.addEventListener('click', suivant);
    flecheSuiv.addEventListener('click', suivant);
    btnPause.addEventListener('click', basculerPause);

    document.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const t = e.target || {};
        const tag = (t.tagName || '').toUpperCase();
        const interactif = /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(tag) || t.isContentEditable;
        if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); suivant(); }
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); precedent(); }
        else if (e.key === 'Home') { e.preventDefault(); enPause = true; arreterBoucle(); aller(0); }
        else if (e.key === 'End') { e.preventDefault(); enPause = true; arreterBoucle(); aller(scenes.length - 1); }
        else if (e.key === ' ' || e.key === 'Spacebar') {
            if (interactif) return;
            e.preventDefault();
            basculerPause();
        }
    });

    // Balayage horizontal sur mobile (tactile uniquement, le défilement vertical reste possible)
    let depart = null;
    scenesEl.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return;
        if (e.target.closest && e.target.closest('button, a, input, textarea, select')) return;
        depart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    scenesEl.addEventListener('pointerup', e => {
        if (!depart || e.pointerId !== depart.id) return;
        const dx = e.clientX - depart.x;
        const dy = e.clientY - depart.y;
        depart = null;
        if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.15) {
            if (dx < 0) suivant(); else precedent();
        }
    });
    scenesEl.addEventListener('pointercancel', () => { depart = null; });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { arreterBoucle(); return; }
        if (!enPause && scenes[index] && scenes[index]._duree && index !== 0 && index !== scenes.length - 1) lancerBoucle();
    });

    // ================================================================
    // CHARGEMENT ET DÉMARRAGE
    // ================================================================
    function afficherErreur(message) {
        scenesEl.innerHTML = `<div class="erreur">
            <div class="chargement-logo"><img src="/logo-fse-160.webp" alt="" width="64" height="64" onerror="this.onerror=null;this.src='/logo-fse-160.jpg'"></div>
            <p>${esc(message)}</p>
            <p><a href="/">Revenir au site</a></p>
        </div>`;
        // Plus aucune navigation possible : on désactive tous les contrôles
        [btnPrec, btnSuiv, btnPause, flechePrec, flecheSuiv].forEach(b => { if (b) b.disabled = true; });
        if (progres) progres.innerHTML = '';
        if (compteur) compteur.textContent = '—';
        if (annonce) annonce.textContent = message;
    }

    async function demarrer() {
        try {
            const rep = await fetch('/wrapped.json', { cache: 'no-store' });
            if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
            W = await rep.json();
            if (!W || !W.fse || !W.votes || !W.textes) throw new Error('Données incomplètes');
        } catch (e) {
            afficherErreur('Impossible de charger le Wrapped pour le moment. Réessaie dans un instant.');
            return;
        }

        let construit;
        try {
            construit = construireScenes(W);
        } catch (e) {
            afficherErreur('Les données du Wrapped sont incomplètes pour le moment. Réessaie dans un instant.');
            return;
        }
        if (!construit.length) {
            afficherErreur('Aucune scène à afficher.');
            return;
        }

        // Remplace l'écran de chargement par les scènes
        scenesEl.innerHTML = '';
        const sections = construit.map((sc, i) => {
            const section = document.createElement('section');
            section.className = `scene theme-${sc.theme}${sc.classe ? ' ' + sc.classe : ''}`;
            section.id = `scene-${sc.id}`;
            section.setAttribute('aria-label', `${i + 1} sur ${construit.length} : ${sc.titre}`);
            section.tabIndex = -1;
            section.innerHTML = `<div class="contenu">${sc.html}</div>`;
            preparerAnimations(section);
            section._duree = sc.duree || 0;
            section._theme = sc.theme;
            section._encre = sc.encre || 'clair';
            section._titre = sc.titre;
            section.dataset.theme = sc.theme;
            section.dataset.encre = section._encre;
            scenesEl.appendChild(section);
            return section;
        });
        scenes = sections;

        // Pastilles de progression
        progres.innerHTML = '';
        segs = scenes.map((sc, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'seg';
            b.setAttribute('aria-label', `Aller à la scène ${i + 1} : ${sc._titre}`);
            b.title = `${i + 1}. ${sc._titre}`;
            b.innerHTML = '<i></i>';
            b.addEventListener('click', () => {
                enPause = true;
                arreterBoucle();
                aller(i);
            });
            progres.appendChild(b);
            return b;
        });

        scenesEl.querySelectorAll('[data-nb-scenes]').forEach(el => { el.textContent = String(scenes.length); });

        index = 0;
        aller(0, { force: true, rejouer: true });
    }

    demarrer();
})();
