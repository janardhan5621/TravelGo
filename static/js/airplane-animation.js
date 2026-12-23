// TravelGo — Airplane Orbit & Parallax Controller (Flask Edition)
(function () {
  const stage = document.querySelector('.globe-stage');
  if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  stage.addEventListener('pointermove', (e) => {
    const rect = stage.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    stage.style.transform = `perspective(900px) rotateY(${x * 12}deg) rotateX(${-y * 10}deg)`;
  });

  stage.addEventListener('pointerleave', () => {
    stage.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg)';
  });
})();
