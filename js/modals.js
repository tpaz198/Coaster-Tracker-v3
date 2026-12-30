import { AppState, Utils, DOM } from './state.js';
import { GeneralStats, Chart, OverTimeChart } from './charts.js';

// js/modals.js — Modals, Form Submission & Lazy Tab Navigation

function clearDynamicOptions(selectId) {
    const sel = Utils.getElement(selectId);
    if (!sel) return;
    sel.querySelectorAll('option[data-dynamic="true"]').forEach(o => o.remove());
}

function setSelectWithDynamicOption(selectId, rawVal, numericSort = false) {
    const sel = Utils.getElement(selectId);
    if (!sel) return;
    clearDynamicOptions(selectId);
    const val = rawVal || '';
    if (val && ![...sel.options].some(o => o.value === val)) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        opt.dataset.dynamic = 'true';
        if (numericSort) {
            const targetNum = parseFloat(val);
            const insertBefore = [...sel.options].find(o => o.value !== '' && parseFloat(o.value) > targetNum);
            if (insertBefore) sel.insertBefore(opt, insertBefore);
            else sel.appendChild(opt);
        } else {
            sel.appendChild(opt);
        }
    }
    sel.value = val;
}

const Modals = {
    _savedScroll: 0,
    _lockScroll() {},
    _unlockScroll() {},
    showDetail(coaster) {
        AppState.editing = coaster;
        const modal = Utils.getElement('detailModal');
        const title = Utils.getElement('detailTitle');
        const content = Utils.getElement('detailContent');
        title.textContent = coaster.name;
        const rating = coaster.rating || 0;
        const ratingPercent = (rating / 10) * 100;
        const ratingColor = Utils.getRatingColor(rating);
        const statusClass = coaster.status === 'Operating' ? 'status-operating' : coaster.status === 'SBNO' ? 'status-sbno' : coaster.status === 'Defunct' ? 'status-defunct' : 'status-unknown';
        
        content.innerHTML = `
            <div class="detail-modal-grid">
                <div class="detail-modal-two-col">
                    <div class="detail-modal-row"><span class="detail-modal-label">Park</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.park)}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Manufacturer</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.manufacturer || '—')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Category</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.category || '—')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Type</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.type || '—')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Opening Year</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.openingYear || '—')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Last Ride</span><span class="detail-modal-value">${Utils.escapeHtml(coaster.lastRide || '—')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Status</span><span class="status-badge ${statusClass}">${Utils.escapeHtml(coaster.status || 'Unknown')}</span></div>
                    <div class="detail-modal-row"><span class="detail-modal-label">Ranking</span><span class="detail-modal-value">${coaster.ranking > 0 ? '#' + coaster.ranking : 'Not Ranked'}</span></div>
                </div>
                ${rating > 0 ? `<div class="detail-modal-row"><span class="detail-modal-label">Rating</span><div class="rating-display" style="margin: 0;"><div class="rating-stars"><div class="rating-fill" style="width: ${ratingPercent}%; background: ${ratingColor};"></div></div><div class="rating-number" style="color: ${ratingColor};">${rating.toFixed(2)}</div></div></div>` : ''}
            </div>
            ${coaster.comments ? `<div class="comments-section"><div class="comments-label">Comments</div><div class="comments-text">${Utils.escapeHtml(coaster.comments)}</div></div>` : ''}
        `;
        const editable = typeof isCurrentYearEditable === 'function' ? isCurrentYearEditable() : true;
        Utils.getElement('editCoasterBtn').style.display = editable ? '' : 'none';
        Utils.getElement('deleteCoasterBtn').style.display = editable ? '' : 'none';
        const actionsEl = modal.querySelector('.modal-actions');
        if (actionsEl) actionsEl.style.display = editable ? '' : 'none';
        modal.classList.add('active');
        this._lockScroll();
    },
    closeDetail() {
        Utils.getElement('detailModal').classList.remove('active');
        AppState.editing = null;
        this._unlockScroll();
    },
    showAddCoaster() {
        if (typeof isCurrentYearEditable === 'function' && !isCurrentYearEditable()) {
            alert(`Historical year (${currentYearStr}) is read-only. Switch to ${getLatestActiveYearStr()} to add credits.`);
            return;
        }
        AppState.editing = null;
        ['openingYear', 'lastRide', 'rating'].forEach(clearDynamicOptions);
        DOM.populateRankingSelect('ranking');
        Utils.getElement('addModalTitle').textContent = 'Add New Credit';
        Utils.getElement('coasterForm').reset();
        Utils.getElement('charCount').textContent = '0 / 350';
        ['rideName', 'parkName', 'manufacturer', 'category', 'type', 'openingYear', 'lastRide'].forEach(id => {
            Utils.getElement(id).disabled = false;
        });
        Utils.getElement('ranking').disabled = !isCurrentYearEditable();
        Utils.getElement('newCredit').closest('.form-group').style.display = '';
        const modal = Utils.getElement('addCoasterModal');
        modal.classList.add('active');
        this._lockScroll();
    },
    closeAddCoaster() {
        Utils.getElement('addCoasterModal').classList.remove('active');
        this._unlockScroll();
    },
    editCoasterDetails() {
        if (!AppState.editing) return;
        if (typeof isCurrentYearEditable === 'function' && !isCurrentYearEditable()) {
            alert(`Historical year (${currentYearStr}) is read-only. Switch to ${getLatestActiveYearStr()} to edit credits.`);
            return;
        }
        const coaster = AppState.editing;
        this.closeDetail();
        AppState.editing = coaster;
        DOM.populateRankingSelect('ranking');
        Utils.getElement('addModalTitle').textContent = 'Edit Credit';
        Utils.getElement('rideName').value = coaster.name || '';
        Utils.getElement('parkName').value = coaster.park || '';
        Utils.getElement('manufacturer').value = coaster.manufacturer || '';
        Utils.getElement('category').value = coaster.category || '';
        Utils.getElement('type').value = coaster.type || '';

        setSelectWithDynamicOption('openingYear', coaster.openingYear || '', false);
        setSelectWithDynamicOption('lastRide', coaster.lastRide || '', false);
        Utils.getElement('status').value = coaster.status || '';
        const ratingStr = coaster.rating > 0 ? coaster.rating.toFixed(2) : '';
        setSelectWithDynamicOption('rating', ratingStr, true);
        Utils.getElement('ranking').value = coaster.ranking > 0 ? String(coaster.ranking) : '';
        Utils.getElement('newCredit').checked = Boolean(coaster.newCredit);
        Utils.getElement('comments').value = coaster.comments || '';
        Utils.getElement('charCount').textContent = `${(coaster.comments || '').length} / 350`;

        ['rideName', 'parkName', 'manufacturer', 'category', 'type', 'openingYear', 'lastRide'].forEach(id => {
            Utils.getElement(id).disabled = false;
        });

        Utils.getElement('ranking').disabled = !isCurrentYearEditable();
        Utils.getElement('newCredit').closest('.form-group').style.display = '';
        Utils.getElement('addCoasterModal').classList.add('active');
    }
};

const Forms = {
    updateCharCount() {
        const textarea = Utils.getElement('comments');
        const charCount = Utils.getElement('charCount');
        if (textarea && charCount) {
            charCount.textContent = `${textarea.value.length} / 350`;
        }
    },
    async handleSubmit(e) {
        e.preventDefault();
        if (typeof isCurrentYearEditable === 'function' && !isCurrentYearEditable()) {
            alert(`Historical year (${currentYearStr}) is read-only.`);
            Modals.closeAddCoaster();
            return;
        }

        const trimmedRide = Utils.getElement('rideName').value.trim();
        const trimmedPark = Utils.getElement('parkName').value.trim();
        if (!trimmedRide || !trimmedPark) {
            alert("Ride Name and Park cannot be blank.");
            return;
        }

        let id = "";
        const isEditing = Boolean(AppState.editing);
        if (isEditing) {
            id = AppState.editing.id;
        } else {
            const baseId = `${trimmedPark}_${trimmedRide}`.toLowerCase().replace(/[^a-z0-9]/g, '_');
            id = baseId;
            const yearKey = `logs_${currentYearStr}`;
            const currentLogs = userProfile[yearKey] || {};

            if (currentLogs[id]) {
                alert("This ride is already logged for this year.");
                return;
            }
        }

        const existingMaster = masterCoasters[id] || {};
        const formMfr = Utils.getElement('manufacturer').value.trim();
        const formCat = Utils.getElement('category').value;
        const formType = Utils.getElement('type').value.trim();
        const formOpening = Utils.getElement('openingYear').value;
        const formLastRide = Utils.getElement('lastRide').value;
        const formStatus = Utils.getElement('status').value;

        // On Add of an existing master ride, blank optional fields inherit historical metadata instead of wiping it
        const pick = (val, fallback) => (!isEditing && !val && fallback) ? fallback : val;

        const submittedMetadata = {
            ...existingMaster,
            name: trimmedRide,
            park: trimmedPark,
            manufacturer: pick(formMfr, existingMaster.manufacturer || ''),
            category: Utils.normalizeCategory(pick(formCat, existingMaster.category || '')),
            type: pick(formType, existingMaster.type || ''),
            openingYear: pick(formOpening, existingMaster.openingYear || ''),
            lastRide: pick(formLastRide, existingMaster.lastRide || ''),
            status: pick(formStatus, existingMaster.status || '')
        };

        masterCoasters[id] = submittedMetadata;

        if (!userProfile.customCoasters) userProfile.customCoasters = {};

        let isCustom = false;
        if (!originalMasterCoasters[id]) {
            isCustom = true;
        } else {
            const base = originalMasterCoasters[id];
            if (base.name != submittedMetadata.name ||
                base.park != submittedMetadata.park ||
                base.manufacturer != submittedMetadata.manufacturer ||
                base.category != submittedMetadata.category ||
                base.type != submittedMetadata.type ||
                base.openingYear != submittedMetadata.openingYear ||
                base.lastRide != submittedMetadata.lastRide ||
                base.status != submittedMetadata.status) {
                isCustom = true;
            }
        }

        if (isCustom) {
            userProfile.customCoasters[id] = submittedMetadata;
        } else {
            delete userProfile.customCoasters[id];
        }
        
        const yearKey = `logs_${currentYearStr}`;
        if (!userProfile[yearKey]) userProfile[yearKey] = {};
        
        const isCurrentYear = isCurrentYearEditable();
        const oldRank = AppState.editing && userProfile[yearKey][id] ? (userProfile[yearKey][id].ranking || 0) : 0;
        const newRank = isCurrentYear ? (parseInt(Utils.getElement('ranking').value) || 0) : oldRank;
        
        const existingLog = userProfile[yearKey][id] || {};
        userProfile[yearKey][id] = {
            ...existingLog,
            rating: parseFloat(Utils.getElement('rating').value) || 0,
            ranking: newRank,
            newCredit: Utils.getElement('newCredit').checked,
            comments: Utils.getElement('comments').value.slice(0, 350)
        };
        
        if (newRank !== oldRank) {
            if (newRank > 0) {
                Object.keys(userProfile[yearKey]).forEach(key => {
                    if (key !== id && userProfile[yearKey][key].ranking > 0) {
                        if (oldRank === 0 || newRank < oldRank) {
                            if (userProfile[yearKey][key].ranking >= newRank && (oldRank === 0 || userProfile[yearKey][key].ranking < oldRank)) {
                                userProfile[yearKey][key].ranking += 1;
                            }
                        } else if (newRank > oldRank) {
                            if (userProfile[yearKey][key].ranking <= newRank && userProfile[yearKey][key].ranking > oldRank) {
                                userProfile[yearKey][key].ranking -= 1;
                            }
                        }
                    }
                });
            }
            normalizeRankings(yearKey);
        }
        
        AppState.editing = null;
        Modals.closeAddCoaster();
        await saveProfileToLocal(); 
        refreshDataForYear(currentYearStr);
    },
};

const Tabs = {
    switch(tabName) {
        AppState.activeTab = tabName;
        Utils.getElements('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabName));
        
        ['credits', 'rankings', 'parks', 'statistics', 'spreadsheet'].forEach(t => {
            const el = Utils.getElement(t + 'Tab');
            if (el) {
                const isActive = (t === tabName);
                el.classList.toggle('active-tab', isActive);
                el.classList.toggle('hidden', !isActive);
                el.style.display = isActive ? 'block' : 'none';
            }
        });
        
        Render.renderActiveTab();
        if (tabName === 'spreadsheet') {
            requestAnimationFrame(() => {
                if (typeof Render.spreadsheet === 'function' && !Utils.getElement('tableBody').children.length) {
                    Render.spreadsheet();
                }
            });
        }
    }
};

Object.assign(window, { Modals, Forms, Tabs });
export { Modals, Forms, Tabs };
