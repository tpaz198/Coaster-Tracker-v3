import { STORAGE_KEY, getActualCurrentYear, cleanCoasterLabel, COLUMN_KEY_MAP, CANONICAL_CATEGORIES, AppState, Utils, DOM } from './state.js';
import { ChartManager, GeneralStats, TopRankedStats, Chart, OverTimeChart } from './charts.js';

// js/storage.js — Data Persistence, Year Rollover, Startup Sanitizer & Ranking Normalization

const LocalStore = {
    async getItem(key) {
        if (typeof localforage !== 'undefined') {
            try {
                return await localforage.getItem(key);
            } catch (err) {
                console.warn('IndexedDB read failed, falling back to localStorage:', err);
            }
        }
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            return null;
        }
    },
    async setItem(key, value) {
        if (typeof localforage !== 'undefined') {
            try {
                await localforage.setItem(key, value);
                return;
            } catch (err) {
                console.warn('IndexedDB write failed, falling back to localStorage:', err);
            }
        }
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (err) {
            console.error('localStorage write failed:', err);
        }
    }
};

function getLatestActiveYearStr() {
    const years = Object.keys(userProfile || {})
        .filter(k => /^logs_\d{4}$/.test(k))
        .map(k => parseInt(k.slice(5), 10))
        .filter(y => !isNaN(y));
    const fallbackYear = typeof window.getActualCurrentYear === 'function' ? window.getActualCurrentYear() : getActualCurrentYear();
    return years.length > 0 ? Math.max(...years).toString() : fallbackYear;
}

function isCurrentYearEditable() {
    return String(currentYearStr) === String(getLatestActiveYearStr());
}

function syncReadOnlyControls() {
    const editable = isCurrentYearEditable();
    const addBtn = document.getElementById('addCoasterBtn');
    if (addBtn) {
        addBtn.disabled = !editable;
        addBtn.title = editable
            ? 'Add a new coaster credit for the current year'
            : `Read-only historical year (${currentYearStr}) — switch to ${getLatestActiveYearStr()} to add credits`;
    }
}

async function sanitizeProfileData() {
    if (!window.masterLoadSucceeded || !masterCoasters || Object.keys(masterCoasters).length === 0) {
        console.warn('Skipping profile sanitization because master_coasters.json did not load.');
        return;
    }
    let mutated = false;

    // 0. Normalize consolidated categories and fix known blank status on master & cached custom coasters
    Object.entries(masterCoasters || {}).forEach(([id, entry]) => {
        if (!entry || typeof entry !== 'object') return;
        if (entry.category) {
            const norm = Utils.normalizeCategory(entry.category);
            if (norm !== entry.category) entry.category = norm;
        }
        if (id === 'liseberg_lisebergbanan' && !entry.status) {
            entry.status = 'Operating';
        }
    });
    if (userProfile.customCoasters && typeof userProfile.customCoasters === 'object') {
        Object.entries(userProfile.customCoasters).forEach(([id, entry]) => {
            if (!entry || typeof entry !== 'object') return;
            if (entry.category) {
                const norm = Utils.normalizeCategory(entry.category);
                if (norm !== entry.category) {
                    entry.category = norm;
                    if (masterCoasters[id]) masterCoasters[id].category = norm;
                    mutated = true;
                }
            }
            if (id === 'liseberg_lisebergbanan' && !entry.status) {
                entry.status = 'Operating';
                if (masterCoasters[id]) masterCoasters[id].status = 'Operating';
                mutated = true;
            }
        });
    }

    const yearKeys = Object.keys(userProfile).filter(k => /^logs_\d{4}$/.test(k));

    yearKeys.forEach(yearKey => {
        const logs = userProfile[yearKey];
        if (!logs || typeof logs !== 'object') return;

        // 1. Heal known duplicate Formula / Formuła key in 2026+ logs
        if (logs['energylandia_formula'] && logs['energylandia_formu_a']) {
            delete logs['energylandia_formu_a'];
            mutated = true;
        }

        // 2. Purge orphaned IDs or malformed log objects
        Object.keys(logs).forEach(id => {
            const master = masterCoasters[id];
            const log = logs[id];
            if (!master || !log || typeof log !== 'object') {
                delete logs[id];
                mutated = true;
                return;
            }
            // Coerce types in-place
            const numRating = typeof log.rating === 'number' ? log.rating : (parseFloat(log.rating) || 0);
            const numRanking = typeof log.ranking === 'number' ? log.ranking : (parseInt(log.ranking) || 0);
            const boolNew = Boolean(log.newCredit);
            if (log.rating !== numRating || log.ranking !== numRanking || log.newCredit !== boolNew) {
                log.rating = numRating;
                log.ranking = numRanking;
                log.newCredit = boolNew;
                mutated = true;
            }
        });

        // 3. Heal any ranking ties or gaps across all years
        const ranked = Object.keys(logs)
            .map(id => ({ id, ranking: logs[id].ranking }))
            .filter(x => x.ranking > 0)
            .sort((a, b) => a.ranking - b.ranking || a.id.localeCompare(b.id));

        ranked.forEach((x, idx) => {
            const expectedRank = idx + 1;
            if (logs[x.id].ranking !== expectedRank) {
                logs[x.id].ranking = expectedRank;
                mutated = true;
            }
        });
    });

    if (mutated) {
        try {
            await LocalStore.setItem(STORAGE_KEY, userProfile);
        } catch (err) {
            console.error("Failed to persist sanitized profile", err);
        }
    }
}

async function migrateProfileToCurrentYear() {
    const actualYearStr = typeof window.getActualCurrentYear === 'function' ? window.getActualCurrentYear() : getActualCurrentYear();
    window.ACTUAL_CURRENT_YEAR = actualYearStr;
    const actualYearInt = parseInt(actualYearStr, 10);
    const latestYearStr = getLatestActiveYearStr();
    const latestYearInt = parseInt(latestYearStr, 10);

    if (actualYearInt > latestYearInt && userProfile[`logs_${latestYearStr}`]) {
        console.log(`Migrating data from ${latestYearStr} to ${actualYearStr}...`);
        userProfile[`logs_${actualYearStr}`] = {};
        const oldLogs = userProfile[`logs_${latestYearStr}`];

        Object.keys(oldLogs).forEach(id => {
            if (!oldLogs[id] || typeof oldLogs[id] !== 'object') return;
            userProfile[`logs_${actualYearStr}`][id] = {
                ...oldLogs[id],
                newCredit: false
            };
        });

        setUnsavedChanges(true);
        await saveProfileToLocal();
        return true;
    }
    return false;
}

function getBaselineTotal() {
    const latestYearKey = `logs_${getLatestActiveYearStr()}`;
    return userProfile[latestYearKey] ? Object.keys(userProfile[latestYearKey]).length : 0;
}

function setUnsavedChanges(state) {
    window.hasUnsavedChanges = state;
    const badge = document.getElementById('unsavedBadge');
    if (badge) badge.style.display = state ? 'block' : 'none';
}

async function saveProfileToLocal() {
    setUnsavedChanges(true);
    try {
        await LocalStore.setItem(STORAGE_KEY, userProfile);
    } catch (err) {
        console.error("Failed to save to IndexedDB", err);
    }
}

function refreshDataForYear(year) {
    window.currentYearStr = year.toString();
    const yearKey = `logs_${currentYearStr}`;
    const logs = userProfile[yearKey] || {};
    
    AppState.coasters = [];
    
    let hasOrphans = false;
    Object.keys(logs).forEach(id => {
        const master = masterCoasters[id];
        const log = logs[id];

        if (!master || !log || typeof log !== 'object') {
            if (window.masterLoadSucceeded && Object.keys(masterCoasters).length > 0) {
                delete logs[id];
                hasOrphans = true;
            }
            return;
        }
        
        AppState.coasters.push({
            id: id,
            name: master.name || '',
            park: master.park || '',
            continent: Utils.getParkContinent(master.park || ''),
            manufacturer: master.manufacturer || '',
            category: master.category || '',
            type: master.type || '',
            openingYear: master.openingYear ? String(master.openingYear) : '',
            lastRide: master.lastRide ? String(master.lastRide) : '',
            status: master.status || '',
            rating: typeof log.rating === 'number' ? log.rating : (parseFloat(log.rating) || 0),
            ranking: typeof log.ranking === 'number' ? log.ranking : (parseInt(log.ranking) || 0),
            weightedRanking: null,
            newCredit: Boolean(log.newCredit),
            comments: log.comments || ''
        });
    });

    recalculateWeightedRankings();
    AppState.filtered = [...AppState.coasters];
    
    refreshDropdowns();
    syncReadOnlyControls();
    Stats.updateCreditCount();
    Stats.updateAverageRating();

    if (typeof Render !== 'undefined' && Render.markAllDirty) {
        Render.markAllDirty();
    }
    Filters.apply();
    if (typeof ChartManager !== 'undefined') ChartManager.updateAll();

    if (hasOrphans) {
        saveProfileToLocal(); 
    }
}

function recalculateWeightedRankings() {
    const currentTotal = getBaselineTotal();
    const yearLogs = userProfile[`logs_${currentYearStr}`] || {};
    const yearTotal = Object.keys(yearLogs).length;

    AppState.coasters.forEach(c => {
        if (c.ranking > 0 && yearTotal > 0 && currentTotal > 0) {
            const multiplier = currentTotal / yearTotal;
            const wr = c.ranking * multiplier;
            c.weightedRanking = Math.round(wr * 100) / 100;
        } else {
            c.weightedRanking = null;
        }
    });
}

function normalizeRankings(yearKey) {
    const logs = userProfile[yearKey];
    if (!logs) return;
    
    const ranked = Object.keys(logs)
        .map(id => ({ id, ranking: logs[id].ranking }))
        .filter(x => x.ranking > 0)
        .sort((a, b) => a.ranking - b.ranking || a.id.localeCompare(b.id));
        
    ranked.forEach((x, i) => {
        logs[x.id].ranking = i + 1;
    });
}

function adjustRankings(yearKey, targetId, newRank) {
    const logs = userProfile[yearKey];
    if (!logs || newRank <= 0) return;
    
    Object.keys(logs).forEach(id => {
        if (id !== targetId && logs[id].ranking >= newRank) {
            logs[id].ranking += 1;
        }
    });
    normalizeRankings(yearKey);
}

function refreshDropdowns() {
    DOM.populateSelectByFrequency('filterContinent', 'continent', 'All Continents');
    DOM.populateSelectByFrequency('tableFilterContinent', 'continent', 'All Continents');
    DOM.populateSelectByFrequency('filterPark', 'park', 'All Parks');
    DOM.populateSelectByFrequency('filterManufacturer', 'manufacturer', 'All Manufacturers');
    DOM.populateSelectByFrequency('filterCategory', 'category', 'All Categories');
    DOM.populateSelectByFrequency('filterType', 'type', 'All Types');
    DOM.populateSelectByFrequency('statsContinent', 'continent', 'All Continents', true);
    DOM.populateSelectByFrequency('statsPark', 'park', 'All Parks', true);
    DOM.populateSelectByFrequency('statsManufacturer', 'manufacturer', 'All Manufacturers', true);
    DOM.populateSelectByFrequency('statsCategory', 'category', 'All Categories', true);
    DOM.populateSelectByFrequency('statsType', 'type', 'All Types', true);
    DOM.populateSelectByFrequency('otContinent', 'continent', 'All Continents', true);
    DOM.populateSelectByFrequency('otPark', 'park', 'All Parks', true);
    DOM.populateSelectByFrequency('otManufacturer', 'manufacturer', 'All Manufacturers', true);
    DOM.populateSelectByFrequency('otCategory', 'category', 'All Categories', true);
    DOM.populateSelectByFrequency('otType', 'type', 'All Types', true);
    
    const existingCats = Object.values(masterCoasters).map(c => c.category).filter(Boolean);
    const extraCats = [...new Set(existingCats.filter(c => !CANONICAL_CATEGORIES.includes(c)))].sort();
    DOM.populateSelect('category', [...CANONICAL_CATEGORIES, ...extraCats], 'Select Category');
}

function updateCascadingFilters(parkId, mfrId, catId, typeId, statusId, continentId = null) {
    const continent = continentId ? (Utils.getElement(continentId)?.value || '') : '';
    let park = Utils.getElement(parkId)?.value || '';
    let mfr = Utils.getElement(mfrId)?.value || '';
    let cat = Utils.getElement(catId)?.value || '';
    let type = Utils.getElement(typeId)?.value || '';

    const repopulate = (selectId, field, placeholder, currentValue, filterFn) => {
        const select = Utils.getElement(selectId);
        if (!select) return '';
        const subset = filterFn(AppState.coasters).filter(c => c.rating > 0);
        const frequency = {};
        subset.forEach(coaster => {
            const value = coaster[field];
            if (value) frequency[value] = (frequency[value] || 0) + 1;
        });
        const sorted = Object.keys(frequency).sort((a, b) => frequency[b] - frequency[a]);
        select.innerHTML = `<option value="">${placeholder}</option>`;
        sorted.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt;
            option.textContent = `${cleanCoasterLabel(opt, field)} (${frequency[opt]})`;
            select.appendChild(option);
        });
        if (currentValue && sorted.includes(currentValue)) {
            select.value = currentValue;
            return currentValue;
        }
        return '';
    };

    if (continentId) {
        park = repopulate(parkId, 'park', 'All Parks', park, (coasters) =>
            continent ? coasters.filter(c => c.continent === continent) : coasters
        );
    }

    mfr = repopulate(mfrId, 'manufacturer', 'All Manufacturers', mfr, (coasters) => {
        let filtered = coasters;
        if (continent) filtered = filtered.filter(c => c.continent === continent);
        if (park) filtered = filtered.filter(c => c.park === park);
        return filtered;
    });
    cat = repopulate(catId, 'category', 'All Categories', cat, (coasters) => {
        let filtered = coasters;
        if (continent) filtered = filtered.filter(c => c.continent === continent);
        if (park) filtered = filtered.filter(c => c.park === park);
        if (mfr) filtered = filtered.filter(c => c.manufacturer === mfr);
        return filtered;
    });
    type = repopulate(typeId, 'type', 'All Types', type, (coasters) => {
        let filtered = coasters;
        if (continent) filtered = filtered.filter(c => c.continent === continent);
        if (park) filtered = filtered.filter(c => c.park === park);
        if (mfr) filtered = filtered.filter(c => c.manufacturer === mfr);
        if (cat) filtered = filtered.filter(c => c.category === cat);
        return filtered;
    });

    const statusSelect = Utils.getElement(statusId);
    if (statusSelect) {
        let filtered = AppState.coasters.filter(c => c.rating > 0);
        if (continent) filtered = filtered.filter(c => c.continent === continent);
        if (park) filtered = filtered.filter(c => c.park === park);
        if (mfr) filtered = filtered.filter(c => c.manufacturer === mfr);
        if (cat) filtered = filtered.filter(c => c.category === cat);
        if (type) filtered = filtered.filter(c => c.type === type);
        const statusValues = [...new Set(filtered.map(c => c.status).filter(Boolean))];
        const currentStatus = statusSelect.value;
        statusSelect.innerHTML = '<option value="">All Statuses</option>';
        ['Operating', 'SBNO', 'Defunct'].forEach(status => {
            if (statusValues.includes(status)) {
                const count = filtered.filter(c => c.status === status).length;
                const option = document.createElement('option');
                option.value = status;
                option.textContent = `${status} (${count})`;
                statusSelect.appendChild(option);
            }
        });
        if (currentStatus && statusValues.includes(currentStatus)) statusSelect.value = currentStatus;
    }
}

async function fetchWithRetry(url, retries = 3, delay = 1000) {
    for (let i = 0; i < retries; i++) {
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } catch (e) {
            if (i === retries - 1) throw e;
            await new Promise(r => setTimeout(r, delay));
        }
    }
}

Object.assign(window, { LocalStore, getLatestActiveYearStr, isCurrentYearEditable, syncReadOnlyControls, sanitizeProfileData, migrateProfileToCurrentYear, getBaselineTotal, setUnsavedChanges, saveProfileToLocal, refreshDataForYear, recalculateWeightedRankings, normalizeRankings, adjustRankings, refreshDropdowns, cleanCoasterLabel, updateCascadingFilters, fetchWithRetry });
export { LocalStore, getLatestActiveYearStr, isCurrentYearEditable, syncReadOnlyControls, sanitizeProfileData, migrateProfileToCurrentYear, getBaselineTotal, setUnsavedChanges, saveProfileToLocal, refreshDataForYear, recalculateWeightedRankings, normalizeRankings, adjustRankings, refreshDropdowns, cleanCoasterLabel, updateCascadingFilters, fetchWithRetry };
