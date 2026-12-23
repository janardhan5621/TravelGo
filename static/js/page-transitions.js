// TravelGo — Smooth Scroll Reveal & Page Transition Helper (Flask Edition)
(function () {
  const targets = document.querySelectorAll('.section, .card, .auth-wrap');
  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );

  targets.forEach((el) => {
    el.classList.add('reveal-3d');
    observer.observe(el);
  });
})();
