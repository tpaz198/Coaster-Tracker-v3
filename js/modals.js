import { AppState, Utils, DOM } from './state.js';
import { GeneralStats, Chart, OverTimeChart } from './charts.js';

// js/modals.js — Modals, Form Submission & Lazy Tab Navigation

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
        const statusClass = coaster.status === 'Operating' ? 'status-operating' : coaster.status === 'SBNO' ? 'status-sbno' : 'status-defunct';
        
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
        Utils.getElement('editCoasterBtn').style.display = '';
        Utils.getElement('deleteCoasterBtn').style.display = '';
        modal.classList.add('active');
        this._lockScroll();
    },
    closeDetail() {
        Utils.getElement('detailModal').classList.remove('active');
        AppState.editing = null;
        this._unlockScroll();
    },
    showAddCoaster() {
        AppState.editing = null;
        DOM.populateRankingSelect('ranking');
        Utils.getElement('addModalTitle').textContent = 'Add New Credit';
        Utils.getElement('coasterForm').reset();
        Utils.getElement('charCount').textContent = '0 / 350';
        ['rideName', 'parkName', 'manufacturer', 'category', 'type', 'openingYear', 'lastRide'].forEach(id => {
            Utils.getElement(id).disabled = false;
        });
        const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
        Utils.getElement('ranking').disabled = parseInt(currentYearStr) !== latestYear;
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

        const openYearSelect = Utils.getElement('openingYear');
        const yearVal = coaster.openingYear || '';
        if (yearVal && ![...openYearSelect.options].some(o => o.value === yearVal)) {
            const customOpt = document.createElement('option');
            customOpt.value = yearVal;
            customOpt.textContent = yearVal;
            openYearSelect.appendChild(customOpt);
        }
        openYearSelect.value = yearVal;

        Utils.getElement('lastRide').value = coaster.lastRide || '';
        Utils.getElement('status').value = coaster.status || '';
        Utils.getElement('rating').value = coaster.rating > 0 ? coaster.rating.toFixed(2) : '';
        Utils.getElement('ranking').value = coaster.ranking > 0 ? String(coaster.ranking) : '';
        Utils.getElement('newCredit').checked = Boolean(coaster.newCredit);
        Utils.getElement('comments').value = coaster.comments || '';
        Utils.getElement('charCount').textContent = `${(coaster.comments || '').length} / 350`;
        
        ['rideName', 'parkName', 'manufacturer', 'category', 'type', 'openingYear', 'lastRide'].forEach(id => {
            Utils.getElement(id).disabled = false;
        });
        
        const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
        Utils.getElement('ranking').disabled = parseInt(currentYearStr) !== latestYear;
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
        
        let id = "";
        if (AppState.editing) {
            id = AppState.editing.id;
        } else {
            const ride = Utils.getElement('rideName').value;
            const park = Utils.getElement('parkName').value;
            const baseId = `${park}_${ride}`.toLowerCase().replace(/[^a-z0-9]/g, '_');
            
            id = baseId;
            const yearKey = `logs_${currentYearStr}`;
            const currentLogs = userProfile[yearKey] || {};
            
            if (currentLogs[id]) {
                alert("This ride is already logged for this year.");
                return;
            }
        }
        
        const submittedMetadata = {
            ...(masterCoasters[id] || {}),
            name: Utils.getElement('rideName').value.trim(),
            park: Utils.getElement('parkName').value.trim(),
            manufacturer: Utils.getElement('manufacturer').value.trim(),
            category: Utils.getElement('category').value,
            type: Utils.getElement('type').value,
            openingYear: Utils.getElement('openingYear').value,
            lastRide: Utils.getElement('lastRide').value,
            status: Utils.getElement('status').value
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
        
        const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
        const isCurrentYear = parseInt(currentYearStr) === latestYear;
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
            awaitingTablePaint: requestAnimationFrame(() => {
                if (typeof Render.spreadsheet === 'function' && !Utils.getElement('tableBody').children.length) {
                    Render.spreadsheet();
                }
            });
        }
    }
};

Object.assign(window, { Modals, Forms, Tabs });
export { Modals, Forms, Tabs };
