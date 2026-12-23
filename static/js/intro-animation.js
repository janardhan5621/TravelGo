// TravelGo — Cinematic Intro Controller (Flask Edition)
(function () {
  const INTRO_KEY = 'travelgo_flask_intro_seen';
  const overlay = document.getElementById('tg-intro');
  if (!overlay) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const alreadySeen = sessionStorage.getItem(INTRO_KEY) === '1';

  const closeIntro = () => {
    overlay.classList.add('is-hidden');
    sessionStorage.setItem(INTRO_KEY, '1');
    window.setTimeout(() => overlay.remove(), 550);
  };

  if (alreadySeen || prefersReduced) {
    overlay.remove();
    return;
  }

  const skipBtn = overlay.querySelector('.tg-skip-btn');
  if (skipBtn) skipBtn.addEventListener('click', closeIntro);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeIntro();
  });

  window.setTimeout(closeIntro, 4500);
})();
