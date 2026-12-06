(() => {
  "use strict";

  const DATA = window.WORKBOOK_DATA;
  const STORAGE_KEY = "si_workbook_state_v1";

  const SEVERITY_LABELS = {
    none: "Không có",
    low: "Nhẹ",
    medium: "Trung bình",
    high: "Nặng",
  };

  const SEVERITY_WEIGHT = {
    none: 0,
    low: 1,
    medium: 2,
    high: 3,
  };

  const MODALITY_FILTERS = [
    { id: "all", label: "Tất cả kỹ năng" },
    { id: "Tiền đình", label: "Tiền đình" },
    { id: "Xúc giác", label: "Xúc giác" },
    { id: "Tự cảm thụ bản thân", label: "Tự cảm thụ bản thân" },
    { id: "Tự chủ vận động", label: "Tự chủ vận động" },
    { id: "Phối hợp vận động", label: "Phối hợp vận động" },
    { id: "Thăng bằng", label: "Thăng bằng" },
    { id: "Gợi ý chung", label: "Gợi ý chung" },
  ];

  function createDefaultState() {
    return {
      activeView: "overview",
      theoryTab: "deficit",
      testMode: "form", // "form" | "results"
      profile: {
        name: "",
        dob: "",
        classRoom: "",
        evaluator: "",
      },
      checkedItems: {}, // { "domainId-itemIdx": true }
      severities: {}, // { domainId: "none" | "low" | "medium" | "high" }
      domainNotes: {}, // { domainId: "..." }
      activeChapterId: DATA.chapters[0].id,
      modalityFilter: "all",
      searchQuery: "",
      doneExercises: {}, // { "chapterId-catIdx-exIdx": true }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return { ...createDefaultState(), ...parsed };
    } catch {
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // ---------- Helpers for Test Scoring ----------
  function getDomainCheckedCount(domain) {
    let count = 0;
    domain.items.forEach((_, idx) => {
      if (state.checkedItems[`${domain.id}-${idx}`]) count++;
    });
    return count;
  }

  function getDomainSeverity(domain) {
    if (state.severities[domain.id]) return state.severities[domain.id];
    const checked = getDomainCheckedCount(domain);
    if (checked === 0) return "none";
    const ratio = checked / Math.max(domain.items.length, 1);
    if (ratio >= 0.6 || checked >= 5) return "high";
    if (ratio >= 0.3 || checked >= 3) return "medium";
    return "low";
  }

  function getTotalCheckedCount() {
    return DATA.checklist.reduce((sum, d) => sum + getDomainCheckedCount(d), 0);
  }

  function getTotalSymptomCount() {
    return DATA.checklist.reduce((sum, d) => sum + d.items.length, 0);
  }

  function getFlaggedDomains() {
    return DATA.checklist.filter((d) => {
      const sev = getDomainSeverity(d);
      return sev !== "none" || getDomainCheckedCount(d) > 0;
    });
  }

  function getFlaggedChapterIds() {
    const ids = new Set();
    getFlaggedDomains().forEach((d) => {
      d.recommendedChapters.forEach((ch) => ids.add(ch.id));
    });
    return ids;
  }

  // ---------- Navigation ----------
  function setActiveView(viewName) {
    state.activeView = viewName;
    saveState();

    document.querySelectorAll(".view-panel").forEach((el) => {
      const isMatch = el.id === `view-${viewName}`;
      el.hidden = !isMatch;
      el.classList.toggle("is-active", isMatch);
    });

    document.querySelectorAll(".primary-nav .nav-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.nav === viewName);
    });

    if (viewName === "test") {
      renderTestView();
    } else if (viewName === "training") {
      renderTrainingView();
    } else {
      renderTheoryTab();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateGlobalBadges() {
    const flaggedCount = getFlaggedDomains().length;
    const navBadge = document.getElementById("nav-test-badge");
    const modeCount = document.getElementById("results-flag-count");
    if (flaggedCount > 0) {
      navBadge.hidden = false;
      navBadge.textContent = flaggedCount;
    } else {
      navBadge.hidden = true;
    }
    if (modeCount) {
      modeCount.textContent = flaggedCount;
    }
  }

  // ---------- View 1: Theory & Overview ----------
  function renderTheoryTab() {
    const container = document.getElementById("theory-content");
    document.querySelectorAll(".theory-tabs .tab-btn").forEach((btn) => {
      const active = btn.dataset.theoryTab === state.theoryTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    const t = DATA.theory;
    if (state.theoryTab === "deficit") {
      container.innerHTML = `
        <h2>Cảm thấy thế nào khi thiếu điều hòa cảm giác</h2>
        ${t.sensoryDeficit
          .map(
            (sec) => `
          <h3>${esc(sec.title)}</h3>
          ${sec.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
        `
          )
          .join("")}
      `;
    } else if (state.theoryTab === "strategy") {
      container.innerHTML = `
        <h2>Chiến lược can thiệp &amp; Chuẩn bị lớp học</h2>
        ${t.interventionStrategy.map((p) => `<p>${esc(p)}</p>`).join("")}
        <h3>Chuẩn bị để làm việc với trẻ có nhu cầu đặc biệt</h3>
        ${t.preparation.map((p) => `<p>${esc(p)}</p>`).join("")}
      `;
    } else if (state.theoryTab === "guidelines") {
      container.innerHTML = `
        <h2>Những vấn đề quan tâm chung</h2>
        <p>${esc(t.generalGuidelines.intro)}</p>
        <ul>
          ${t.generalGuidelines.items.map((item) => `<li>${esc(item)}</li>`).join("")}
        </ul>
      `;
    } else if (state.theoryTab === "equipment") {
      container.innerHTML = `
        <h2>Gợi ý 60 dụng cụ và thiết bị cho phòng luyện tập</h2>
        <p>Danh sách các vật dụng thực hành hỗ trợ kích thích tiền đình, xúc giác, vận động tinh và tự cảm thụ bản thân.</p>
        <div class="equipment-grid">
          ${t.equipment
            .map(
              (item, idx) => `
            <div class="equipment-item">
              <span class="equipment-num">${idx + 1}.</span>
              <span>${esc(item)}</span>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }
  }

  // ---------- View 2: Screening Test & Results ----------
  function renderTestView() {
    updateGlobalBadges();
    const isResults = state.testMode === "results";
    document.getElementById("test-form-container").hidden = isResults;
    document.getElementById("test-results-container").hidden = !isResults;

    document.getElementById("btn-mode-form").classList.toggle("is-active", !isResults);
    document.getElementById("btn-mode-form").setAttribute("aria-selected", !isResults ? "true" : "false");
    document.getElementById("btn-mode-results").classList.toggle("is-active", isResults);
    document.getElementById("btn-mode-results").setAttribute("aria-selected", isResults ? "true" : "false");

    if (isResults) {
      renderResultsReport();
    } else {
      renderTestForm();
    }
  }

  function renderTestForm() {
    // Sync profile inputs
    document.getElementById("child-name").value = state.profile.name || "";
    document.getElementById("child-dob").value = state.profile.dob || "";
    document.getElementById("child-class").value = state.profile.classRoom || "";
    document.getElementById("child-evaluator").value = state.profile.evaluator || "";

    const totalChecked = getTotalCheckedCount();
    const totalSymptoms = getTotalSymptomCount();
    const pct = totalSymptoms ? Math.round((totalChecked / totalSymptoms) * 100) : 0;

    document.getElementById("rail-checked-summary").textContent = `${totalChecked} / ${totalSymptoms} mục`;
    document.getElementById("rail-progress-fill").style.width = `${pct}%`;
    document.getElementById("bottom-checked-count").textContent = totalChecked;
    document.getElementById("bottom-flagged-domains").textContent = getFlaggedDomains().length;

    // Render left rail domain links
    const navList = document.getElementById("domain-nav-list");
    navList.innerHTML = DATA.checklist
      .map((d) => {
        const c = getDomainCheckedCount(d);
        const sev = getDomainSeverity(d);
        const flagged = c > 0 || sev !== "none";
        return `
          <button type="button" class="domain-nav-item ${flagged ? "has-flags" : ""}" data-jump-domain="${d.id}">
            <span>${d.id}. ${esc(d.title)}</span>
            <span class="domain-nav-count">${c}/${d.items.length}</span>
          </button>
        `;
      })
      .join("");

    // Render domain cards
    const stack = document.getElementById("test-domains-container");
    stack.innerHTML = DATA.checklist
      .map((d) => {
        const sev = getDomainSeverity(d);
        const flagClass = sev !== "none" ? `is-flagged-${sev}` : "";
        return `
          <div class="domain-card ${flagClass}" id="domain-card-${d.id}">
            <div class="domain-card-head">
              <h3 class="domain-card-title">${d.id}. ${esc(d.title)}</h3>
              <div class="severity-group" role="group" aria-label="Mức độ lĩnh vực ${d.id}">
                ${["none", "low", "medium", "high"]
                  .map(
                    (s) => `
                  <button type="button"
                    class="sev-btn ${sev === s ? "is-selected" : ""}"
                    data-domain="${d.id}"
                    data-sev="${s}">
                    ${SEVERITY_LABELS[s]}
                  </button>
                `
                  )
                  .join("")}
              </div>
            </div>
            <div class="symptom-list">
              ${d.items
                .map((itemText, idx) => {
                  const key = `${d.id}-${idx}`;
                  const checked = !!state.checkedItems[key];
                  return `
                    <label class="symptom-item ${checked ? "is-checked" : ""}">
                      <input type="checkbox" data-symptom-key="${key}" data-domain-id="${d.id}" ${checked ? "checked" : ""} />
                      <span>${esc(itemText)}</span>
                    </label>
                  `;
                })
                .join("")}
            </div>
            <div class="domain-notes-row">
              <input type="text"
                class="domain-notes-input"
                data-note-domain="${d.id}"
                value="${esc(state.domainNotes[d.id] || "")}"
                placeholder="Ghi chú / biểu hiện khác cho mục ${d.id} (tùy chọn)..." />
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderResultsReport() {
    const sheet = document.getElementById("report-sheet");
    const totalChecked = getTotalCheckedCount();
    const totalSymptoms = getTotalSymptomCount();
    const flaggedDomains = getFlaggedDomains();

    // Sort flagged domains by severity weight desc, then symptom ratio desc
    const sortedFlagged = [...flaggedDomains].sort((a, b) => {
      const wa = SEVERITY_WEIGHT[getDomainSeverity(a)];
      const wb = SEVERITY_WEIGHT[getDomainSeverity(b)];
      if (wb !== wa) return wb - wa;
      const ra = getDomainCheckedCount(a) / Math.max(a.items.length, 1);
      const rb = getDomainCheckedCount(b) / Math.max(b.items.length, 1);
      return rb - ra;
    });

    const highCount = flaggedDomains.filter((d) => getDomainSeverity(d) === "high").length;
    const medCount = flaggedDomains.filter((d) => getDomainSeverity(d) === "medium").length;

    // Collect recommended training chapters with reasons
    const chapterMap = new Map();
    sortedFlagged.forEach((d) => {
      const sev = getDomainSeverity(d);
      d.recommendedChapters.forEach((ch) => {
        if (!chapterMap.has(ch.id)) {
          chapterMap.set(ch.id, { id: ch.id, title: ch.title, domains: [], maxSev: sev });
        }
        const entry = chapterMap.get(ch.id);
        entry.domains.push(`${d.id}. ${d.title} (${SEVERITY_LABELS[sev]})`);
        if (SEVERITY_WEIGHT[sev] > SEVERITY_WEIGHT[entry.maxSev]) {
          entry.maxSev = sev;
        }
      });
    });

    const todayStr = new Date().toLocaleDateString("vi-VN");
    const childName = state.profile.name.trim() || "Chưa nhập tên";
    const childDob = state.profile.dob.trim() || "—";
    const childClass = state.profile.classRoom.trim() || "—";
    const evaluator = state.profile.evaluator.trim() || "—";

    sheet.innerHTML = `
      <div class="report-header">
        <div>
          <h2 class="report-title">Báo cáo tổng hợp tiền thẩm định chức năng vận động</h2>
          <div class="report-meta">
            <span><strong>Họ tên trẻ:</strong> ${esc(childName)}</span>
            <span><strong>Tuổi / Ngày sinh:</strong> ${esc(childDob)}</span>
            <span><strong>Lớp / Phòng:</strong> ${esc(childClass)}</span>
            <span><strong>Người đánh giá:</strong> ${esc(evaluator)}</span>
            <span><strong>Ngày lập:</strong> ${todayStr}</span>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Lĩnh vực có dấu hiệu</div>
          <div class="kpi-value">${flaggedDomains.length} / 18</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tổng biểu hiện ghi nhận</div>
          <div class="kpi-value">${totalChecked} / ${totalSymptoms}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Mức độ Nặng / Trung bình</div>
          <div class="kpi-value">${highCount} nặng · ${medCount} TB</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Chương bài tập gợi ý</div>
          <div class="kpi-value">${chapterMap.size} chương</div>
        </div>
      </div>

      ${
        sortedFlagged.length === 0
          ? `<div class="empty-state">
              <p>Chưa có biểu hiện nào được đánh dấu. Hãy quay lại bài kiểm tra để chọn các biểu hiện quan sát được hoặc dùng nút <strong>Điền dữ liệu mẫu</strong> để xem thử báo cáo.</p>
            </div>`
          : `
        <div class="chart-section">
          <h3 class="card-heading">Biểu đồ tỷ lệ biểu hiện theo lĩnh vực có dấu hiệu</h3>
          <div class="chart-bars">
            ${sortedFlagged
              .map((d) => {
                const c = getDomainCheckedCount(d);
                const pct = Math.round((c / Math.max(d.items.length, 1)) * 100);
                const sev = getDomainSeverity(d);
                return `
                  <div class="chart-row">
                    <div class="chart-label">${d.id}. ${esc(d.title)}</div>
                    <div class="chart-track">
                      <div class="chart-bar-fill sev-${sev}" style="width: ${Math.max(pct, 6)}%"></div>
                    </div>
                    <div class="chart-val">${c}/${d.items.length} (${SEVERITY_LABELS[sev]})</div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>

        ${
          chapterMap.size > 0
            ? `
          <div>
            <h3 class="card-heading">Lộ trình tập luyện gợi ý (bấm để mở bài tập đọc online)</h3>
            <div class="rec-chapters-grid">
              ${Array.from(chapterMap.values())
                .map(
                  (rec) => `
                <div class="rec-chapter-card">
                  <div>
                    <h4 class="rec-chapter-title">${esc(rec.title)}</h4>
                    <p class="rec-chapter-reason">Liên quan: ${esc(rec.domains.join("; "))}</p>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary no-print" data-open-chapter="${rec.id}">
                    Mở chương bài tập
                  </button>
                </div>
              `
                )
                .join("")}
            </div>
          </div>
        `
            : ""
        }
      `
      }

      <div>
        <h3 class="card-heading">Bảng tóm tắt đầy đủ 18 lĩnh vực (theo mẫu sách bài tập)</h3>
        <div class="summary-table-wrap">
          <table class="summary-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Lĩnh vực đánh giá</th>
                <th>Tình trạng</th>
                <th>Mức độ</th>
                <th>Số biểu hiện</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              ${DATA.checklist
                .map((d) => {
                  const c = getDomainCheckedCount(d);
                  const sev = getDomainSeverity(d);
                  const hasIssue = c > 0 || sev !== "none";
                  return `
                    <tr>
                      <td>${d.id}</td>
                      <td><strong>${esc(d.title)}</strong></td>
                      <td>${hasIssue ? "Có" : "Không"}</td>
                      <td><span class="sev-pill ${sev}">${SEVERITY_LABELS[sev]}</span></td>
                      <td>${c} / ${d.items.length}</td>
                      <td>${esc(state.domainNotes[d.id] || "—")}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ---------- View 3: Online Training Reader ----------
  function renderTrainingView() {
    const flaggedChapterIds = getFlaggedChapterIds();
    const hintEl = document.getElementById("sidebar-flagged-hint");
    hintEl.hidden = flaggedChapterIds.size === 0;

    // Render TOC
    const tocList = document.getElementById("chapter-toc-list");
    tocList.innerHTML = DATA.chapters
      .map((ch, idx) => {
        const isActive = ch.id === state.activeChapterId && !state.searchQuery.trim();
        const isFlagged = flaggedChapterIds.has(ch.id);
        return `
          <button type="button"
            class="toc-btn ${isActive ? "is-active" : ""}"
            data-select-chapter="${ch.id}">
            <span>${idx + 1}. ${esc(ch.title)}</span>
            ${isFlagged ? '<span class="toc-flag-dot" title="Gợi ý từ kết quả test"></span>' : ""}
          </button>
        `;
      })
      .join("");

    // Render modality filters
    const filterContainer = document.getElementById("modality-filters");
    filterContainer.innerHTML = MODALITY_FILTERS.map(
      (f) => `
      <button type="button"
        class="filter-pill ${state.modalityFilter === f.id ? "is-active" : ""}"
        data-modality="${f.id}">
        ${esc(f.label)}
      </button>
    `
    ).join("");

    const searchInput = document.getElementById("exercise-search");
    if (searchInput.value !== state.searchQuery) {
      searchInput.value = state.searchQuery;
    }

    const article = document.getElementById("chapter-reader-content");
    const q = state.searchQuery.trim().toLowerCase();

    if (q) {
      renderSearchResults(article, q);
    } else {
      renderChapterContent(article);
    }
  }

  function categoryMatchesModality(catName, filterId) {
    if (filterId === "all") return true;
    return catName.toLowerCase().includes(filterId.toLowerCase());
  }

  function renderSearchResults(container, query) {
    const matches = [];
    DATA.chapters.forEach((ch) => {
      const chMatches = [];
      ch.categories.forEach((cat, catIdx) => {
        if (!categoryMatchesModality(cat.name, state.modalityFilter)) return;
        cat.exercises.forEach((ex, exIdx) => {
          const textMatch = ex.text.toLowerCase().includes(query);
          const subMatch = ex.subitems.some((s) => s.toLowerCase().includes(query));
          if (textMatch || subMatch) {
            chMatches.push({ catName: cat.name, catIdx, exIdx, ex });
          }
        });
      });
      if (chMatches.length > 0) {
        matches.push({ chapter: ch, items: chMatches });
      }
    });

    const totalHits = matches.reduce((s, m) => s + m.items.length, 0);

    if (totalHits === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <p>Không tìm thấy bài tập nào phù hợp với từ khóa "<strong>${esc(query)}</strong>".</p>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-clear-search">Xóa bộ lọc tìm kiếm</button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="chapter-header">
        <h2 class="chapter-title">Kết quả tìm kiếm: "${esc(query)}"</h2>
        <div class="chapter-meta-row">
          <span>Tìm thấy <strong>${totalHits}</strong> bài tập trong <strong>${matches.length}</strong> chương</span>
          <button type="button" class="btn btn-sm btn-ghost" id="btn-clear-search">Xóa tìm kiếm</button>
        </div>
      </div>
      ${matches
        .map(
          (m) => `
        <div class="exercise-category">
          <h3 class="category-heading">
            ${esc(m.chapter.title)}
            <button type="button" class="btn btn-sm btn-ghost" data-jump-chapter="${m.chapter.id}">Mở chương này</button>
          </h3>
          <ul class="exercise-list">
            ${m.items.map((item) => renderExerciseItemHTML(m.chapter.id, item.catIdx, item.exIdx, item.ex, item.catName)).join("")}
          </ul>
        </div>
      `
        )
        .join("")}
    `;
  }

  function renderExerciseItemHTML(chapterId, catIdx, exIdx, ex, catLabel) {
    const key = `${chapterId}-${catIdx}-${exIdx}`;
    const isDone = !!state.doneExercises[key];
    return `
      <li class="exercise-item ${isDone ? "is-done" : ""}">
        <input type="checkbox" class="exercise-check" data-ex-key="${key}" ${isDone ? "checked" : ""} aria-label="Đánh dấu đã thực hành" />
        <div class="exercise-body">
          ${catLabel ? `<div><small><strong>${esc(catLabel)}</strong></small></div>` : ""}
          <div>${esc(ex.text)}</div>
          ${
            ex.subitems.length > 0
              ? `<ul class="exercise-sublist">${ex.subitems.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
              : ""
          }
        </div>
      </li>
    `;
  }

  function renderChapterContent(container) {
    const chIdx = DATA.chapters.findIndex((c) => c.id === state.activeChapterId);
    const ch = DATA.chapters[chIdx >= 0 ? chIdx : 0];
    const prevCh = chIdx > 0 ? DATA.chapters[chIdx - 1] : null;
    const nextCh = chIdx < DATA.chapters.length - 1 ? DATA.chapters[chIdx + 1] : null;

    const filteredCats = ch.categories
      .map((cat, catIdx) => ({ cat, catIdx }))
      .filter(({ cat }) => categoryMatchesModality(cat.name, state.modalityFilter));

    const totalEx = ch.categories.reduce((s, c) => s + c.exercises.length, 0);

    container.innerHTML = `
      <div class="chapter-header">
        <h2 class="chapter-title">${chIdx + 1}. ${esc(ch.title)}</h2>
        <div class="chapter-meta-row">
          <span>${ch.categories.length} nhóm kỹ năng · ${totalEx} bài tập thực hành</span>
        </div>
      </div>

      ${
        ch.signs.length > 0
          ? `
        <div class="signs-box">
          <h3>Dấu hiệu nhận biết (Nếu có một hoặc nhiều đặc điểm dưới đây):</h3>
          <ol>
            ${ch.signs.map((s) => `<li>${esc(s)}</li>`).join("")}
          </ol>
        </div>
      `
          : ""
      }

      ${
        filteredCats.length === 0
          ? `<div class="empty-state">Chương này không có bài tập thuộc nhóm kỹ năng đã lọc. Hãy chọn "Tất cả kỹ năng".</div>`
          : filteredCats
              .map(
                ({ cat, catIdx }) => `
              <div class="exercise-category">
                <h3 class="category-heading">${esc(cat.name)}</h3>
                <ul class="exercise-list">
                  ${cat.exercises
                    .map((ex, exIdx) => renderExerciseItemHTML(ch.id, catIdx, exIdx, ex, null))
                    .join("")}
                </ul>
              </div>
            `
              )
              .join("")
      }

      ${
        ch.caseStudy.length > 0
          ? `
        <div class="case-study-box">
          <h3>Trường hợp cụ thể</h3>
          ${ch.caseStudy.map((p) => `<p>${esc(p)}</p>`).join("")}
        </div>
      `
          : ""
      }

      <div class="chapter-pager">
        <div>
          ${
            prevCh
              ? `<button type="button" class="btn btn-secondary" data-select-chapter="${prevCh.id}">Chương trước: ${esc(prevCh.title)}</button>`
              : ""
          }
        </div>
        <div>
          ${
            nextCh
              ? `<button type="button" class="btn btn-primary" data-select-chapter="${nextCh.id}">Chương tiếp: ${esc(nextCh.title)}</button>`
              : ""
          }
        </div>
      </div>
    `;
  }

  // ---------- Demo Data & Reset ----------
  function fillDemoData() {
    state.profile = {
      name: "Nguyễn Minh An",
      dob: "6 tuổi",
      classRoom: "Lớp 1A",
      evaluator: "Cô Lan (GVCN)",
    };
    state.checkedItems = {
      "2-0": true,
      "2-2": true,
      "2-4": true,
      "2-11": true,
      "8-0": true,
      "8-1": true,
      "8-4": true,
      "9-0": true,
      "9-4": true,
      "9-7": true,
      "10-1": true,
      "10-2": true,
      "10-4": true,
      "10-6": true,
      "12-0": true,
      "12-2": true,
    };
    state.severities = {
      2: "medium",
      8: "medium",
      9: "low",
      10: "high",
      12: "low",
    };
    state.domainNotes = {
      10: "Cầm bút quá chặt, dễ mỏi tay khi tô màu và viết nét nhỏ.",
    };
    saveState();
    renderTestView();
  }

  function resetTestData() {
    state.profile = { name: "", dob: "", classRoom: "", evaluator: "" };
    state.checkedItems = {};
    state.severities = {};
    state.domainNotes = {};
    state.testMode = "form";
    saveState();
    renderTestView();
  }

  // ---------- Event Delegation ----------
  document.addEventListener("click", (e) => {
    const navTrigger = e.target.closest("[data-nav]");
    if (navTrigger) {
      setActiveView(navTrigger.dataset.nav);
      return;
    }

    const theoryTab = e.target.closest("[data-theory-tab]");
    if (theoryTab) {
      state.theoryTab = theoryTab.dataset.theoryTab;
      saveState();
      renderTheoryTab();
      return;
    }

    const jumpDomain = e.target.closest("[data-jump-domain]");
    if (jumpDomain) {
      const card = document.getElementById(`domain-card-${jumpDomain.dataset.jumpDomain}`);
      if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const sevBtn = e.target.closest(".sev-btn");
    if (sevBtn) {
      state.severities[sevBtn.dataset.domain] = sevBtn.dataset.sev;
      saveState();
      renderTestView();
      return;
    }

    const openChapterBtn = e.target.closest("[data-open-chapter]");
    if (openChapterBtn) {
      state.activeChapterId = openChapterBtn.dataset.openChapter;
      state.searchQuery = "";
      state.modalityFilter = "all";
      saveState();
      setActiveView("training");
      return;
    }

    const selectChapterBtn = e.target.closest("[data-select-chapter]");
    if (selectChapterBtn) {
      state.activeChapterId = selectChapterBtn.dataset.selectChapter;
      state.searchQuery = "";
      saveState();
      document.getElementById("training-sidebar").classList.remove("is-open");
      renderTrainingView();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const jumpChapterBtn = e.target.closest("[data-jump-chapter]");
    if (jumpChapterBtn) {
      state.activeChapterId = jumpChapterBtn.dataset.jumpChapter;
      state.searchQuery = "";
      saveState();
      renderTrainingView();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const filterPill = e.target.closest("[data-modality]");
    if (filterPill) {
      state.modalityFilter = filterPill.dataset.modality;
      saveState();
      renderTrainingView();
      return;
    }

    if (e.target.id === "btn-clear-search") {
      state.searchQuery = "";
      saveState();
      renderTrainingView();
      return;
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-symptom-key]")) {
      const key = e.target.dataset.symptomKey;
      const domId = Number(e.target.dataset.domainId);
      if (e.target.checked) {
        state.checkedItems[key] = true;
      } else {
        delete state.checkedItems[key];
      }
      // Reset manual severity override if all unchecked
      const domain = DATA.checklist.find((d) => d.id === domId);
      if (domain && getDomainCheckedCount(domain) === 0 && !state.severities[domId]) {
        delete state.severities[domId];
      }
      saveState();
      renderTestView();
      return;
    }

    if (e.target.matches("[data-ex-key]")) {
      const key = e.target.dataset.exKey;
      if (e.target.checked) {
        state.doneExercises[key] = true;
      } else {
        delete state.doneExercises[key];
      }
      saveState();
      renderTrainingView();
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "child-name") {
      state.profile.name = e.target.value;
      saveState();
    } else if (e.target.id === "child-dob") {
      state.profile.dob = e.target.value;
      saveState();
    } else if (e.target.id === "child-class") {
      state.profile.classRoom = e.target.value;
      saveState();
    } else if (e.target.id === "child-evaluator") {
      state.profile.evaluator = e.target.value;
      saveState();
    } else if (e.target.matches("[data-note-domain]")) {
      state.domainNotes[e.target.dataset.noteDomain] = e.target.value;
      saveState();
    } else if (e.target.id === "exercise-search") {
      state.searchQuery = e.target.value;
      saveState();
      renderTrainingView();
    }
  });

  // Static button bindings
  document.getElementById("btn-mode-form").addEventListener("click", () => {
    state.testMode = "form";
    saveState();
    renderTestView();
  });

  document.getElementById("btn-mode-results").addEventListener("click", () => {
    state.testMode = "results";
    saveState();
    renderTestView();
  });

  document.getElementById("btn-view-results-bottom").addEventListener("click", () => {
    state.testMode = "results";
    saveState();
    renderTestView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("btn-back-to-test").addEventListener("click", () => {
    state.testMode = "form";
    saveState();
    renderTestView();
  });

  document.getElementById("btn-print-report").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("btn-fill-demo").addEventListener("click", fillDemoData);
  document.getElementById("btn-reset-test").addEventListener("click", resetTestData);

  document.getElementById("btn-open-toc").addEventListener("click", () => {
    document.getElementById("training-sidebar").classList.add("is-open");
  });

  document.getElementById("btn-close-toc").addEventListener("click", () => {
    document.getElementById("training-sidebar").classList.remove("is-open");
  });

  // Initial boot
  updateGlobalBadges();
  setActiveView(state.activeView || "overview");
})();
