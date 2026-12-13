(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // menu button (phone)
  var nav = document.querySelector('.nav');
  var btn = document.querySelector('.nav__btn');
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  var course = document.getElementById('course');
  var parts = [course].concat([].slice.call(course.querySelectorAll('[data-reveal]')));

  // reveal once when the course block enters the viewport (shot.js reveals it itself)
  if (!window.SHOT) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            parts.forEach(function (p) { p.classList.add('in'); });
            io.disconnect();
          }
        });
      }, { threshold: 0.25 });
      io.observe(course);
    } else {
      parts.forEach(function (p) { p.classList.add('in'); });
    }
  }

  // small pointer parallax on the course photo, only on real pointers
  var card = document.querySelector('.card');
  if (!window.SHOT && window.matchMedia('(hover: hover)').matches) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
      card.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    });
    card.addEventListener('pointerleave', function () {
      card.style.removeProperty('--px');
      card.style.removeProperty('--py');
    });
  }
})();
