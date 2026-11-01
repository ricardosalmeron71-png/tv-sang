/* Navegación espacial con el control remoto: flechas, OK y Atrás. */
var Nav = (function () {
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009 };

  function focusables() {
    return Array.prototype.slice.call(document.querySelectorAll(".focusable"));
  }

  function center(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function move(dir) {
    var cur = document.activeElement;
    var list = focusables();
    if (!cur || list.indexOf(cur) < 0) { if (list[0]) list[0].focus(); return; }
    var c = center(cur), best = null, bestScore = Infinity;
    list.forEach(function (el) {
      if (el === cur) return;
      var p = center(el), dx = p.x - c.x, dy = p.y - c.y;
      var ok = (dir === "LEFT" && dx < -5) || (dir === "RIGHT" && dx > 5) ||
               (dir === "UP" && dy < -5) || (dir === "DOWN" && dy > 5);
      if (!ok) return;
      var main = (dir === "LEFT" || dir === "RIGHT") ? Math.abs(dx) : Math.abs(dy);
      var side = (dir === "LEFT" || dir === "RIGHT") ? Math.abs(dy) : Math.abs(dx);
      var score = main + side * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (best) {
      best.focus();
      if (best.scrollIntoView) best.scrollIntoView({ block: "nearest" });
    }
  }

  function init(onBack) {
    document.addEventListener("keydown", function (e) {
      switch (e.keyCode) {
        case KEY.LEFT:  move("LEFT");  e.preventDefault(); break;
        case KEY.RIGHT: move("RIGHT"); e.preventDefault(); break;
        case KEY.UP:    move("UP");    e.preventDefault(); break;
        case KEY.DOWN:  move("DOWN");  e.preventDefault(); break;
        case KEY.ENTER:
          if (document.activeElement && document.activeElement.click) document.activeElement.click();
          break;
        case KEY.BACK: onBack && onBack(); break;
      }
    });
  }

  return { init: init };
})();
