import { COLUMN_KEY_MAP, AppState, Utils, DOM } from './state.js';
import { GeneralStats, TopRankedStats, Chart, OverTimeChart } from './charts.js';

// js/render.js — Lazy DOM Rendering, Event Delegation, Stats & SortableJS Rankings Sync

const Stats = {
    updateCreditCount() {
        const count = AppState.coasters.length;
        Utils.getElement('creditCount').textContent = `${count} Credit${count !== 1 ? 's' : ''}`;
        this.autoFitStatBoxes();
    },
    updateAverageRating() {
        const ratedCoasters = AppState.coasters.filter(c => c.rating > 0);
        if (ratedCoasters.length === 0) {
            Utils.getElement('averageRating').textContent = 'Avg: —';
            this.autoFitStatBoxes();
            return;
        }
        const average = ratedCoasters.reduce((acc, c) => acc + c.rating, 0) / ratedCoasters.length;
        Utils.getElement('averageRating').textContent = `Avg: ${average.toFixed(2)}`;
        this.autoFitStatBoxes();
    },
    autoFitStatBoxes() {
        const boxes = [Utils.getElement('creditCount'), Utils.getElement('averageRating')];
        const maxFontSize = window.innerWidth <= 768 ? 17 : 22;
        const minFontSize = 10;
        const sizes = boxes.map(box => {
            box.style.fontSize = maxFontSize + 'px';
            let fontSize = maxFontSize;
            while (fontSize > minFontSize && box.scrollWidth > box.clientWidth) {
                fontSize -= 0.5;
                box.style.fontSize = fontSize + 'px';
            }
            return fontSize;
        });
        const syncedSize = Math.min(...sizes);
        boxes.forEach(box => box.style.fontSize = syncedSize + 'px');
    }
};

const Filters = {
    apply() {
        const searchTerm = Utils.getElement('searchInput').value.toLowerCase();
        const continent = Utils.getElement('filterContinent')?.value || '';
        const tableContinent = Utils.getElement('tableFilterContinent');
        if (tableContinent && tableContinent.value !== continent) tableContinent.value = continent;
        const park = Utils.getElement('filterPark').value;
        const manufacturer = Utils.getElement('filterManufacturer').value;
        const category = Utils.getElement('filterCategory').value;
        const type = Utils.getElement('filterType').value;
        const status = Utils.getElement('filterStatus').value;
        const minRating = Utils.parseRating(Utils.getElement('filterRating').value);
        
        AppState.filtered = AppState.coasters.filter(coaster => {
            if (searchTerm && !`${coaster.name || ''} ${coaster.park || ''} ${coaster.manufacturer || ''}`.toLowerCase().includes(searchTerm)) return false;
            if (continent && coaster.continent !== continent) return false;
            if (park && coaster.park !== park) return false;
            if (manufacturer && coaster.manufacturer !== manufacturer) return false;
            if (category && coaster.category !== category) return false;
            if (type && coaster.type !== type) return false;
            if (status && coaster.status !== status) return false;
            if (minRating > 0 && coaster.rating < minRating) return false;
            if (AppState.newCreditsOnly && !coaster.newCredit) return false;
            return true;
        });
        this.sortCards();

        // Mark filtered views dirty and only render what is currently visible
        AppState.dirtyTabs.add('credits');
        AppState.dirtyTabs.add('spreadsheet');
        Render.renderActiveTab();
    },
    sortCards() {
        const ranked = [], unranked = [];
        AppState.filtered.forEach(c => {
            if (c.ranking > 0) ranked.push(c);
            else unranked.push(c);
        });
        ranked.sort((a, b) => a.ranking - b.ranking);
        unranked.sort((a, b) => {
            const ratingDiff = b.rating - a.rating;
            return ratingDiff !== 0 ? ratingDiff : (a.name || '').localeCompare(b.name || '');
        });
        AppState.filtered = [...ranked, ...unranked];
    },
    togglePanel() { Utils.getElement('filterPanel').classList.toggle('active'); },
    toggleNewCredits() {
        AppState.newCreditsOnly = !AppState.newCreditsOnly;
        const btn = Utils.getElement('filterNewCreditsBtn');
        if (btn) {
            btn.classList.toggle('active', AppState.newCreditsOnly);
            btn.setAttribute('aria-pressed', String(AppState.newCreditsOnly));
        }
        this.apply();
    },
    reset() {
        const search = Utils.getElement('searchInput');
        if (search) search.value = '';
        ['filterContinent', 'tableFilterContinent', 'filterPark', 'filterManufacturer', 'filterCategory', 'filterType', 'filterStatus', 'filterRating'].forEach(id => {
            const el = Utils.getElement(id);
            if (el) el.value = '';
        });
        AppState.newCreditsOnly = false;
        const newBtn = Utils.getElement('filterNewCreditsBtn');
        if (newBtn) {
            newBtn.classList.remove('active');
            newBtn.setAttribute('aria-pressed', 'false');
        }
        this.apply();
    }
};

const Render = {
    _sortableInstance: null,
    _delegationInitialized: false,

    markAllDirty() {
        ['credits', 'rankings', 'parks', 'statistics', 'spreadsheet'].forEach(t => AppState.dirtyTabs.add(t));
    },

    renderActiveTab() {
        const tab = AppState.activeTab || 'credits';
        if (!AppState.dirtyTabs.has(tab)) return;

        if (tab === 'credits') {
            this.coasters();
        } else if (tab === 'rankings') {
            this.rankings();
        } else if (tab === 'parks') {
            if (typeof window.ParksView !== 'undefined') window.ParksView.render();
        } else if (tab === 'spreadsheet') {
            this.spreadsheet();
        } else if (tab === 'statistics') {
            if (typeof window._syncChartAspect === 'function') window._syncChartAspect();
            if (typeof GeneralStats !== 'undefined' && GeneralStats.instance) GeneralStats.update();
            if (typeof TopRankedStats !== 'undefined' && TopRankedStats.newCreditsInstance) TopRankedStats.update();
            if (typeof Chart !== 'undefined' && Chart.instance) Chart.update();
            if (typeof OverTimeChart !== 'undefined' && OverTimeChart.instance) OverTimeChart.update();
        }
        AppState.dirtyTabs.delete(tab);
    },

    initDelegation() {
        if (this._delegationInitialized) return;
        this._delegationInitialized = true;

        const findCoasterById = (id) => AppState.coasters.find(c => c.id === id);

        // 1. Delegated click listener for Credits Grid
        const grid = Utils.getElement('coasterGrid');
        if (grid) {
            grid.addEventListener('click', (e) => {
                const card = e.target.closest('.coaster-card[data-id]');
                if (!card) return;
                const coaster = findCoasterById(card.dataset.id);
                if (coaster) Modals.showDetail(coaster);
            });
        }

        // 2. Delegated click listener for Spreadsheet Header sorting
        const thead = Utils.getElement('tableHead');
        if (thead) {
            thead.addEventListener('click', (e) => {
                const th = e.target.closest('th[data-column]');
                if (!th) return;
                Spreadsheet.sortByColumn(th.dataset.column);
            });
        }

        // 3. Delegated click listener for Spreadsheet Body rows & comments cells
        const tbody = Utils.getElement('tableBody');
        if (tbody) {
            tbody.addEventListener('click', (e) => {
                const commentCell = e.target.closest('td.comments-cell[data-full-text]');
                if (commentCell) {
                    e.stopPropagation();
                    const modal = Utils.getElement('commentsModal');
                    Utils.getElement('commentsModalTitle').textContent = commentCell.dataset.rideName || '';
                    Utils.getElement('commentsModalBody').textContent = commentCell.dataset.fullText || '';
                    modal.classList.add('active');
                    Modals._lockScroll();
                    return;
                }
                const row = e.target.closest('tr[data-id]');
                if (!row) return;
                const coaster = findCoasterById(row.dataset.id);
                if (coaster) Modals.showDetail(coaster);
            });
        }

        // 4. Delegated click listener for Rankings List (blocks clicks from/after drag handle use)
        const rankingsList = Utils.getElement('rankingsList');
        if (rankingsList) {
            const markHandleTouch = (e) => {
                if (e.target.closest('.drag-handle')) {
                    this._handleTouchedAt = Date.now();
                }
            };
            rankingsList.addEventListener('pointerdown', markHandleTouch, true);
            rankingsList.addEventListener('mousedown', markHandleTouch, true);
            rankingsList.addEventListener('touchstart', markHandleTouch, { capture: true, passive: true });

            rankingsList.addEventListener('click', (e) => {
                if (e.target.closest('.drag-handle')) {
                    e.stopPropagation();
                    return;
                }
                if (this._isDraggingRankings) return;
                const now = Date.now();
                if (now - (this._lastRankingsDragEnd || 0) < 450) return;
                if (now - (this._handleTouchedAt || 0) < 450) return;

                const item = e.target.closest('.ranking-item');
                if (!item) return;
                const row = item.closest('.ranking-row[data-id]');
                if (!row) return;
                const coaster = findCoasterById(row.dataset.id);
                if (coaster) Modals.showDetail(coaster);
            });
        }
    },

    coasterCard(coaster) {
        const card = document.createElement('div');
        card.className = 'coaster-card';
        card.dataset.id = coaster.id;
        if (coaster.newCredit) card.classList.add('new-credit');
        if (coaster.status === 'Defunct') card.classList.add('defunct');
        
        const rating = coaster.rating;
        const ratingPercent = (rating / 10) * 100;
        const ratingColor = rating > 0 ? Utils.getRatingColor(rating) : '#64748b';
        const statusClass = coaster.status === 'Operating' ? 'status-operating' : coaster.status === 'SBNO' ? 'status-sbno' : 'status-defunct';
        
        card.innerHTML = `
            <div class="card-header">
                <div class="card-title">${Utils.escapeHtml(coaster.name)}</div>
                ${coaster.ranking > 0 ? `<div class="ranking-badge" style="--rating-color: ${ratingColor};">#${coaster.ranking}</div>` : ''}
            </div>
            <div class="card-park">${Utils.escapeHtml(coaster.park)}</div>
            <div class="card-details">
                <div class="detail-row">
                    <span class="detail-label">Manufacturer</span>
                    <span class="detail-value">${Utils.escapeHtml(coaster.manufacturer || '—')}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Type</span>
                    <span class="detail-value">${Utils.escapeHtml(coaster.type || '—')}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Status</span>
                    <span class="status-badge ${statusClass}">${Utils.escapeHtml(coaster.status || 'Unknown')}</span>
                </div>
            </div>
            ${rating > 0 ? `
            <div class="rating-display">
                <div class="rating-stars">
                    <div class="rating-fill" style="width: ${ratingPercent}%; background: ${ratingColor};"></div>
                </div>
                <div class="rating-number" style="color: ${ratingColor};">${rating.toFixed(2)}</div>
            </div>
            ` : ''}
        `;
        return card;
    },

    coasters() {
        const grid = Utils.getElement('coasterGrid');
        const noResults = Utils.getElement('noResults');
        grid.innerHTML = '';
        if (AppState.filtered.length === 0) {
            grid.style.display = 'none';
            noResults.style.display = 'block';
            return;
        }
        grid.style.display = 'grid';
        noResults.style.display = 'none';
        const fragment = document.createDocumentFragment();
        AppState.filtered.forEach(coaster => {
            fragment.appendChild(Render.coasterCard(coaster));
        });
        grid.appendChild(fragment);
    },

    spreadsheet() {
        const thead = Utils.getElement('tableHead');
        const tbody = Utils.getElement('tableBody');
        const headerRow = document.createElement('tr');
        
        Object.entries(AppState.columns).forEach(([column, visible]) => {
            if (!visible) return;
            const th = document.createElement('th');
            th.textContent = column;
            th.dataset.column = column;
            const sortIdx = AppState.sort.findIndex(s => s.column === column);
            if (sortIdx !== -1) {
                const entry = AppState.sort[sortIdx];
                th.classList.add(entry.direction === 'asc' ? 'sorted-asc' : 'sorted-desc');
                if (AppState.sort.length > 1) th.dataset.sortPriority = AppState.sort.length - sortIdx;
            }
            headerRow.appendChild(th);
        });
        thead.innerHTML = '';
        thead.appendChild(headerRow);
        
        const fragment = document.createDocumentFragment();
        const sortedData = Spreadsheet.getSortedData();
        
        sortedData.forEach(coaster => {
            const row = document.createElement('tr');
            row.dataset.id = coaster.id;
            if (coaster.newCredit) row.classList.add('new-credit-row');
            if (coaster.status === 'Defunct') row.classList.add('defunct-row');

            Object.entries(AppState.columns).forEach(([column, visible]) => {
                if (!visible) return;
                const key = COLUMN_KEY_MAP[column] || column;
                const td = document.createElement('td');
                td.dataset.column = column;

                if (column === 'Rating') {
                    td.textContent = coaster.rating > 0 ? coaster.rating.toFixed(2) : '—';
                } else if (column === 'Ranking') {
                    td.textContent = coaster.ranking > 0 ? String(coaster.ranking) : '—';
                } else if (column === 'Weighted Ranking') {
                    td.textContent = coaster.weightedRanking ? String(Math.round(coaster.weightedRanking)) : '—';
                } else if (column === 'New Credit') {
                    td.textContent = coaster.newCredit ? 'Yes' : 'No';
                } else if (column === 'Comments') {
                    td.classList.add('comments-cell');
                    const fullText = coaster.comments || '—';
                    const span = document.createElement('span');
                    span.className = 'comments-inner';
                    span.textContent = (fullText.length > 75 && fullText !== '—') ? fullText.slice(0, 75) + '...' : fullText;
                    td.appendChild(span);
                    if (fullText !== '—') {
                        td.dataset.fullText = fullText;
                        td.dataset.rideName = coaster.name || '';
                    }
                } else {
                    td.textContent = coaster[key] || '—';
                }
                row.appendChild(td);
            });
            fragment.appendChild(row);
        });
        tbody.innerHTML = '';
        tbody.appendChild(fragment);

        const tableEl = document.querySelector('.coaster-table');
        const rankingTh = thead.querySelector('th[data-column="Ranking"]');
        if (tableEl && rankingTh) {
            tableEl.style.setProperty('--ranking-col-width', rankingTh.offsetWidth + 'px');
        }

        setTimeout(() => {
            const table = document.querySelector('.coaster-table');
            const topContent = Utils.getElement('topScrollContent');
            const rankHeader = thead.querySelector('th[data-column="Ranking"]');
            if (table && rankHeader) {
                table.style.setProperty('--ranking-col-width', rankHeader.offsetWidth + 'px');
            }
            if (table && topContent) {
                topContent.style.width = table.offsetWidth + 'px';
            }
        }, 50);
    },

    _teardownRankingsDrag(list) {
        if (this._sortableInstance) {
            this._sortableInstance.destroy();
            this._sortableInstance = null;
        }
        if (this._pointerDragCleanup) {
            this._pointerDragCleanup();
            this._pointerDragCleanup = null;
        }
        if (list) list.classList.remove('is-reordering');
    },

    _initPointerFallback(list) {
        let draggedRow = null;
        let activePointerId = null;

        const onPointerDown = (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            const handle = e.target.closest('.drag-handle');
            if (!handle) return;
            const row = handle.closest('.ranking-row');
            if (!row || !list.contains(row)) return;

            e.preventDefault();
            this._isDraggingRankings = true;
            this._handleTouchedAt = Date.now();
            draggedRow = row;
            activePointerId = e.pointerId;
            try { handle.setPointerCapture(e.pointerId); } catch (_) {}
            row.classList.add('dragging');
            list.classList.add('is-reordering');
        };

        const onPointerMove = (e) => {
            if (!draggedRow || e.pointerId !== activePointerId) return;
            e.preventDefault();

            const edge = 80;
            if (e.clientY < edge) window.scrollBy(0, -14);
            else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 14);

            const afterElement = getDragAfterElement(list, e.clientY);
            if (afterElement == null) {
                list.appendChild(draggedRow);
            } else if (afterElement !== draggedRow) {
                list.insertBefore(draggedRow, afterElement);
            }
        };

        const finishDrag = (e) => {
            if (!draggedRow || (e && e.pointerId !== activePointerId)) return;
            draggedRow.classList.remove('dragging');
            list.classList.remove('is-reordering');
            draggedRow = null;
            activePointerId = null;
            this._isDraggingRankings = false;
            this._lastRankingsDragEnd = Date.now();
            RankingsSync.updateFromVisualOrder();
        };

        list.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);

        this._pointerDragCleanup = () => {
            list.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);
        };
    },

    rankings() {
        const list = Utils.getElement('rankingsList');
        const noRankings = Utils.getElement('noRankings');
        this._teardownRankingsDrag(list);
        list.innerHTML = '';
        
        const rankedCoasters = AppState.coasters
            .filter(c => c.ranking > 0)
            .sort((a, b) => a.ranking - b.ranking);
        
        if (rankedCoasters.length === 0) {
            list.style.display = 'none';
            noRankings.style.display = 'block';
            return;
        }
        
        list.style.display = 'flex';
        noRankings.style.display = 'none';
        
        const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
        const isCurrentYear = parseInt(currentYearStr) === latestYear;
        const fragment = document.createDocumentFragment();
        
        rankedCoasters.forEach(coaster => {
            const rating = coaster.rating;
            const ratingColor = rating > 0 ? Utils.getRatingColor(rating) : '#64748b';
            
            const row = document.createElement('div');
            row.className = 'ranking-row';
            row.dataset.id = coaster.id;
            // Keep native HTML5 draggable false so SortableJS forceFallback & touch scroll never conflict
            row.setAttribute('draggable', 'false');
            
            let itemClasses = 'ranking-item';
            if (coaster.newCredit) itemClasses += ' new-credit';
            if (coaster.status === 'Defunct') itemClasses += ' defunct';
            
            row.innerHTML = `
                <div class="${itemClasses}" style="flex: 1; min-width: 0;">
                    <div class="rank-number" style="background-color: ${ratingColor};">#${coaster.ranking}</div>
                    <div class="ride-info">
                        <div class="ride-name">${Utils.escapeHtml(coaster.name)}</div>
                        <div class="park-name">${Utils.escapeHtml(coaster.park)}</div>
                    </div>
                    ${rating > 0 ? `<div class="ranking-rating" style="color: ${ratingColor};">${rating.toFixed(2)}</div>` : ''}
                </div>
                ${isCurrentYear ? `<div class="drag-handle" title="Drag to reorder" aria-label="Drag to reorder"><span></span><span></span><span></span></div>` : ''}
            `;
            fragment.appendChild(row);
        });
        
        list.appendChild(fragment);

        if (!isCurrentYear) return;

        // Configure SortableJS with forceFallback for reliable Desktop mouse + Mobile touch reordering
        if (typeof window.Sortable !== 'undefined') {
            this._sortableInstance = window.Sortable.create(list, {
                animation: 150,
                handle: '.drag-handle',
                draggable: '.ranking-row',
                forceFallback: true,
                fallbackTolerance: 3,
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                dragClass: 'dragging',
                scroll: true,
                scrollSensitivity: 80,
                scrollSpeed: 16,
                bubbleScroll: true,
                onStart: () => {
                    this._isDraggingRankings = true;
                    this._handleTouchedAt = Date.now();
                    list.classList.add('is-reordering');
                },
                onEnd: (evt) => {
                    this._isDraggingRankings = false;
                    this._lastRankingsDragEnd = Date.now();
                    list.classList.remove('is-reordering');
                    if (evt.oldIndex !== evt.newIndex) {
                        RankingsSync.updateFromVisualOrder();
                    }
                }
            });
        } else {
            // Offline PWA fallback using Pointer Events if SortableJS CDN is unavailable
            this._initPointerFallback(list);
        }
    }
};

const RankingsSync = {
    async updateFromVisualOrder() {
        const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
        if (parseInt(currentYearStr) !== latestYear) return;
        const list = Utils.getElement('rankingsList');
        const items = list.querySelectorAll('.ranking-row');
        const yearKey = `logs_${currentYearStr}`;
        
        if (!userProfile[yearKey]) return;
        
        let hasChanges = false;
        items.forEach((item, index) => {
            const id = item.dataset.id;
            const newRank = index + 1;
            if (userProfile[yearKey][id] && userProfile[yearKey][id].ranking !== newRank) {
                userProfile[yearKey][id].ranking = newRank;
                hasChanges = true;
            }
        });
        
        if (hasChanges) {
            const prevScrollY = window.scrollY;
            await saveProfileToLocal();
            refreshDataForYear(currentYearStr);
            requestAnimationFrame(() => window.scrollTo(0, prevScrollY));
        }
    }
};

function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.ranking-row:not(.dragging):not(.placeholder)')];
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2; 
        if (offset < 0 && offset > closest.offset) {
            return { offset: offset, element: child };
        } else {
            return closest;
        }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

Object.assign(window, { Stats, Filters, Render, RankingsSync, getDragAfterElement });
export { Stats, Filters, Render, RankingsSync, getDragAfterElement };
