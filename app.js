(() => {
  const TOTAL_FRAMES = 234;
  const FRAME_DIR = "frames";
  const framePath = (index) =>
    `${FRAME_DIR}/ezgif-frame-${String(index + 1).padStart(3, "0")}.jpg`;

  // DOM Elements (scroll animation stage)
  const canvas = document.getElementById("frameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const heroStage = document.getElementById("hero");
  const preloader = document.getElementById("preloader");
  const preloaderBar = document.getElementById("preloaderBar");
  const preloaderPct = document.getElementById("preloaderPct");
  const topProgress = document.getElementById("topProgress");
  const frameCurrentEl = document.getElementById("frameCurrent");
  const frameTotalEl = document.getElementById("frameTotal");
  const bufferStatus = document.getElementById("bufferStatus");
  const scrollCue = document.getElementById("scrollCue");
  const revealFooter = document.getElementById("revealFooter");
  const replayBtn = document.getElementById("replayBtn");

  const beats = Array.from(document.querySelectorAll(".beat"));
  const chapterDots = Array.from(document.querySelectorAll(".chapter-rail__dot"));

  frameTotalEl.textContent = String(TOTAL_FRAMES);

  // Beat windows matched to the exact visual narrative of the 234 frames
  const beatRanges = [
    { start: 0.0, holdStart: 0.0, holdEnd: 0.25, end: 0.34 },
    { start: 0.35, holdStart: 0.41, holdEnd: 0.55, end: 0.62 },
    { start: 0.63, holdStart: 0.67, holdEnd: 0.75, end: 0.8 },
  ];

  // State
  const images = new Array(TOTAL_FRAMES);
  const loaded = new Array(TOTAL_FRAMES).fill(false);
  let loadedCount = 0;
  let lastDrawnIndex = -1;
  let targetProgress = 0;
  let smoothProgress = 0;
  let viewportW = 0;
  let viewportH = 0;
  let dpr = 1;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportW = window.innerWidth;
    viewportH = window.innerHeight;
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);
    canvas.style.width = `${viewportW}px`;
    canvas.style.height = `${viewportH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (lastDrawnIndex >= 0) {
      drawFrame(lastDrawnIndex, true);
    }
  }

  function findNearestLoaded(index) {
    if (loaded[index]) return index;
    for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
      const prev = index - offset;
      const next = index + offset;
      if (prev >= 0 && loaded[prev]) return prev;
      if (next < TOTAL_FRAMES && loaded[next]) return next;
    }
    return -1;
  }

  function drawFrame(requestedIndex, force = false) {
    const resolved = findNearestLoaded(requestedIndex);
    if (resolved < 0) return;
    if (resolved === lastDrawnIndex && !force) return;

    const img = images[resolved];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const imgAspect = img.naturalWidth / img.naturalHeight;
    const viewAspect = viewportW / viewportH;
    const useContain = viewAspect < 1.0;

    let drawW;
    let drawH;

    if (useContain) {
      if (viewAspect > imgAspect) {
        drawH = viewportH;
        drawW = drawH * imgAspect;
      } else {
        drawW = viewportW;
        drawH = drawW / imgAspect;
      }
      ctx.fillStyle = "#080c12";
      ctx.fillRect(0, 0, viewportW, viewportH);
    } else {
      if (viewAspect > imgAspect) {
        drawW = viewportW;
        drawH = drawW / imgAspect;
      } else {
        drawH = viewportH;
        drawW = drawH * imgAspect;
      }
    }

    const x = (viewportW - drawW) * 0.5;
    const y = (viewportH - drawH) * 0.5;
    ctx.drawImage(img, x, y, drawW, drawH);
    lastDrawnIndex = resolved;
  }

  function computeHeroProgress() {
    const rect = heroStage.getBoundingClientRect();
    const scrollable = Math.max(1, heroStage.offsetHeight - window.innerHeight);
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  function computePageProgress() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(1, Math.max(0, window.scrollY / maxScroll));
  }

  function updateOverlays(p) {
    const isMobile = window.innerWidth <= 960;

    beats.forEach((el, i) => {
      const r = beatRanges[i];
      if (!r) return;
      let opacity = 0;
      let shift = 24;

      if (p >= r.start && p <= r.end) {
        if (p < r.holdStart && r.holdStart > r.start) {
          const t = (p - r.start) / (r.holdStart - r.start);
          opacity = t;
          shift = (1 - t) * 24;
        } else if (p > r.holdEnd) {
          const t = (p - r.holdEnd) / (r.end - r.holdEnd);
          opacity = 1 - t;
          shift = -t * 20;
        } else {
          opacity = 1;
          shift = 0;
        }
      }

      el.style.opacity = opacity.toFixed(3);
      if (isMobile) {
        el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
      } else {
        el.style.transform = `translate3d(0, calc(-50% + ${shift.toFixed(1)}px), 0)`;
      }
    });

    revealFooter.classList.toggle("is-visible", p >= 0.84);
    scrollCue.classList.toggle("is-hidden", p > 0.04);

    let activeChapter = 0;
    if (p >= 0.81) activeChapter = 3;
    else if (p >= 0.63) activeChapter = 2;
    else if (p >= 0.35) activeChapter = 1;
    chapterDots.forEach((dot, idx) => {
      dot.classList.toggle("is-active", idx === activeChapter);
    });
  }

  let lastPagePct = -1;
  let lastFrameText = "";
  let lastOverlayProgress = -1;

  function tick() {
    targetProgress = computeHeroProgress();

    if (reducedMotion) {
      smoothProgress = targetProgress;
    } else {
      smoothProgress += (targetProgress - smoothProgress) * 0.14;
      if (Math.abs(targetProgress - smoothProgress) < 0.0004) {
        smoothProgress = targetProgress;
      }
    }

    const frameIndex = Math.round(smoothProgress * (TOTAL_FRAMES - 1));
    drawFrame(frameIndex);

    const frameText = String(frameIndex + 1).padStart(3, "0");
    if (frameText !== lastFrameText) {
      frameCurrentEl.textContent = frameText;
      lastFrameText = frameText;
    }

    const pagePct = Number((computePageProgress() * 100).toFixed(2));
    if (pagePct !== lastPagePct) {
      topProgress.style.width = `${pagePct}%`;
      lastPagePct = pagePct;
    }

    if (Math.abs(smoothProgress - lastOverlayProgress) > 0.0002 || lastOverlayProgress < 0) {
      updateOverlays(smoothProgress);
      lastOverlayProgress = smoothProgress;
    }

    requestAnimationFrame(tick);
  }

  function loadSingleFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        images[index] = img;
        loaded[index] = true;
        loadedCount++;
        if (index === 0) {
          drawFrame(0, true);
        }
        if (loadedCount === TOTAL_FRAMES) {
          bufferStatus.classList.add("is-ready");
          bufferStatus.title = "All 234 frames cached";
        }
        resolve();
      };
      img.onerror = () => {
        loadedCount++;
        resolve();
      };
      img.src = framePath(index);
    });
  }

  async function runQueue(indices, concurrency, onProgress) {
    let cursor = 0;
    async function worker() {
      while (cursor < indices.length) {
        const idx = indices[cursor++];
        await loadSingleFrame(idx);
        if (onProgress) onProgress();
      }
    }
    const workers = Array.from({ length: concurrency }, worker);
    await Promise.all(workers);
  }

  async function startPreload() {
    const keyIndices = [];
    const restIndices = [];

    for (let i = 0; i < TOTAL_FRAMES; i++) {
      if (i === 0 || i === TOTAL_FRAMES - 1 || i % 8 === 0) {
        keyIndices.push(i);
      } else {
        restIndices.push(i);
      }
    }

    await loadSingleFrame(0);
    let keyDone = 1;
    const totalKeys = keyIndices.length;

    await runQueue(keyIndices.slice(1), 8, () => {
      keyDone++;
      const pct = Math.min(100, Math.round((keyDone / totalKeys) * 100));
      preloaderBar.style.width = `${pct}%`;
      preloaderPct.textContent = `${pct}%`;
    });

    preloader.classList.add("is-hidden");
    runQueue(restIndices, 8);
  }

  chapterDots.forEach((dot) => {
    dot.addEventListener("click", () => {
      const target = parseFloat(dot.dataset.targetProgress || "0");
      const scrollable = Math.max(1, heroStage.offsetHeight - window.innerHeight);
      window.scrollTo({
        top: heroStage.offsetTop + target * scrollable,
        behavior: "smooth",
      });
    });
  });

  if (replayBtn) {
    replayBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // ---- Interactive Launch Sections (below scroll animation) ----

  // Camera Lens Tabs
  const lensTabs = document.querySelectorAll(".lens-tab");
  const lensPanels = document.querySelectorAll(".lens-panel");
  lensTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      lensTabs.forEach((t) => {
        t.setAttribute("aria-selected", "false");
        t.setAttribute("tabindex", "-1");
        t.classList.remove("bg-primary", "text-on-primary");
        t.classList.add("bg-transparent", "text-on-surface-variant");
      });
      lensPanels.forEach((p) => p.setAttribute("hidden", ""));
      tab.setAttribute("aria-selected", "true");
      tab.setAttribute("tabindex", "0");
      tab.classList.remove("bg-transparent", "text-on-surface-variant");
      tab.classList.add("bg-primary", "text-on-primary");
      const target = document.getElementById(tab.getAttribute("aria-controls"));
      if (target) target.removeAttribute("hidden");
    });
  });

  // Battery Profile Tabs
  const batTabs = document.querySelectorAll(".bat-tab");
  const batPanels = document.querySelectorAll(".bat-panel");
  batTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      batTabs.forEach((t) => {
        t.setAttribute("aria-selected", "false");
        t.setAttribute("tabindex", "-1");
        t.classList.remove("bg-primary", "text-on-primary");
        t.classList.add("bg-transparent", "text-on-surface-variant");
      });
      batPanels.forEach((p) => p.setAttribute("hidden", ""));
      tab.setAttribute("aria-selected", "true");
      tab.setAttribute("tabindex", "0");
      tab.classList.remove("bg-transparent", "text-on-surface-variant");
      tab.classList.add("bg-primary", "text-on-primary");
      const target = document.getElementById(tab.getAttribute("aria-controls"));
      if (target) target.removeAttribute("hidden");
    });
  });

  // Configurator State (synced live with Cart & Checkout below)
  let selectedFinish = "Titanium Grey";
  let selectedStorage = "512GB";
  let basePrice = 1299;
  let tradeIn = false;
  let qty = 1;
  let care = false;

  const summaryFinish = document.getElementById("summary-finish");
  const summaryStorage = document.getElementById("summary-storage");
  const summaryPrice = document.getElementById("summary-price");
  const summaryTradeInRow = document.getElementById("summary-tradein-row");

  // Checkout elements
  const cartCountLabel = document.getElementById("cart-count-label");
  const cartVariantDesc = document.getElementById("cart-variant-desc");
  const qtyVal = document.getElementById("qty-val");
  const itemSubtotal = document.getElementById("item-subtotal");
  const sumSubtotal = document.getElementById("sum-subtotal");
  const sumCareRow = document.getElementById("sum-care-row");
  const sumCareAmt = document.getElementById("sum-care-amt");
  const sumTradeInRow = document.getElementById("sum-tradein-row");
  const sumTax = document.getElementById("sum-tax");
  const sumTotal = document.getElementById("sum-total");
  const payBtnLabel = document.getElementById("pay-btn-label");
  const monthlyRate = document.getElementById("monthly-rate");
  const payConfirm = document.getElementById("pay-confirm");

  function fmtMoney(num) {
    return "$" + num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function updateSummary() {
    const ram = selectedStorage === "256GB" ? "12GB RAM" : "16GB RAM";
    const configFinal = tradeIn ? basePrice - 450 : basePrice;

    // Update Configurator summary card
    if (summaryFinish) summaryFinish.textContent = selectedFinish;
    if (summaryStorage) summaryStorage.textContent = `${selectedStorage} · ${ram}`;
    if (summaryPrice) summaryPrice.textContent = `$${configFinal.toLocaleString("en-US")}`;
    if (summaryTradeInRow) summaryTradeInRow.classList.toggle("hidden", !tradeIn);

    // Sync Cart & Checkout section
    const sub = qty * basePrice;
    const careCost = care ? 149 * qty : 0;
    const tradeCredit = tradeIn ? 450 : 0;
    const taxable = Math.max(0, sub + careCost - tradeCredit);
    const tax = taxable * 0.085;
    const total = taxable + tax;

    if (cartCountLabel) {
      cartCountLabel.textContent = `01 / YOUR CART (${qty} ${qty === 1 ? "ITEM" : "ITEMS"})`;
    }
    if (cartVariantDesc) {
      cartVariantDesc.textContent = `${selectedStorage} NVMe · ${ram} · ${selectedFinish} · Unlocked 5G + S-Pen`;
    }
    if (qtyVal) qtyVal.textContent = String(qty);
    if (itemSubtotal) itemSubtotal.textContent = "$" + sub.toLocaleString("en-US");
    if (sumSubtotal) sumSubtotal.textContent = fmtMoney(sub);
    if (sumCareRow) sumCareRow.classList.toggle("hidden", !care);
    if (sumCareAmt) sumCareAmt.textContent = fmtMoney(careCost);
    if (sumTradeInRow) sumTradeInRow.classList.toggle("hidden", !tradeIn);
    if (sumTax) sumTax.textContent = fmtMoney(tax);
    if (sumTotal) sumTotal.textContent = fmtMoney(total);
    if (payBtnLabel) payBtnLabel.textContent = `Pay ${fmtMoney(total)}`;
    if (monthlyRate) monthlyRate.textContent = `$${(total / 24).toFixed(2)}/mo`;
    if (payConfirm) payConfirm.classList.add("hidden");
  }

  document.querySelectorAll(".finish-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".finish-btn").forEach((b) => {
        b.classList.remove("bg-surface-container-high", "border-primary");
        b.classList.add("bg-surface-container", "border-outline-variant");
      });
      btn.classList.remove("bg-surface-container", "border-outline-variant");
      btn.classList.add("bg-surface-container-high", "border-primary");
      selectedFinish = btn.getAttribute("data-finish");
      updateSummary();
    });
  });

  document.querySelectorAll(".storage-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".storage-btn").forEach((b) => {
        b.classList.remove("bg-surface-container-high", "border-primary");
        b.classList.add("bg-surface-container", "border-outline-variant");
      });
      btn.classList.remove("bg-surface-container", "border-outline-variant");
      btn.classList.add("bg-surface-container-high", "border-primary");
      selectedStorage = btn.getAttribute("data-storage");
      basePrice = parseInt(btn.getAttribute("data-price"), 10);
      updateSummary();
    });
  });

  const tradeInBtn = document.getElementById("tradein-toggle");
  if (tradeInBtn) {
    tradeInBtn.addEventListener("click", () => {
      tradeIn = !tradeIn;
      tradeInBtn.setAttribute("aria-pressed", String(tradeIn));
      if (tradeIn) {
        tradeInBtn.classList.remove("bg-surface", "text-on-surface", "border-outline-variant");
        tradeInBtn.classList.add("bg-primary", "text-on-primary", "border-primary");
        tradeInBtn.querySelector("span").textContent = "Trade-In Applied";
      } else {
        tradeInBtn.classList.remove("bg-primary", "text-on-primary", "border-primary");
        tradeInBtn.classList.add("bg-surface", "text-on-surface", "border-outline-variant");
        tradeInBtn.querySelector("span").textContent = "Add Trade-In";
      }
      updateSummary();
    });
  }

  // ---- 07 / Verified Customer Reviews Filter ----
  const revFilters = document.querySelectorAll(".rev-filter");
  const reviewCards = document.querySelectorAll(".review-card");
  revFilters.forEach((btn) => {
    btn.addEventListener("click", () => {
      revFilters.forEach((b) => {
        b.setAttribute("aria-selected", "false");
        b.classList.remove("bg-primary", "text-on-primary");
        b.classList.add("bg-transparent", "text-on-surface-variant");
      });
      btn.setAttribute("aria-selected", "true");
      btn.classList.remove("bg-transparent", "text-on-surface-variant");
      btn.classList.add("bg-primary", "text-on-primary");
      const topic = btn.getAttribute("data-filter");
      reviewCards.forEach((card) => {
        if (topic === "all" || card.getAttribute("data-topic") === topic) {
          card.removeAttribute("hidden");
        } else {
          card.setAttribute("hidden", "");
        }
      });
    });
  });

  // ---- 08 / Cart & Checkout Controls ----
  const qtyDec = document.getElementById("qty-dec");
  const qtyInc = document.getElementById("qty-inc");
  if (qtyDec) {
    qtyDec.addEventListener("click", () => {
      if (qty > 1) {
        qty--;
        updateSummary();
      }
    });
  }
  if (qtyInc) {
    qtyInc.addEventListener("click", () => {
      if (qty < 5) {
        qty++;
        updateSummary();
      }
    });
  }

  const careBtn = document.getElementById("care-toggle");
  if (careBtn) {
    careBtn.addEventListener("click", () => {
      care = !care;
      careBtn.setAttribute("aria-pressed", String(care));
      if (care) {
        careBtn.classList.remove("bg-surface", "text-on-surface", "border-outline-variant");
        careBtn.classList.add("bg-primary", "text-on-primary", "border-primary");
        careBtn.querySelector("span").textContent = "Care+ Added";
      } else {
        careBtn.classList.remove("bg-primary", "text-on-primary", "border-primary");
        careBtn.classList.add("bg-surface", "text-on-surface", "border-outline-variant");
        careBtn.querySelector("span").textContent = "Add +$149";
      }
      updateSummary();
    });
  }

  const payTabs = document.querySelectorAll(".pay-tab");
  const payPanels = document.querySelectorAll(".pay-panel");
  payTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      payTabs.forEach((t) => {
        t.setAttribute("aria-selected", "false");
        t.classList.remove("bg-primary", "text-on-primary");
        t.classList.add("bg-transparent", "text-on-surface-variant");
      });
      payPanels.forEach((p) => p.setAttribute("hidden", ""));
      tab.setAttribute("aria-selected", "true");
      tab.classList.remove("bg-transparent", "text-on-surface-variant");
      tab.classList.add("bg-primary", "text-on-primary");
      const target = document.getElementById(tab.getAttribute("aria-controls"));
      if (target) target.removeAttribute("hidden");
    });
  });

  const paySubmit = document.getElementById("pay-submit");
  if (paySubmit && payConfirm) {
    paySubmit.addEventListener("click", () => {
      const ram = selectedStorage === "256GB" ? "12GB RAM" : "16GB RAM";
      const sub = qty * basePrice;
      const careCost = care ? 149 * qty : 0;
      const tradeCredit = tradeIn ? 450 : 0;
      const total = Math.max(0, sub + careCost - tradeCredit) * 1.085;
      payConfirm.textContent = `Demo Order #S25U-90412 Confirmed · ${qty}× ${selectedFinish} (${selectedStorage}, ${ram}) · ${fmtMoney(total)}`;
      payConfirm.classList.remove("hidden");
    });
  }

  // Accessible keyboard navigation (ArrowLeft / ArrowRight / Home / End) for all tablists
  document.querySelectorAll('[role="tablist"]').forEach((tablist) => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    if (tabs.length < 2) return;
    tablist.addEventListener("keydown", (e) => {
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      let nextIdx = idx;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;
      else return;
      e.preventDefault();
      tabs[nextIdx].focus();
      tabs[nextIdx].click();
    });
  });

  // Format card expiration input cleanly (MM/YY)
  const expInput = document.querySelector('input[autocomplete="cc-exp"]');
  if (expInput) {
    expInput.addEventListener("input", () => {
      const digits = expInput.value.replace(/\D/g, "").slice(0, 4);
      expInput.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    });
  }

  // Recompute overlay positions cleanly when crossing mobile/desktop breakpoint
  window.addEventListener("resize", () => {
    lastOverlayProgress = -1;
  });

  updateSummary();

  // Boot
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(tick);
  startPreload();
})();
