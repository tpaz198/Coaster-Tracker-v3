import { COLUMN_KEY_MAP, AppState, Utils, DOM } from './state.js';
import { GeneralStats, Chart, OverTimeChart } from './charts.js';

// js/main.js — Application Entry Point & Event Listeners


import './storage.js';
import './render.js';
import './modals.js';
import './exporter.js';
import './parks.js';

// --- HYBRID SERVERLESS ARCHITECTURE ---

// --- INITIALIZE MOBILE DRAG & DROP ---
if (typeof MobileDragDrop !== 'undefined') MobileDragDrop.polyfill({
    // This allows the screen to scroll safely while you are dragging an item
    dragImageTranslateOverride: MobileDragDrop.scrollBehaviourDragImageTranslateOverride
});
// Required to prevent iOS Safari from canceling the drag event
window.addEventListener('touchmove', function() {}, {passive: false});












// --- LOCAL STORAGE HELPER ---

// --- DATA TRANSFORMATION ENGINE ---






// --- UTILITIES & DOM ---






// --- DRAG AND DROP RANKING ENGINE ---


// --- CORE UI RENDERING ---




const Spreadsheet = window.Spreadsheet = {
    initialize() {
        const togglesContainer = Utils.getElement('columnToggles');
        Object.keys(AppState.columns).forEach(column => {
            if (column === 'Ride' || column === 'Rating' || column === 'Ranking') return;
            const btn = document.createElement('button');
            btn.className = 'column-toggle' + (AppState.columns[column] ? '' : ' inactive');
            btn.textContent = column;
            btn.dataset.column = column;
            btn.addEventListener('click', () => this.toggleColumn(column));
            togglesContainer.appendChild(btn);
        });

        const tableWrap = Utils.getElement('tableWrapper');
        const topScrollWrap = Utils.getElement('topScrollWrapper');
        if (tableWrap && topScrollWrap) {
            let isSyncingLeft = false;
            let isSyncingRight = false;
            
            topScrollWrap.addEventListener('scroll', function() {
                if (!isSyncingLeft) {
                    isSyncingRight = true;
                    tableWrap.scrollLeft = this.scrollLeft;
                }
                isSyncingLeft = false;
            });
            
            tableWrap.addEventListener('scroll', function() {
                if (!isSyncingRight) {
                    isSyncingLeft = true;
                    topScrollWrap.scrollLeft = this.scrollLeft;
                }
                isSyncingRight = false;
            });
        }
    },
    toggleColumn(column) {
        AppState.columns[column] = !AppState.columns[column];
        const btn = document.querySelector(`.column-toggle[data-column="${column}"]`);
        if (btn) btn.classList.toggle('inactive');
        Render.spreadsheet();
    },
    sortByColumn(column) {
        const existingIdx = AppState.sort.findIndex(s => s.column === column);
        if (existingIdx !== -1) {
            const entry = AppState.sort.splice(existingIdx, 1)[0];
            entry.direction = entry.direction === 'asc' ? 'desc' : 'asc';
            AppState.sort.push(entry);
        } else {
            if (AppState.sort.length >= 3) AppState.sort.shift();
            AppState.sort.push({ column, direction: 'asc' });
        }
        Render.spreadsheet();
    },
    getSortedData() {
        const data = AppState.filtered || AppState.coasters;
        if (!AppState.sort.length) return data;
        const numericCols = new Set(['Rating', 'Ranking', 'Weighted Ranking', 'Opening Year']);
        const emptyLastCols = new Set(['Ranking', 'Weighted Ranking', 'Rating']);
        const reversed = [...AppState.sort].reverse();
        
        return [...data].sort((a, b) => {
            for (const { column, direction } of reversed) {
                const key = COLUMN_KEY_MAP[column] || column;
                let aVal = a[key];
                let bVal = b[key];
                
                if (numericCols.has(column)) {
                    const aNum = parseFloat(aVal);
                    const bNum = parseFloat(bVal);
                    const aEmpty = aVal === null || aVal === '' || isNaN(aNum) || aNum <= 0;
                    const bEmpty = bVal === null || bVal === '' || isNaN(bNum) || bNum <= 0;
                    
                    if (emptyLastCols.has(column) && (aEmpty || bEmpty)) {
                        if (aEmpty && !bEmpty) return 1;
                        if (!aEmpty && bEmpty) return -1;
                        continue;
                    }
                    aVal = aEmpty ? 0 : aNum;
                    bVal = bEmpty ? 0 : bNum;
                    if (aVal < bVal) return direction === 'asc' ? -1 : 1;
                    if (aVal > bVal) return direction === 'asc' ? 1 : -1;
                } else if (column === 'New Credit') {
                    const strA = a.newCredit ? 'yes' : 'no';
                    const strB = b.newCredit ? 'yes' : 'no';
                    if (strA < strB) return direction === 'asc' ? -1 : 1;
                    if (strA > strB) return direction === 'asc' ? 1 : -1;
                } else {
                    if (!aVal && bVal) return 1;
                    if (aVal && !bVal) return -1;
                    const strA = String(aVal || '').toLowerCase();
                    const strB = String(bVal || '').toLowerCase();
                    if (strA < strB) return direction === 'asc' ? -1 : 1;
                    if (strA > strB) return direction === 'asc' ? 1 : -1;
                }
            }
            return 0;
        });
    }
};

// --- CHARTS ---


























// Chart Exporting Functions



function setupEventListeners() {
    window.addEventListener('beforeunload', (e) => {
        if (hasUnsavedChanges) {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    // --- REFACTORED EXPORT & IMPORT HOOKS ---
    Utils.getElement('exportDataBtn').addEventListener('click', () => {
        const dataStr = JSON.stringify(userProfile, null, 2);
        const blob = new Blob([dataStr], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        
        // NEW: Generate the current local date in YYYY-MM-DD format
        const date = new Date();
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        const dateString = `${yyyy}-${mm}-${dd}`;
        
    // Append the date to the filename
        link.download = `thomas_tracker_profile_${dateString}.json`;
        
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // Clean up the object URL to prevent memory leaks
        setTimeout(() => URL.revokeObjectURL(link.href), 100);
        
        setUnsavedChanges(false);
    });

    Utils.getElement('importDataBtn').addEventListener('click', () => Utils.getElement('importDataFile').click());
    
    Utils.getElement('importDataFile').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async function(evt) {
            try {
                const importedData = JSON.parse(evt.target.result);
                
                // Deep Schema Validation: Prevent accidental DB wipe if wrong JSON is selected
                if (!importedData || typeof importedData !== 'object' || Array.isArray(importedData)) {
                    throw new Error("Imported data is not a valid object.");
                }
                
                const hasLogKeys = Object.keys(importedData).some(key => key.startsWith('logs_'));
                const isCompletelyEmpty = Object.keys(importedData).length === 0;
                
                if (!hasLogKeys && !isCompletelyEmpty) {
                    throw new Error("Missing 'logs_' signature. This does not appear to be a Coaster Tracker profile.");
                }

                // Prevent empty imports from wiping the database (Fixes Test 6)
                if (isCompletelyEmpty) {
                    console.warn("Imported profile is empty. Bypassing import to preserve baseline.");
                    return; 
                }

                // Deep merge importedData into existing userProfile (Fixes Test 1)
                for (const key in importedData) {
                    if (typeof importedData[key] === 'object' && importedData[key] !== null && !Array.isArray(importedData[key])) {
                        userProfile[key] = { ...(userProfile[key] || {}), ...importedData[key] };
                    } else {
                        userProfile[key] = importedData[key];
                    }
                }
                
                // FIX GHOST DATA: Reset masterCoasters to the pristine baseline before merging
                window.masterCoasters = JSON.parse(JSON.stringify(originalMasterCoasters));

                // MERGE IMPORTED CUSTOM COASTERS
                if (userProfile.customCoasters) {
                    Object.assign(masterCoasters, userProfile.customCoasters);
                }
                
                // Fast-forward imported historical data to the current year if needed
                await migrateProfileToCurrentYear();
    await sanitizeProfileData();
                await saveProfileToLocal(); 
                
                // Sync the UI Year Selector to prevent visual desync
                    const yearSelect = Utils.getElement('yearSelect');
                    if (yearSelect && [...yearSelect.options].some(opt => opt.value === ACTUAL_CURRENT_YEAR)) {
                        yearSelect.value = ACTUAL_CURRENT_YEAR;
                    }

                    setUnsavedChanges(false);
                    refreshDataForYear(ACTUAL_CURRENT_YEAR);
                } catch (err) {
                console.error("Import Error:", err);
                alert("Invalid Profile JSON: " + err.message);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    Utils.getElements('.tab-btn').forEach(btn => { btn.addEventListener('click', () => Tabs.switch(btn.dataset.tab)); });
    Utils.getElements('.chart-limit-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            AppState.chartLimit = parseInt(btn.dataset.limit);
            Utils.getElements('.chart-limit-btn').forEach(b => { b.classList.remove('btn-primary', 'active'); b.classList.add('btn-secondary'); });
            btn.classList.remove('btn-secondary'); btn.classList.add('btn-primary', 'active'); Chart.update();
        });
    });
    Utils.getElements('[data-chart-type]').forEach(btn => {
        btn.addEventListener('click', () => {
            Utils.getElements('[data-chart-type]').forEach(b => b.classList.remove('active')); btn.classList.add('active');
            const type = btn.dataset.chartType; 
            Utils.getElement('comparisonView').style.display = (type === 'comparison') ? 'block' : 'none'; 
            Utils.getElement('overTimeView').style.display   = (type === 'overTime')    ? 'block' : 'none';
            if (type === 'overTime' && !OverTimeChart.instance) { OverTimeChart.initialize(); window._syncChartAspect(); }
            if (type === 'comparison') Chart.update(); else if (type === 'overTime' && OverTimeChart.instance) OverTimeChart.update();
        });
    });
    Utils.getElements('[data-stats-level]').forEach(btn => {
        btn.addEventListener('click', () => {
            Utils.getElements('[data-stats-level]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const level = btn.dataset.statsLevel;
            const generalView = Utils.getElement('generalStatsView');
            const specificView = Utils.getElement('specificStatsView');
            
            if (level === 'general') {
                generalView.style.display = 'block';
                specificView.style.display = 'none';
                window._syncChartAspect();
                if (GeneralStats.instance) GeneralStats.update();
            } else {
                generalView.style.display = 'none';
                specificView.style.display = 'block';
                window._syncChartAspect();
                if (Chart.instance) Chart.update();
                if (OverTimeChart.instance) OverTimeChart.update();
            }
        });
    });
    Utils.getElements('[data-ot-mode]').forEach(btn => { btn.addEventListener('click', () => { Utils.getElements('[data-ot-mode]').forEach(b => b.classList.remove('active')); btn.classList.add('active'); OverTimeChart.setMode(btn.dataset.otMode); }); });
    Utils.getElement('otWeightedCheck').addEventListener('change', function() { OverTimeChart.useWeightedRanking = this.checked; OverTimeChart.update(); });
    Utils.getElements('[data-stats-mode]').forEach(btn => { btn.addEventListener('click', () => { Utils.getElements('[data-stats-mode]').forEach(b => b.classList.remove('active')); btn.classList.add('active'); Chart.setMode(btn.dataset.statsMode); }); });
    Utils.getElement('statsWeightedCheck').addEventListener('change', function() { Chart.useWeightedRanking = this.checked; Chart.update(); });
    Utils.getElements('[data-ot-source]').forEach(btn => { btn.addEventListener('click', () => { Utils.getElements('[data-ot-source]').forEach(b => b.classList.remove('active')); btn.classList.add('active'); OverTimeChart.setSource(btn.dataset.otSource); }); });

    (function initRideSearch() {
        const input    = Utils.getElement('otRideSearch'); const dropdown = Utils.getElement('otRideDropdown'); const clearBtn = Utils.getElement('otRideClear');
        function showMatches(query) {
            const q = query.trim().toLowerCase();
            if (!q) { dropdown.style.display = 'none'; return; }
            const hits = [];
            Object.keys(masterCoasters).forEach(id => {
                const ride = masterCoasters[id];
                if (ride.name.toLowerCase().includes(q) || ride.park.toLowerCase().includes(q)) {
                    hits.push({ ride, id });
                    if (hits.length >= 14) return;
                }
            });
            if (hits.length === 0) dropdown.innerHTML = '<div class="ot-dropdown-none">No rides found</div>';
            else {
                dropdown.innerHTML = hits.map(({ ride, id }) => `<div class="ot-dropdown-item" data-idx="${id}">${Utils.escapeHtml(ride.name)}<span class="ride-park">${Utils.escapeHtml(ride.park)}</span></div>`).join('');
                dropdown.querySelectorAll('.ot-dropdown-item').forEach(item => { item.addEventListener('click', () => OverTimeChart.selectRide(item.dataset.idx)); });
            }
            dropdown.style.display = 'block';
        }
        input.addEventListener('input', () => { if (OverTimeChart.selectedRideId !== null) { OverTimeChart.selectedRideId = null; clearBtn.style.display = 'none'; OverTimeChart.update(); } showMatches(input.value); });
        input.addEventListener('focus', () => { if (OverTimeChart.selectedRideId === null && input.value.trim()) showMatches(input.value); });
        clearBtn.addEventListener('click', () => OverTimeChart.clearRide());
        document.addEventListener('click', (e) => { if (!e.target.closest('.ot-ride-search')) dropdown.style.display = 'none'; });
        input.addEventListener('keydown', (e) => { if (e.key === 'Escape') dropdown.style.display = 'none'; });
    })();

    ['otPark', 'otManufacturer', 'otCategory', 'otType', 'otStatus'].forEach(id => { Utils.getElement(id)?.addEventListener('change', () => { updateCascadingFilters('otPark', 'otManufacturer', 'otCategory', 'otType', 'otStatus'); if (OverTimeChart.sourceMode === 'filters') OverTimeChart.update(); }); });
    Utils.getElements('.ot-chart-limit-btn').forEach(btn => { btn.addEventListener('click', () => { OverTimeChart.otLimit = parseInt(btn.dataset.limit); Utils.getElements('.ot-chart-limit-btn').forEach(b => { b.classList.remove('btn-primary', 'active'); b.classList.add('btn-secondary'); }); btn.classList.remove('btn-secondary'); btn.classList.add('btn-primary', 'active'); if (OverTimeChart.sourceMode === 'filters') OverTimeChart.update(); }); });
    ['statsPark', 'statsManufacturer', 'statsCategory', 'statsType', 'statsStatus'].forEach(id => { Utils.getElement(id)?.addEventListener('change', () => { updateCascadingFilters('statsPark', 'statsManufacturer', 'statsCategory', 'statsType', 'statsStatus'); Chart.update(); }); });
    Utils.getElement('downloadGeneralChart')?.addEventListener('click', () => downloadGeneralChartsZip());
    Utils.getElement('downloadComparisonChart')?.addEventListener('click', () => { downloadChart(Chart.instance, false); });
    Utils.getElement('downloadOverTimeChart')?.addEventListener('click', () => { downloadChart(OverTimeChart.instance, true); });
    Utils.getElement('editCoasterBtn').addEventListener('click', () => Modals.editCoasterDetails());
    
    // Updated Delete Handler
    Utils.getElement('deleteCoasterBtn').addEventListener('click', async () => {
        const coaster = AppState.editing;
        if (!coaster) return;
        if (!confirm(`Are you sure you want to delete "${coaster.name}"?`)) return;
        
        const yearKey = `logs_${currentYearStr}`;
        if(userProfile[yearKey]) {
            delete userProfile[yearKey][coaster.id];
            normalizeRankings(yearKey);
            await saveProfileToLocal(); // Save deletion to browser storage
        }
        Modals.closeDetail();
        refreshDataForYear(currentYearStr);
    });
    
    Utils.getElement('searchInput').addEventListener('input', () => Filters.apply());
    Utils.getElement('filterToggle').addEventListener('click', () => Filters.togglePanel());
    ['filterPark', 'filterManufacturer', 'filterCategory', 'filterType', 'filterStatus', 'filterRating'].forEach(id => { Utils.getElement(id)?.addEventListener('change', () => Filters.apply()); });
    Utils.getElement('addCoasterBtn').addEventListener('click', () => Modals.showAddCoaster());
    Utils.getElement('closeDetailModal').addEventListener('click', () => Modals.closeDetail());
    Utils.getElement('closeAddModal').addEventListener('click', () => Modals.closeAddCoaster());
    Utils.getElement('cancelAddBtn').addEventListener('click', () => Modals.closeAddCoaster());
    Utils.getElement('coasterForm').addEventListener('submit', (e) => Forms.handleSubmit(e));
    Utils.getElement('tableRefreshBtn').addEventListener('click', () => {
        AppState.sort = []; const defaults = { 'Ride': true, 'Park': true, 'Manufacturer': true, 'Category': true, 'Type': true, 'Opening Year': true, 'Last Ride': true, 'Status': true, 'New Credit': true, 'Weighted Ranking': false, 'Comments': false, 'Rating': true, 'Ranking': true };
        Object.keys(defaults).forEach(col => { AppState.columns[col] = defaults[col]; }); document.querySelectorAll('#columnToggles .column-toggle').forEach(btn => { const col = btn.dataset.column; if (col) btn.classList.toggle('inactive', !AppState.columns[col]); }); Render.spreadsheet();
    });
    Utils.getElement('comments').addEventListener('input', () => Forms.updateCharCount());

    (() => {
        const input = Utils.getElement('type'); const dropdown = Utils.getElement('typeDropdown'); let activeIdx = -1;
        function showMatches() {
            const val = input.value.trim().toLowerCase(); dropdown.innerHTML = ''; activeIdx = -1;
            if (!val) { dropdown.classList.remove('visible'); return; }
            const allTypes = [...new Set([...Object.values(masterCoasters).map(c => c.type).filter(Boolean)])];
            const matches = allTypes.filter(t => t.toLowerCase().includes(val));
            if (!matches.length) { dropdown.classList.remove('visible'); return; }
            matches.forEach(t => { const div = document.createElement('div'); div.className = 'type-autocomplete-item'; div.textContent = t; div.addEventListener('mousedown', (e) => { e.preventDefault(); input.value = t; dropdown.classList.remove('visible'); }); dropdown.appendChild(div); });
            dropdown.classList.add('visible');
        }
        input.addEventListener('input', showMatches); input.addEventListener('focus', showMatches); input.addEventListener('blur', () => dropdown.classList.remove('visible'));
        input.addEventListener('keydown', (e) => {
            const items = dropdown.querySelectorAll('.type-autocomplete-item'); if (!items.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); input.value = items[activeIdx].textContent; dropdown.classList.remove('visible'); }
        });
    })();

    (() => {
        const input = Utils.getElement('parkName'); const dropdown = Utils.getElement('parkDropdown'); let activeIdx = -1;
        function showMatches() {
            const val = input.value.trim().toLowerCase(); dropdown.innerHTML = ''; activeIdx = -1;
            if (!val) { dropdown.classList.remove('visible'); return; }
            const allParks = [...new Set([...Object.values(masterCoasters).map(c => c.park).filter(Boolean)])];
            const matches = allParks.filter(p => p.toLowerCase().includes(val));
            if (!matches.length) { dropdown.classList.remove('visible'); return; }
            matches.forEach(p => { const div = document.createElement('div'); div.className = 'type-autocomplete-item'; div.textContent = p; div.addEventListener('mousedown', (e) => { e.preventDefault(); input.value = p; dropdown.classList.remove('visible'); }); dropdown.appendChild(div); });
            dropdown.classList.add('visible');
        }
        input.addEventListener('input', showMatches); input.addEventListener('focus', showMatches); input.addEventListener('blur', () => dropdown.classList.remove('visible'));
        input.addEventListener('keydown', (e) => {
            const items = dropdown.querySelectorAll('.type-autocomplete-item'); if (!items.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); input.value = items[activeIdx].textContent; dropdown.classList.remove('visible'); }
        });
    })();

    (() => {
        const input = Utils.getElement('manufacturer'); 
        const dropdown = Utils.getElement('manufacturerDropdown'); 
        let activeIdx = -1;
        function showMatches() {
            const val = input.value.trim().toLowerCase(); dropdown.innerHTML = ''; activeIdx = -1;
            if (!val) { dropdown.classList.remove('visible'); return; }
            const allMfrs = [...new Set([...Object.values(masterCoasters).map(c => c.manufacturer).filter(Boolean)])];
            const matches = allMfrs.filter(m => m.toLowerCase().includes(val));
            if (!matches.length) { dropdown.classList.remove('visible'); return; }
            matches.forEach(m => { 
                const div = document.createElement('div'); div.className = 'type-autocomplete-item'; div.textContent = m; 
                div.addEventListener('mousedown', (e) => { e.preventDefault(); input.value = m; dropdown.classList.remove('visible'); }); 
                dropdown.appendChild(div); 
            });
            dropdown.classList.add('visible');
        }
        input.addEventListener('input', showMatches); input.addEventListener('focus', showMatches); input.addEventListener('blur', () => dropdown.classList.remove('visible'));
        input.addEventListener('keydown', (e) => {
            const items = dropdown.querySelectorAll('.type-autocomplete-item'); if (!items.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } 
            else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); items.forEach((it, i) => it.classList.toggle('active', i === activeIdx)); items[activeIdx].scrollIntoView({ block: 'nearest' }); } 
            else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); input.value = items[activeIdx].textContent; dropdown.classList.remove('visible'); }
        });
    })();
    
const rankingsList = Utils.getElement('rankingsList');
    if (rankingsList) {
        rankingsList.addEventListener('dragover', (e) => {
            const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
            if (parseInt(currentYearStr) !== latestYear) return;
            e.preventDefault();
            const placeholder = rankingsList.querySelector('.placeholder');
            if (!placeholder) return;
            const afterElement = getDragAfterElement(rankingsList, e.clientY);
            if (afterElement == null) {
                rankingsList.appendChild(placeholder);
            } else {
                rankingsList.insertBefore(placeholder, afterElement);
            }
        });
        rankingsList.addEventListener('dragenter', (e) => {
            const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
            if (parseInt(currentYearStr) === latestYear) e.preventDefault();
        });
        rankingsList.addEventListener('drop', (e) => {
            const latestYear = Math.max(...Object.keys(userProfile).filter(k => k.startsWith('logs_')).map(k => parseInt(k.replace('logs_', ''))));
            if (parseInt(currentYearStr) === latestYear) e.preventDefault();
        });
    }

    Utils.getElement('detailModal').addEventListener('click', (e) => { if (e.target.id === 'detailModal') Modals.closeDetail(); });
    Utils.getElement('addCoasterModal').addEventListener('click', (e) => { if (e.target.id === 'addCoasterModal') Modals.closeAddCoaster(); });
    Utils.getElement('closeCommentsModal').addEventListener('click', () => { Utils.getElement('commentsModal').classList.remove('active'); Modals._unlockScroll(); });
    Utils.getElement('commentsModal').addEventListener('click', (e) => { if (e.target.id === 'commentsModal') { Utils.getElement('commentsModal').classList.remove('active'); Modals._unlockScroll(); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { Modals.closeDetail(); Modals.closeAddCoaster(); if (typeof window.ParksView !== 'undefined') window.ParksView.closeParkModal(); Utils.getElement('commentsModal').classList.remove('active'); Modals._unlockScroll(); } });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { Chart.update(); OverTimeChart.update(); });
}





async function init() {
    document.getElementById('importDataBtn').disabled = true;
    
    // 1. Fetch the master coaster list
    try {
        window.masterCoasters = await fetchWithRetry('./master_coasters.json?v=' + Date.now());
        window.originalMasterCoasters = JSON.parse(JSON.stringify(masterCoasters)); // Deep clone pure master data
        document.getElementById('importDataBtn').disabled = false;
    } catch(e) {
        console.error("Failed to load master_coasters.json", e);
    }

// 2. Load personal profile data (IndexedDB first, fallback to localStorage migration, then fetch)
        try {
        window.parksMetadata = await fetchWithRetry('./parks_metadata.json?v=' + Date.now());
    } catch(e) {
        console.warn("Failed to load parks_metadata.json, falling back to dynamic park names.", e);
        window.parksMetadata = {};
    }

    localforage.config({
        name: 'CoasterTracker',
        storeName: 'profiles'
    });

    let localProfile = null;
    try {
        localProfile = await localforage.getItem('thomasTrackerProfile_v3_base359');
        
    // Migration path from localStorage to IndexedDB
        if (!localProfile) {
            const legacyProfile = localStorage.getItem('thomasTrackerProfile_v3_base359');
            if (legacyProfile) {
                localProfile = JSON.parse(legacyProfile);
                await localforage.setItem('thomasTrackerProfile_v3_base359', localProfile);
                localStorage.removeItem('thomasTrackerProfile_v3_base359'); // Remove legacy data
                console.log("Profile migrated from localStorage to IndexedDB!");
            }
        }
    } catch (err) {
        console.error("IndexedDB error", err);
    }

    if (localProfile) {
        window.userProfile = localProfile;
        console.log("Profile loaded from IndexedDB!");
    } else {
        try {
            window.userProfile = await fetchWithRetry('./thomas_tracker_profile.json?v=' + Date.now());
            console.log("Profile automatically loaded from GitHub!");
            await localforage.setItem('thomasTrackerProfile_v3_base359', userProfile);
        } catch(e) {
            console.log("No profile found locally or on GitHub, starting fresh.");
            window.userProfile = {};
        }
    }

    // MERGE SAVED CUSTOM COASTERS INTO MASTER DICTIONARY
    if (userProfile.customCoasters) {
        Object.assign(masterCoasters, userProfile.customCoasters);
    }

    // EXECUTE NEW YEAR MIGRATION (IF APPLICABLE)
    await migrateProfileToCurrentYear();
    await sanitizeProfileData();

    // 3. Setup Dropdowns
    const currentYear = new Date().getFullYear();
    
    // Dynamically build the Year selector based on current calendar year
    const yearSelect = Utils.getElement('yearSelect');
    yearSelect.innerHTML = '';
    for (let y = currentYear; y >= 2021; y--) {
        const option = document.createElement('option');
        option.value = y.toString();
        option.textContent = y.toString();
        if (y.toString() === ACTUAL_CURRENT_YEAR) option.selected = true;
        yearSelect.appendChild(option);
    }
    
    DOM.populateYearSelect('openingYear', 1900, currentYear, true);
    
    const lastRideSelect = Utils.getElement('lastRide');
    lastRideSelect.innerHTML = '<option value="">Select Year</option>';
    for (let year = currentYear; year >= 2010; year--) {
        const option = document.createElement('option'); option.value = year.toString(); option.textContent = year.toString(); lastRideSelect.appendChild(option);
    }
    const beforeOption = document.createElement('option'); beforeOption.value = 'Pre 2010'; beforeOption.textContent = 'Before 2010'; lastRideSelect.appendChild(beforeOption);
    
    DOM.populateRatingSelect('rating');
    DOM.populateRankingSelect('ranking');
    
    Utils.getElement('yearSelect').addEventListener('change', (e) => {
        refreshDataForYear(e.target.value);
    });

    // 4. Initialize everything else
    Render.initDelegation();
    setupEventListeners();
    if (typeof window.ParksView !== 'undefined') window.ParksView.initControls();
    GeneralStats.initialize();
    Chart.initialize();
    window._syncChartAspect();
    Spreadsheet.initialize();

    // 5. Force the UI to render the data we just loaded
    refreshDataForYear(currentYearStr);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
