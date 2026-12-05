/* 은빛북클럽 전자책 서재 */
(function () {
  "use strict";

  /**
   * 사이트 설정
   * - smartstore.enabled 를 true 로 바꾸고 book.storeUrl(또는 smartstore.baseUrl)을 채우면
   *   도서 상세 창에 '스마트스토어에서 구매' 버튼이 나타납니다.
   */
  var CONFIG = {
    smartstore: {
      enabled: false,
      baseUrl: "" // 예: "https://smartstore.naver.com/silverbookclub/products/"
    },
    perPage: 24
  };

  var state = {
    q: "",
    category: "전체",
    shop: "전체",
    sort: "recent",
    page: 1
  };

  var DATA = null;
  var booksById = {};
  var els = {};
  var lastFocused = null;

  /* ---------- utils ---------- */
  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function won(n) {
    if (!n && n !== 0) return "";
    return Number(n).toLocaleString("ko-KR") + "원";
  }

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, "");
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  }

  /* ---------- cover ---------- */
  function coverInto(container, book, opts) {
    opts = opts || {};
    var img = document.createElement("img");
    img.src = book.cover;
    img.alt = (book.title || "도서") + " 표지";
    img.loading = opts.eager ? "eager" : "lazy";
    img.decoding = "async";
    img.addEventListener("error", function () {
      img.remove();
      container.appendChild(fallbackCover(book));
    }, { once: true });
    container.appendChild(img);
  }

  function fallbackCover(book) {
    var div = document.createElement("div");
    div.className = "cover-fallback";
    div.innerHTML =
      '<span class="fb-brand">은빛북클럽</span>' +
      '<span class="fb-rule"></span>' +
      '<span class="fb-title">' + esc(book.title) + "</span>" +
      '<span class="fb-brand" style="color:#c9d3de;letter-spacing:.02em">' + esc(book.categoryLabel || "") + "</span>";
    return div;
  }

  /* ---------- filtering ---------- */
  function filtered() {
    var q = norm(state.q);
    var list = DATA.books.filter(function (b) {
      if (state.category !== "전체" && b.category !== state.category) return false;
      if (state.shop !== "전체" && b.shopCategory !== state.shop) return false;
      if (!q) return true;
      var hay = norm(b.title) + " " + norm(b.categoryLabel) + " " + norm(b.shopCategoryLabel) +
        " " + norm(b.description) + " " + norm((b.tags || []).join(" "));
      return hay.indexOf(q) !== -1;
    });

    var sorters = {
      recent: function (a, b) { return (b.regDate || "").localeCompare(a.regDate || ""); },
      best: function (a, b) { return (a.bestRank || 9999) - (b.bestRank || 9999); },
      "price-asc": function (a, b) { return a.price - b.price; },
      "price-desc": function (a, b) { return b.price - a.price; },
      title: function (a, b) { return a.title.localeCompare(b.title, "ko"); }
    };
    list.sort(sorters[state.sort] || sorters.recent);
    return list;
  }

  /* ---------- render: categories ---------- */
  function renderCategoryGrid() {
    var grid = els.categoryGrid;
    grid.innerHTML = "";

    var all = document.createElement("button");
    all.type = "button";
    all.className = "category-card is-all" + (state.category === "전체" ? " is-active" : "");
    all.setAttribute("role", "listitem");
    all.innerHTML = '<span class="c-name">전체 도서</span><span class="c-count"><b>' +
      DATA.stats.total + "</b>권 모두 보기</span>";
    all.addEventListener("click", function () { selectCategory("전체", true); });
    grid.appendChild(all);

    DATA.categories.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "category-card" + (state.category === c.name ? " is-active" : "");
      b.setAttribute("role", "listitem");
      b.innerHTML = '<span class="c-name">' + esc(c.label) + '</span>' +
        '<span class="c-count"><b>' + c.count + "</b>권</span>";
      b.addEventListener("click", function () { selectCategory(c.name, true); });
      grid.appendChild(b);
    });
    els.categoryTotal.textContent = DATA.stats.total;
  }

  function renderShopChips() {
    var box = els.shopChips;
    box.innerHTML = "";
    var allChip = chip("전체", DATA.stats.total, state.shop === "전체");
    allChip.addEventListener("click", function () { selectShop("전체", true); });
    box.appendChild(allChip);
    DATA.shopCategories.forEach(function (c) {
      var el = chip(c.label, c.count, state.shop === c.name);
      el.addEventListener("click", function () { selectShop(c.name, true); });
      box.appendChild(el);
    });
  }

  function chip(label, count, active) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (active ? " is-active" : "");
    b.setAttribute("aria-pressed", active ? "true" : "false");
    b.innerHTML = esc(label) + "<b>" + count + "</b>";
    return b;
  }

  function renderTabs() {
    var box = els.categoryTabs;
    box.innerHTML = "";
    box.appendChild(tab("전체", DATA.stats.total, state.category === "전체", function () {
      selectCategory("전체", false);
    }));
    DATA.categories.forEach(function (c) {
      box.appendChild(tab(c.label, c.count, state.category === c.name, function () {
        selectCategory(c.name, false);
      }));
    });
  }

  function tab(label, count, active, onClick) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tab" + (active ? " is-active" : "");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", active ? "true" : "false");
    b.innerHTML = esc(label) + '<span class="n">' + count + "</span>";
    b.addEventListener("click", onClick);
    return b;
  }

  function renderShopTabs() {
    var box = els.shopTabs;
    box.innerHTML = "";
    var all = chip("전체", DATA.stats.total, state.shop === "전체");
    all.addEventListener("click", function () { selectShop("전체", false); });
    box.appendChild(all);
    DATA.shopCategories.forEach(function (c) {
      var el = chip(c.label, c.count, state.shop === c.name);
      el.addEventListener("click", function () { selectShop(c.name, false); });
      box.appendChild(el);
    });
  }

  function selectCategory(name, scroll) {
    state.category = name;
    state.page = 1;
    renderCategoryGrid();
    renderTabs();
    renderGrid();
    if (scroll) scrollToCatalog();
  }

  function selectShop(name, scroll) {
    state.shop = name;
    state.page = 1;
    renderShopChips();
    renderShopTabs();
    renderGrid();
    if (scroll) scrollToCatalog();
  }

  function scrollToCatalog() {
    var y = els.catalog.getBoundingClientRect().top + window.pageYOffset - 84;
    window.scrollTo({ top: y, behavior: "smooth" });
  }

  /* ---------- render: best ---------- */
  function renderBest() {
    var grid = els.bestGrid;
    grid.innerHTML = "";
    DATA.best.forEach(function (id, i) {
      var book = booksById[id];
      if (!book) return;
      var card = document.createElement("button");
      card.type = "button";
      card.className = "best-card";
      card.setAttribute("aria-label", (i + 1) + "위 " + book.title + " 상세 보기");
      var cover = document.createElement("div");
      cover.className = "best-cover";
      var rank = document.createElement("span");
      rank.className = "best-rank";
      rank.textContent = (i + 1) + "위";
      cover.appendChild(rank);
      coverInto(cover, book);
      var info = document.createElement("div");
      info.className = "best-info";
      info.innerHTML = '<span class="best-cat">' + esc(book.categoryLabel) + "</span>" +
        '<p class="best-title">' + esc(book.title) + "</p>" +
        '<span class="best-price">' + won(book.price) + "</span>";
      card.appendChild(cover);
      card.appendChild(info);
      card.addEventListener("click", function () { openModal(book); });
      grid.appendChild(card);
    });

    // 히어로 미니 표지
    var hb = els.heroBooks;
    hb.innerHTML = "";
    DATA.best.slice(0, 5).forEach(function (id) {
      var book = booksById[id];
      if (!book) return;
      var img = document.createElement("img");
      img.src = book.cover;
      img.alt = "";
      img.loading = "lazy";
      hb.appendChild(img);
    });
  }

  /* ---------- render: grid ---------- */
  function renderGrid() {
    var list = filtered();
    var total = list.length;
    var per = CONFIG.perPage;
    var pages = Math.max(1, Math.ceil(total / per));
    if (state.page > pages) state.page = pages;

    var start = (state.page - 1) * per;
    var pageItems = list.slice(start, start + per);

    var grid = els.bookGrid;
    grid.innerHTML = "";

    pageItems.forEach(function (book) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "book-card";
      card.setAttribute("aria-label", book.title + " 상세 보기");

      var cover = document.createElement("div");
      cover.className = "book-cover";
      if (book.bestRank && book.bestRank <= 20) {
        var badge = document.createElement("span");
        badge.className = "book-badge";
        badge.textContent = "BEST " + book.bestRank;
        cover.appendChild(badge);
      }
      coverInto(cover, book);

      var meta = document.createElement("div");
      meta.className = "book-meta";
      meta.innerHTML =
        '<span class="book-cat">' + esc(book.categoryLabel) + "</span>" +
        '<p class="book-title">' + esc(book.title) + "</p>" +
        '<p class="book-summary">' + esc(book.summary) + "</p>";

      var foot = document.createElement("div");
      foot.className = "book-foot";
      foot.innerHTML = '<span class="book-price">' + won(book.price) + "</span>" +
        (book.rental ? '<span class="book-rental">' + esc(book.rental) + "</span>" : "");

      card.appendChild(cover);
      card.appendChild(meta);
      card.appendChild(foot);
      card.addEventListener("click", function () { openModal(book); });
      grid.appendChild(card);
    });

    // 결과 표시
    els.empty.hidden = total !== 0;
    grid.hidden = total === 0;

    var desc = [];
    if (state.category !== "전체") desc.push(state.category);
    if (state.shop !== "전체") desc.push(state.shop);
    if (state.q) desc.push("‘" + state.q + "’ 검색");
    var label = desc.length ? desc.join(" · ") + " · " : "";
    els.resultCount.innerHTML = label + "총 <b>" + total + "</b>권" +
      (total ? " <span style='color:#8b929c'>(" + (start + 1) + "–" + (start + pageItems.length) + ")</span>" : "");

    var hasFilter = state.category !== "전체" || state.shop !== "전체" || !!state.q;
    els.resetBtn.hidden = !hasFilter;

    renderPagination(pages, total);
    els.searchClear.hidden = !state.q;
  }

  function renderPagination(pages, total) {
    var box = els.pagination;
    box.innerHTML = "";
    if (total <= CONFIG.perPage) return;

    var cur = state.page;
    function btn(label, page, opts) {
      opts = opts || {};
      var b = document.createElement("button");
      b.type = "button";
      b.className = "page-btn" + (opts.active ? " is-active" : "");
      b.innerHTML = label;
      b.disabled = !!opts.disabled;
      if (opts.active) b.setAttribute("aria-current", "page");
      b.addEventListener("click", function () {
        state.page = page;
        renderGrid();
        var y = els.catalog.getBoundingClientRect().top + window.pageYOffset - 84;
        window.scrollTo({ top: y, behavior: "smooth" });
      });
      return b;
    }

    box.appendChild(btn("‹ 이전", Math.max(1, cur - 1), { disabled: cur === 1 }));

    var win = 2;
    var startPage = Math.max(1, cur - win);
    var endPage = Math.min(pages, cur + win);
    if (startPage > 1) {
      box.appendChild(btn("1", 1));
      if (startPage > 2) {
        var e1 = document.createElement("span");
        e1.className = "page-ellipsis";
        e1.textContent = "…";
        box.appendChild(e1);
      }
    }
    for (var p = startPage; p <= endPage; p++) {
      box.appendChild(btn(String(p), p, { active: p === cur }));
    }
    if (endPage < pages) {
      if (endPage < pages - 1) {
        var e2 = document.createElement("span");
        e2.className = "page-ellipsis";
        e2.textContent = "…";
        box.appendChild(e2);
      }
      box.appendChild(btn(String(pages), pages));
    }
    box.appendChild(btn("다음 ›", Math.min(pages, cur + 1), { disabled: cur === pages }));
  }

  /* ---------- modal ---------- */
  function openModal(book) {
    lastFocused = document.activeElement;
    var body = els.modalBody;
    body.innerHTML = "";

    var wrap = document.createElement("div");
    wrap.className = "modal-grid";

    var coverCol = document.createElement("div");
    coverCol.className = "modal-cover";
    var frame = document.createElement("div");
    frame.className = "cover-frame";
    coverInto(frame, book, { eager: true });
    coverCol.appendChild(frame);

    var content = document.createElement("div");
    content.className = "modal-content";

    var descParas = String(book.description || "").split(/\n+/).filter(function (s) { return s.trim(); });
    var descHtml = descParas.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");

    var storeUrl = book.storeUrl || (CONFIG.smartstore.enabled && CONFIG.smartstore.baseUrl
      ? CONFIG.smartstore.baseUrl + encodeURIComponent(book.id) : "");

    content.innerHTML =
      '<div class="modal-cats">' +
        '<span class="badge-cat">' + esc(book.categoryLabel) + "</span>" +
        (book.shopCategoryLabel ? '<span class="badge-shop">' + esc(book.shopCategoryLabel) + "</span>" : "") +
      "</div>" +
      '<h3 class="modal-title" id="modal-title">' + esc(book.title) + "</h3>" +
      '<ul class="modal-meta">' +
        "<li>작가 <b>배명희</b></li>" +
        (book.pages ? "<li>분량 <b>" + book.pages + "쪽</b></li>" : "") +
        (book.regDate ? "<li>등록 <b>" + esc(book.regDate) + "</b></li>" : "") +
        (book.bestRank && book.bestRank <= 20 ? "<li>베스트 <b>" + book.bestRank + "위</b></li>" : "") +
      "</ul>" +
      '<p class="modal-price">' + won(book.price) + "</p>" +
      (book.rental ? '<p class="modal-rental">대여 ' + esc(book.rental) + "</p>" : "") +
      (book.tags && book.tags.length
        ? '<div class="modal-tags">' + book.tags.map(function (t) { return "<span>#" + esc(t) + "</span>"; }).join("") + "</div>"
        : "") +
      '<div class="modal-desc">' + descHtml + "</div>" +
      '<div class="modal-actions">' +
        '<a class="btn btn-gold" href="' + esc(book.url) + '" target="_blank" rel="noopener">유페이퍼에서 구매하기 ↗</a>' +
        (storeUrl
          ? '<a class="btn btn-smartstore" href="' + esc(storeUrl) + '" target="_blank" rel="noopener">스마트스토어에서 구매 ↗</a>'
          : "") +
      "</div>" +
      '<p class="modal-note">가격·분량·표지는 유페이퍼 등록 정보를 기준으로 합니다(' + esc(DATA.generatedAt) + " 확인). " +
      "결제와 파일 내려받기는 유페이퍼에서 진행됩니다. 월 9,900원 구독으로 전체 도서를 무제한으로 읽을 수도 있습니다.</p>";

    wrap.appendChild(coverCol);
    wrap.appendChild(content);
    body.appendChild(wrap);

    els.modal.hidden = false;
    document.body.style.overflow = "hidden";
    els.modalClose.focus();
    body.scrollTop = 0;
  }

  function closeModal() {
    els.modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  /* ---------- init ---------- */
  function bind() {
    els.searchInput.addEventListener("input", debounce(function (e) {
      state.q = e.target.value.trim();
      state.page = 1;
      renderGrid();
    }, 140));
    els.searchClear.addEventListener("click", function () {
      els.searchInput.value = "";
      state.q = "";
      state.page = 1;
      renderGrid();
      els.searchInput.focus();
    });
    els.sortSelect.addEventListener("change", function (e) {
      state.sort = e.target.value;
      state.page = 1;
      renderGrid();
    });
    els.resetBtn.addEventListener("click", resetAll);
    els.emptyReset.addEventListener("click", resetAll);

    els.modalClose.addEventListener("click", closeModal);
    els.modal.addEventListener("click", function (e) {
      if (e.target.getAttribute("data-close")) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !els.modal.hidden) closeModal();
    });
    // 모달 내부 포커스 가둠(간단)
    els.modal.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var f = els.modal.querySelectorAll('a[href], button:not([disabled])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function resetAll() {
    state.q = "";
    state.category = "전체";
    state.shop = "전체";
    state.page = 1;
    els.searchInput.value = "";
    renderCategoryGrid();
    renderTabs();
    renderShopChips();
    renderShopTabs();
    renderGrid();
  }

  function setCounts() {
    els.heroStats.innerHTML =
      "<li><strong>" + DATA.stats.total + "</strong><span>권의 전자책</span></li>" +
      "<li><strong>" + DATA.stats.categories + "</strong><span>개 분야</span></li>" +
      "<li><strong>" + DATA.stats.shopCategories + "</strong><span>개 작가 분류</span></li>";
    els.catalogTotal.textContent = DATA.stats.total + "권";
    if (DATA.author && DATA.author.intro) els.authorIntro.textContent = DATA.author.intro;
    var photo = $("author-photo");
    if (photo && DATA.author && DATA.author.photo) photo.src = DATA.author.photo;
  }

  function init(data) {
    DATA = data;
    booksById = {};
    DATA.books.forEach(function (b) { booksById[b.id] = b; });

    els = {
      categoryGrid: $("category-grid"),
      categoryTotal: $("category-total"),
      shopChips: $("shop-chips"),
      categoryTabs: $("category-tabs"),
      shopTabs: $("shop-tabs"),
      bestGrid: $("best-grid"),
      bookGrid: $("book-grid"),
      empty: $("empty-state"),
      emptyReset: $("empty-reset"),
      pagination: $("pagination"),
      resultCount: $("result-count"),
      resetBtn: $("reset-btn"),
      searchInput: $("search-input"),
      searchClear: $("search-clear"),
      sortSelect: $("sort-select"),
      modal: $("book-modal"),
      modalBody: $("modal-body"),
      modalClose: $("modal-close"),
      heroBooks: $("hero-books"),
      heroStats: $("hero-stats"),
      catalog: $("catalog"),
      catalogTotal: $("catalog-total"),
      authorIntro: $("author-intro")
    };

    setCounts();
    renderCategoryGrid();
    renderShopChips();
    renderTabs();
    renderShopTabs();
    renderBest();
    renderGrid();
    bind();
  }

  function load() {
    fetch("books.json", { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(init)
      .catch(function (err) {
        var grid = $("book-grid");
        if (grid) {
          grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">' +
            '<p class="empty-title">도서 정보를 불러오지 못했습니다.</p>' +
            "<p>잠시 후 새로고침해 주세요. (" + esc(err.message) + ")</p></div>";
        }
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
