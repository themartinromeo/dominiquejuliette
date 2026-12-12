/* Dominique Juliette — small site script: menu, header brand, lightbox. No dependencies. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var body = document.body;

  /* ---- Mobile menu ---- */
  var toggle = document.querySelector(".menu-toggle");
  var mobileNav = document.getElementById("mobile-nav");
  function setMenu(open) {
    body.classList.toggle("menu-open", open);
    if (toggle) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
  }
  if (toggle && mobileNav) {
    toggle.addEventListener("click", function () { setMenu(!body.classList.contains("menu-open")); });
    mobileNav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    window.addEventListener("resize", function () { if (window.innerWidth >= 900) setMenu(false); });
  }

  /* ---- Desktop "Work" dropdown: click/tap support (hover + focus handled in CSS) ---- */
  document.querySelectorAll(".has-menu > button").forEach(function (btn) {
    var li = btn.parentElement;
    btn.addEventListener("click", function () {
      var open = !li.classList.contains("open");
      li.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", function (e) {
      if (!li.contains(e.target)) { li.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      setMenu(false);
      document.querySelectorAll(".has-menu.open").forEach(function (li) { li.classList.remove("open"); });
    }
  });

  /* ---- Home: hide the header name while the big hero name is on screen ---- */
  var heroName = document.querySelector(".hero h1");
  if (heroName && "IntersectionObserver" in window) {
    var header = document.querySelector(".site-header");
    var io = new IntersectionObserver(function (entries) {
      header.classList.toggle("home-top", entries[0].isIntersecting);
    }, { rootMargin: "-60px 0px 0px 0px" });
    io.observe(heroName);
  }

  /* ---- Lightbox ---- */
  var links = Array.prototype.slice.call(document.querySelectorAll("a[data-lightbox]"));
  if (links.length) {
    var lb = document.createElement("div");
    lb.className = "lightbox";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-modal", "true");
    lb.setAttribute("aria-label", "Image viewer");
    lb.innerHTML =
      '<span class="lb-count" aria-live="polite"></span>' +
      '<img alt="">' +
      '<p class="lb-cap"></p>' +
      '<button class="lb-close" type="button" aria-label="Close">&times;</button>' +
      '<button class="lb-prev" type="button" aria-label="Previous image">&#8592;</button>' +
      '<button class="lb-next" type="button" aria-label="Next image">&#8594;</button>';
    body.appendChild(lb);
    var lbImg = lb.querySelector("img");
    var lbCap = lb.querySelector(".lb-cap");
    var lbCount = lb.querySelector(".lb-count");
    var group = [], idx = 0, lastFocus = null;

    function show(i) {
      idx = (i + group.length) % group.length;
      var a = group[idx];
      var img = a.querySelector("img");
      lbImg.src = a.getAttribute("href");
      lbImg.alt = img ? img.alt : "";
      lbCap.textContent = a.getAttribute("data-caption") || "";
      lbCount.textContent = group.length > 1 ? (idx + 1) + " / " + group.length : "";
      var multi = group.length > 1;
      lb.querySelector(".lb-prev").hidden = !multi;
      lb.querySelector(".lb-next").hidden = !multi;
      // warm the next image
      if (multi) { var n = new Image(); n.src = group[(idx + 1) % group.length].getAttribute("href"); }
    }
    function open(a) {
      var name = a.getAttribute("data-lightbox");
      group = links.filter(function (l) { return l.getAttribute("data-lightbox") === name; });
      lastFocus = a;
      show(group.indexOf(a));
      lb.classList.add("open");
      body.style.overflow = "hidden";
      lb.querySelector(".lb-close").focus();
    }
    function close() {
      lb.classList.remove("open");
      body.style.overflow = "";
      lbImg.removeAttribute("src");
      if (lastFocus) lastFocus.focus();
    }
    links.forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        open(a);
      });
    });
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { show(idx - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { show(idx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") show(idx - 1);
      else if (e.key === "ArrowRight") show(idx + 1);
      else if (e.key === "Tab") {
        var f = Array.prototype.filter.call(lb.querySelectorAll("button"), function (b) { return !b.hidden; });
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    // swipe
    var sx = null, sy = null;
    lb.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener("touchend", function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
      else if (dy > 90) close();
      sx = sy = null;
    });
  }

  /* ---- Contact form ----
     Sends to the address in the form's action="" (e.g. a Formspree endpoint).
     With no action set, it explains that the form isn't connected yet. */
  var form = document.querySelector(".contact-form");
  if (form) {
    var status = form.querySelector(".form-status");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var endpoint = form.getAttribute("action");
      status.className = "form-status";
      if (!endpoint) {
        status.textContent = "Sorry — the contact form isn’t connected yet. Please try again soon.";
        status.classList.add("error");
        return;
      }
      var btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      status.textContent = "Sending…";
      fetch(endpoint, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          form.reset();
          status.textContent = "Thank you! Your message is on its way.";
        })
        .catch(function () {
          status.textContent = "Something went wrong sending your message. Please try again.";
          status.classList.add("error");
        })
        .then(function () { btn.disabled = false; });
    });
  }

  /* ---- Footer year ---- */
  var y = document.querySelector("[data-year]");
  if (y) y.textContent = new Date().getFullYear();

  doc.classList.add("js");
})();
