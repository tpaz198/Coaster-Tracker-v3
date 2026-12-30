// js/state.js — Shared Application State & Utilities
window.ChartJS = window.Chart;
window.masterCoasters = window.masterCoasters || {};
window.originalMasterCoasters = window.originalMasterCoasters || {};
window.userProfile = window.userProfile || {};
window.parksMetadata = window.parksMetadata || {};
const STORAGE_KEY = 'thomasTrackerProfile_v3_eoy2026';
window.STORAGE_KEY = STORAGE_KEY;
window.masterLoadSucceeded = false;
function getActualCurrentYear() { return new Date().getFullYear().toString(); }
window.getActualCurrentYear = getActualCurrentYear;
window.ACTUAL_CURRENT_YEAR = getActualCurrentYear();
window.currentYearStr = window.ACTUAL_CURRENT_YEAR;
window.hasUnsavedChanges = false;
window.dragHideTimeout = null;
window.activeAutocomplete = [];

const CANONICAL_CATEGORIES = [
    'Wooden',
    'Hybrid',
    'Launched',
    'Non-Inverting Steel',
    'Inverting Steel',
    'Spinning',
    'Shuttle',
    'Other'
];

const CATEGORY_CONSOLIDATION_MAP = {
    'wooden': 'Wooden',
    'wooden coaster': 'Wooden',
    'hybrid': 'Hybrid',
    'hybrid coaster': 'Hybrid',
    'mine train': 'Hybrid',
    'launched': 'Launched',
    'launch': 'Launched',
    'launch coaster': 'Launched',
    'non-inverting steel': 'Non-Inverting Steel',
    'non-inverting steel coaster': 'Non-Inverting Steel',
    'hyper': 'Non-Inverting Steel',
    'hypercoaster': 'Non-Inverting Steel',
    'giga': 'Non-Inverting Steel',
    'giga coaster': 'Non-Inverting Steel',
    'wild mouse': 'Non-Inverting Steel',
    'powered': 'Non-Inverting Steel',
    'powered coaster': 'Non-Inverting Steel',
    'suspended': 'Non-Inverting Steel',
    'suspended coaster': 'Non-Inverting Steel',
    'kiddie': 'Non-Inverting Steel',
    'kiddie coaster': 'Non-Inverting Steel',
    'family coaster': 'Non-Inverting Steel',
    'steeplechase': 'Non-Inverting Steel',
    'inverting steel': 'Inverting Steel',
    'looper': 'Inverting Steel',
    'inverted': 'Inverting Steel',
    'inverted coaster': 'Inverting Steel',
    'flying': 'Inverting Steel',
    'flying coaster': 'Inverting Steel',
    'dive': 'Inverting Steel',
    'dive coaster': 'Inverting Steel',
    'wing': 'Inverting Steel',
    'wing coaster': 'Inverting Steel',
    'spinning': 'Spinning',
    'spinning coaster': 'Spinning',
    'free spin': 'Spinning',
    'fourth dimension': 'Spinning',
    'fourth dimension coaster': 'Spinning',
    'shuttle': 'Shuttle',
    'shuttle coaster': 'Shuttle',
    'other': 'Other',
    'bobsled': 'Other',
    'water': 'Other',
    'water coaster': 'Other'
};

const COLUMN_KEY_MAP = {
    'Ride': 'name',
    'Park': 'park',
    'Continent': 'continent',
    'Manufacturer': 'manufacturer',
    'Category': 'category',
    'Type': 'type',
    'Opening Year': 'openingYear',
    'Last Ride': 'lastRide',
    'Status': 'status',
    'New Credit': 'newCredit',
    'Weighted Ranking': 'weightedRanking',
    'Comments': 'comments',
    'Rating': 'rating',
    'Ranking': 'ranking'
};

const AppState = {
    coasters: [],
    filtered: [],
    editing: null,
    newCreditsOnly: false,
    chartLimit: 5,
    sort: [],
    activeTab: 'credits',
    dirtyTabs: new Set(['credits', 'rankings', 'parks', 'statistics', 'spreadsheet']),
    columns: {
        'Ride': true,
        'Park': true,
        'Continent': true,
        'Manufacturer': true,
        'Category': true,
        'Type': true,
        'Opening Year': true,
        'Last Ride': true,
        'Status': true,
        'New Credit': true,
        'Weighted Ranking': false,
        'Comments': false,
        'Rating': true,
        'Ranking': true
    }
};

function cleanCoasterLabel(value, field) {
    if (!['Category', 'Type', 'category', 'type'].includes(field)) return value;
    let cleaned = String(value || '');
    if (cleaned.endsWith(' Coaster')) cleaned = cleaned.slice(0, -8);
    if (cleaned === 'Hypercoaster') cleaned = 'Hyper';
    return cleaned;
}

const Utils = {
    escapeHtml(text) {
        if (text === null || text === undefined) return '';
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },
    getElement(id) { return document.getElementById(id); },
    getElements(selector) { return document.querySelectorAll(selector); },
    getCSSVariable(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); },
    getParkContinent(parkName) {
        if (!parkName) return '';
        const customMap = (window.userProfile && window.userProfile.customParks) || {};
        if (customMap[parkName] && customMap[parkName].continent) return customMap[parkName].continent;
        const map = window.parksMetadata || {};
        if (map[parkName] && map[parkName].continent) return map[parkName].continent;
        if (parkName.toLowerCase() === 'traveling') return 'Fairground / Portable';
        return '';
    },
    getChartFontSizes() {
        const w = window.innerWidth;
        if (w <= 768) {
            return { title: 22, axisTitle: 18, ticks: 15, xTicksBar: 12, legend: 15, tooltipTitle: 18, tooltipBody: 16 };
        } else if (w >= 1600) {
            return { title: 34, axisTitle: 26, ticks: 22, xTicksBar: 21, legend: 26, tooltipTitle: 22, tooltipBody: 20 };
        }
        return { title: 28, axisTitle: 22, ticks: 18, xTicksBar: 18, legend: 21, tooltipTitle: 20, tooltipBody: 18 };
    },
    getRatingColor(rating) {
        const r = Math.max(1, Math.min(10, rating));
        let red, green, blue;
        if (r <= 5.5) {
            const p = (r - 1) / (5.5 - 1);
            red = 220;
            green = Math.round(38 + (194 * p));
            blue = Math.round(38 + (12 * p));
        } else {
            const p = (r - 5.5) / (10 - 5.5);
            red = Math.round(232 - (216 * p));
            green = Math.round(232 - (47 * p));
            blue = Math.round(50 + (79 * p));
        }
        return `rgb(${red}, ${green}, ${blue})`;
    },
    truncateLabel(label, maxLength = 15) {
        if (!label || label.length <= maxLength) return label;
        return label.substring(0, maxLength) + '...';
    },
    wrapLabel(label, maxLength = 15) {
        if (!label || label.length <= maxLength) return label;
        const words = label.split(' ');
        const lines = [];
        let current = '';
        for (const word of words) {
            if (current && (current.length + 1 + word.length) > maxLength) {
                lines.push(current);
                current = word;
            } else {
                current = current ? current + ' ' + word : word;
            }
        }
        if (current) lines.push(current);
        return lines;
    },
    buildFilterTitle(limit, statusId, parkId, mfrId, catId, typeId, actualCount = null, continentId = null) {
        const parts = [];
        const status    = this.getElement(statusId)?.value || '';
        const continent = continentId ? (this.getElement(continentId)?.value || '') : '';
        const park      = this.getElement(parkId)?.value || '';
        const mfr       = this.getElement(mfrId)?.value || '';
        const cat       = this.getElement(catId)?.value || '';
        const type      = this.getElement(typeId)?.value || '';
        if (status) parts.push(status);
        if (continent && !park) parts.push(continent);
        if (park)   parts.push(park);
        if (mfr)    parts.push(mfr);
        if (cat)    parts.push(cleanCoasterLabel(cat, 'category'));
        if (type)   parts.push(cleanCoasterLabel(type, 'type'));
        
        const displayCount = (actualCount !== null && actualCount < limit) ? actualCount : limit;
        if (parts.length === 0) return `Top ${displayCount} Coasters`;
        return `Top ${displayCount} ${parts.join(' ')} Coasters`;
    },
    normalizeCategory(cat) {
        if (!cat) return '';
        const trimmed = String(cat).trim();
        return CATEGORY_CONSOLIDATION_MAP[trimmed.toLowerCase()] || trimmed;
    },
    parseRating(value) { return parseFloat(value) || 0; }
};

const DOM = {
    populateSelect(selectId, options, placeholder = 'Select...') {
        const select = typeof selectId === 'string' ? Utils.getElement(selectId) : selectId;
        if (!select) return;
        select.innerHTML = `<option value="">${placeholder}</option>`;
        options.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt;
            option.textContent = opt;
            select.appendChild(option);
        });
    },
    populateSelectByFrequency(selectId, field, placeholder = 'All', ratedOnly = false) {
        const select = Utils.getElement(selectId);
        if (!select) return;
        const prevValue = select.value;
        const key = COLUMN_KEY_MAP[field] || field;
        const frequency = {};
        AppState.coasters.forEach(coaster => {
            if (ratedOnly && !(coaster.rating > 0)) return;
            const value = coaster[key];
            if (value) frequency[value] = (frequency[value] || 0) + 1;
        });
        const sorted = Object.keys(frequency).sort((a, b) => frequency[b] - frequency[a]);
        select.innerHTML = `<option value="">${placeholder}</option>`;
        sorted.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt;
            const displayLabel = cleanCoasterLabel(opt, key);
            option.textContent = `${displayLabel} (${frequency[opt]})`;
            select.appendChild(option);
        });
        if (prevValue && sorted.includes(prevValue)) {
            select.value = prevValue;
        }
    },
    populateYearSelect(selectId, start, end, descending = true) {
        const select = typeof selectId === 'string' ? Utils.getElement(selectId) : selectId;
        if (!select) return;
        select.innerHTML = '<option value="">Select Year</option>';
        const years = descending ? Array.from({ length: end - start + 1 }, (_, i) => end - i) : Array.from({ length: end - start + 1 }, (_, i) => start + i);
        years.forEach(year => {
            const option = document.createElement('option');
            option.value = year.toString();
            option.textContent = year.toString();
            select.appendChild(option);
        });
    },
    populateRatingSelect(selectId) {
        const select = typeof selectId === 'string' ? Utils.getElement(selectId) : selectId;
        if (!select) return;
        select.innerHTML = '<option value="">Select Rating</option>';
        for (let rating = 1; rating <= 10; rating += 0.25) {
            const option = document.createElement('option');
            option.value = rating.toFixed(2);
            option.textContent = rating.toFixed(2);
            select.appendChild(option);
        }
    },
    populateRankingSelect(selectId) {
        const select = typeof selectId === 'string' ? Utils.getElement(selectId) : selectId;
        if (!select) return;
        select.innerHTML = '<option value="">Not Ranked</option>';
        const rankedCount = AppState.coasters.filter(c => c.ranking > 0).length;
        const maxRank = Math.max(125, rankedCount + 1);
        for (let rank = 1; rank <= maxRank; rank++) {
            const option = document.createElement('option');
            option.value = rank.toString();
            option.textContent = rank.toString();
            select.appendChild(option);
        }
    }
};

Object.assign(window, { STORAGE_KEY, getActualCurrentYear, cleanCoasterLabel, COLUMN_KEY_MAP, CANONICAL_CATEGORIES, CATEGORY_CONSOLIDATION_MAP, AppState, Utils, DOM });
export { STORAGE_KEY, getActualCurrentYear, cleanCoasterLabel, COLUMN_KEY_MAP, CANONICAL_CATEGORIES, CATEGORY_CONSOLIDATION_MAP, AppState, Utils, DOM };
