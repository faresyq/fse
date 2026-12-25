// ===== SCRIPT COMMUN AUX PAGES SECONDAIRES (/agenda/, /votes/, /compte/, etc.) =====
// Menu mobile, apparition au défilement et mention « nouvelle fenêtre ».
// Les thèmes (Clair, Sombre, Hiver, Printemps) sont gérés par themes.js, chargé avant.
    // ===== MENU MOBILE =====
    const menuToggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');

    function openMenu() {
        menuToggle.classList.add('active');
        navLinks.classList.add('active');
        menuToggle.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open');
        // Le clavier entre directement dans le tiroir (après l'affichage du menu)
        const premierLien = navLinks.querySelector('a');
        if (premierLien) setTimeout(() => { if (navLinks.classList.contains('active')) premierLien.focus({ preventScroll: true }); }, 60);
    }

    function closeMenu() {
        menuToggle.classList.remove('active');
        navLinks.classList.remove('active');
        menuToggle.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
        // Rend le focus au bouton Menu si le focus était dans le tiroir
        const actif = document.activeElement;
        if (actif && actif.closest && actif.closest('.nav-links')) menuToggle.focus({ preventScroll: true });
    }

    menuToggle.addEventListener('click', () => {
        if (navLinks.classList.contains('active')) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    // Échap ferme le tiroir
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && navLinks.classList.contains('active')) closeMenu();
    });

    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', () => {
            closeMenu();
        });
    });

    // ===== REVEAL AU SCROLL =====
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

    // ===== LIENS EXTERNES : préciser « nouvelle fenêtre » aux lecteurs d'écran =====
    document.querySelectorAll('a[target="_blank"]').forEach(a => {
        if (a.querySelector('.sr-only')) return;
        const span = document.createElement('span');
        span.className = 'sr-only';
        span.textContent = ' (nouvelle fenêtre)';
        a.append(span);
    });
