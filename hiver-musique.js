// ===== HIVER — MUSIQUE D'HIVER (fichier local + 3 boutons) =====
// Dépend seulement des éléments #winter-music / #winter-music-controls de la page.
// Fonctions globales : startWinterMusic(), stopWinterMusic().
(function () {
    const audio = document.getElementById('winter-music');
    const muteBtn = document.getElementById('music-mute');
    const volDownBtn = document.getElementById('music-vol-down');
    const volUpBtn = document.getElementById('music-vol-up');
    const volLabel = document.getElementById('music-vol-label');

    const state = { muted: true, volume: 0.7, wanted: false };

    function updateUI() {
        if (!muteBtn || !volLabel) return;
        if (state.muted || state.volume === 0) {
            muteBtn.textContent = '🔇';
            volLabel.textContent = 'Muet';
        } else {
            muteBtn.textContent = '🔊';
            volLabel.textContent = Math.round(state.volume * 100) + '%';
        }
    }

    function applyAudio() {
        if (!audio) return;
        audio.volume = state.volume;
        audio.muted = state.muted;
        if (!state.muted && state.wanted && audio.paused) {
            audio.play().catch(() => {});
        }
        updateUI();
    }

    function startMusic() {
        state.wanted = true;
        state.muted = true;
        if (audio) {
            audio.muted = true;
            audio.volume = state.volume;
            audio.play().catch(() => {});
        }
        updateUI();
    }

    function stopMusic() {
        state.wanted = false;
        if (!audio) return;
        audio.pause();
        try { audio.currentTime = 0; } catch (e) {}
    }

    window.startWinterMusic = startMusic;
    window.stopWinterMusic = stopMusic;

    if (muteBtn) {
        muteBtn.addEventListener('click', function () {
            state.muted = !state.muted;
            if (!state.muted && state.volume === 0) state.volume = 0.5;
            applyAudio();
        });
    }

    if (volDownBtn) {
        volDownBtn.addEventListener('click', function () {
            state.volume = Math.max(0, Math.round((state.volume - 0.1) * 10) / 10);
            if (state.volume === 0) state.muted = true;
            applyAudio();
        });
    }

    if (volUpBtn) {
        volUpBtn.addEventListener('click', function () {
            if (state.muted && state.volume === 0) {
                state.volume = 0.5;
            } else {
                state.volume = Math.min(1, Math.round((state.volume + 0.1) * 10) / 10);
            }
            state.muted = false;
            applyAudio();
        });
    }

    if (document.documentElement.getAttribute('data-theme') === 'winter') {
        startMusic();
    }

    updateUI();
})();
