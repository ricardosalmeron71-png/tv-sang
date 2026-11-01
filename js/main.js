(function () {
  var grid = document.getElementById("grid");
  var statusEl = document.getElementById("status");
  var installed = null; // caché de apps instaladas (se carga una sola vez)

  function hasTizen() { return typeof tizen !== "undefined" && tizen.application; }

  function setStatus(t) { statusEl.textContent = t || ""; }

  function openUrl(url) { window.location.href = url; }

  function launchApp(item) {
    if (hasTizen() && item.id) {
      try {
        tizen.application.launch(item.id, function () {}, function () {
          setStatus("No se pudo abrir la app, abriendo web…");
          if (item.url) openUrl(item.url);
        });
        return;
      } catch (e) { /* cae a la web */ }
    }
    if (item.url) openUrl(item.url);
  }

  function card(item, onOpen) {
    var b = document.createElement("button");
    b.className = "card focusable";
    var ico = document.createElement("div");
    ico.className = "ico";
    if (item.img) {
      var im = document.createElement("img");
      im.src = item.img; im.alt = "";
      ico.appendChild(im);
    } else {
      ico.textContent = item.icon || "🔷";
    }
    var name = document.createElement("div");
    name.className = "name";
    name.textContent = item.name;
    b.appendChild(ico); b.appendChild(name);
    b.addEventListener("focus", function () { setStatus(item.id || item.url || ""); });
    b.addEventListener("click", function () { onOpen(item); });
    return b;
  }

  function render(items, onOpen) {
    var frag = document.createDocumentFragment();
    items.forEach(function (it) { frag.appendChild(card(it, onOpen)); });
    grid.innerHTML = "";
    if (!items.length) {
      var p = document.createElement("div");
      p.className = "empty";
      p.textContent = "No hay elementos.";
      grid.appendChild(p);
    }
    grid.appendChild(frag);
  }

  function loadInstalled(cb) {
    if (installed) { cb(installed); return; }
    if (!hasTizen()) {
      installed = []; setStatus("Lista de apps disponible solo en el TV."); cb(installed); return;
    }
    tizen.application.getAppsInfo(function (list) {
      installed = list
        .filter(function (a) { return a.name; })
        .map(function (a) { return { name: a.name, id: a.id, icon: "🔷", img: a.iconPath ? "file://" + a.iconPath : null }; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
      cb(installed);
    }, function () { installed = []; setStatus("Sin permiso para listar apps."); cb(installed); });
  }

  function showView(view) {
    setStatus("");
    if (view === "favs") render(FAVORITES, launchApp);
    else if (view === "web") render(WEB_LINKS, function (it) { openUrl(it.url); });
    else loadInstalled(function (list) { render(list, launchApp); });
  }

  function selectTab(tab) {
    var tabs = document.querySelectorAll(".tab");
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.remove("active");
    tab.classList.add("active");
    showView(tab.getAttribute("data-view"));
  }

  function tickClock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    document.getElementById("clock").textContent = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  // Inicio
  var tabEls = document.querySelectorAll(".tab");
  for (var i = 0; i < tabEls.length; i++) {
    (function (t) { t.addEventListener("click", function () { selectTab(t); }); })(tabEls[i]);
  }
  tickClock(); setInterval(tickClock, 30000);
  showView("favs");
  if (grid.firstChild && grid.firstChild.focus) grid.firstChild.focus();

  Nav.init(function () {
    if (hasTizen()) tizen.application.getCurrentApplication().exit();
  });
})();
