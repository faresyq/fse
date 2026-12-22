// ===== PARTI : nombre d'adhérents et liens officiels, lus dans parti.json =====
// parti.json est généré par scripts/maj-hemicycle.mjs (API publique du site Parti de L'Hémicycle).
// Si le fichier ne charge pas, le HTML garde les valeurs par défaut.
(function () {
    const nb = document.getElementById('parti-adherents');
    const lienPage = document.getElementById('parti-page');
    const lienStatuts = document.getElementById('parti-statuts');
    if (!nb && !lienPage && !lienStatuts) return;

    fetch('/parti.json')
        .then(rep => { if (!rep.ok) throw new Error('HTTP ' + rep.status); return rep.json(); })
        .then(d => {
            if (nb && Number.isFinite(d.adherents)) {
                nb.textContent = new Intl.NumberFormat('fr-FR').format(d.adherents);
            }
            if (lienPage && /^https:\/\//.test(d.page || '')) lienPage.href = d.page;
            if (lienStatuts && d.statuts && /^https:\/\//.test(d.statuts.url || '')) {
                lienStatuts.href = d.statuts.url;
                if (d.statuts.octets) {
                    lienStatuts.title = `${d.statuts.nom || 'Statuts'} (PDF, ${Math.round(d.statuts.octets / 1024)} Ko)`;
                }
            }
        })
        .catch(() => { /* valeurs par défaut du HTML */ });
})();
