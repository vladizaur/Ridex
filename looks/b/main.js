// RideX look B "Carpați": all motion is CSS. JS only flags the page and triggers the course reveal once.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  if (window.SHOT) return; // shot.js reveals things itself
  var course = document.getElementById('course');
  if (!course || !('IntersectionObserver' in window)) {
    document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      if (e.intersectionRatio < 0.25 && e.intersectionRect.height < innerHeight * 0.45) return;
      course.classList.add('in');
      course.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('in'); });
      io.disconnect();
    });
  }, { threshold: [0, 0.1, 0.25, 0.5] });
  io.observe(course);
})();
