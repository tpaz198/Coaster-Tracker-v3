import { AppState, Utils } from './state.js';

// js/parks.js — Parks Tab, NA+Europe Equal Earth Map, Park Detail Submenu & High-DPI Export

const MAP_W = 1100;
const MAP_H = 460;

// Winding-order-safe MultiPoint frame for North America + Europe (centered at 45°W)
const NA_EU_BOUNDS = {
    type: 'MultiPoint',
    coordinates: [
        [-127, 23], [-100, 23], [-70, 23], [-35, 23], [0, 23], [32, 23],
        [-127, 45], [32, 45],
        [-127, 66], [-95, 66], [-60, 66], [-20, 66], [10, 66], [32, 66]
    ]
};

const REGION_PRESETS = {
    all: null,
    na: { lonMin: -125, lonMax: -66, latMin: 24, latMax: 50 },
    neus: { lonMin: -81.5, lonMax: -69.5, latMin: 37.2, latMax: 44.0 },
    eu: { lonMin: -8, lonMax: 28, latMin: 44, latMax: 65 }
};

// Restrict visited-country highlights to mainland polygons (excludes French Guiana,
// Greenland, Falklands, unvisited Alaska/Hawaii/PR, etc.) unless a park is actually inside them.
const MAINLAND_BOUNDS = {
    '250': { lonMin: -6, lonMax: 10, latMin: 41, latMax: 52 },     // Metropolitan France + Corsica
    '826': { lonMin: -9, lonMax: 3, latMin: 49, latMax: 62 },      // UK (GB + NI)
    '840': { lonMin: -126, lonMax: -66, latMin: 24, latMax: 50 },  // Contiguous United States
    '528': { lonMin: 3, lonMax: 8, latMin: 50, latMax: 54 },       // European Netherlands
    '208': { lonMin: 7, lonMax: 16, latMin: 54, latMax: 58 },      // Mainland Denmark (excl. Greenland)
    '724': { lonMin: -10, lonMax: 5, latMin: 35, latMax: 44 },     // Mainland Spain
    '620': { lonMin: -10, lonMax: -6, latMin: 36, latMax: 43 },    // Mainland Portugal
    '578': { lonMin: 4, lonMax: 32, latMin: 57, latMax: 72 }       // Mainland Norway (excl. Svalbard)
};

const COUNTRY_NAME_ALIASES = {
    'United States': ['United States of America', 'United States'],
    'United Kingdom': ['United Kingdom'],
    'Canada': ['Canada'],
    'France': ['France'],
    'Belgium': ['Belgium'],
    'Germany': ['Germany'],
    'Austria': ['Austria'],
    'Poland': ['Poland'],
    'Sweden': ['Sweden'],
    'Finland': ['Finland']
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

const ParksView = {
    worldTopo: null,
    _worldLoadPromise: null,
    _controlsInitialized: false,
    pinColorMode: 'blue', // 'blue' | 'rating'
    activeRegion: 'all',  // 'all' | 'na' | 'neus' | 'eu'
    _zoomBehavior: null,
    _projection: null,
    _currentTransform: null,
    _parksCache: [],
    _mappableParks: [],
    _activeModalPark: null,

    initControls() {
        if (this._controlsInitialized) return;
        this._controlsInitialized = true;

        // Delegated click for Park Cards grid
        const grid = Utils.getElement('parksGrid');
        if (grid) {
            grid.addEventListener('click', (e) => {
                const card = e.target.closest('.park-card[data-park]');
                if (!card) return;
                this.openParkModal(card.dataset.park);
            });
        }

        // Region quick-zoom buttons (NA & Europe | North America | Northeast US | Europe)
        document.querySelectorAll('[data-map-region]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.hideClusterPopover();
                this.zoomToRegion(btn.dataset.mapRegion);
            });
        });

        // Pin color mode buttons (Sky Blue | Avg Rating)
        document.querySelectorAll('[data-pin-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.pinColorMode = btn.dataset.pinMode;
                document.querySelectorAll('[data-pin-mode]').forEach(b =>
                    b.classList.toggle('active', b.dataset.pinMode === this.pinColorMode)
                );
                this.updatePinColors();
            });
        });

        // Zoom +, -, Reset buttons
        Utils.getElement('mapZoomInBtn')?.addEventListener('click', () => {
            this.hideClusterPopover();
            this.stepZoom(1.85);
        });
        Utils.getElement('mapZoomOutBtn')?.addEventListener('click', () => {
            this.hideClusterPopover();
            this.stepZoom(1 / 1.85);
        });
        Utils.getElement('mapZoomResetBtn')?.addEventListener('click', () => {
            this.hideClusterPopover();
            this.zoomToRegion('all');
        });

        // Download Map PNG button
        Utils.getElement('downloadParksMapBtn')?.addEventListener('click', () => this.downloadMap());

        // Dismiss cluster popover when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.parks-cluster-popover') && !e.target.closest('g.park-pin')) {
                this.hideClusterPopover();
            }
        });

        // Park Detail Submenu modal close
        Utils.getElement('closeParkDetailModal')?.addEventListener('click', () => this.closeParkModal());
        Utils.getElement('parkDetailModal')?.addEventListener('click', (e) => {
            if (e.target.id === 'parkDetailModal') this.closeParkModal();
        });

        // Delegated interactions inside Park Detail modal (Last Visit edit + Coaster click-through)
        const modalContent = Utils.getElement('parkDetailContent');
        if (modalContent) {
            modalContent.addEventListener('click', async (e) => {
                // 1. Toggle Last Visit inline editor
                if (e.target.closest('#parkLastVisitCard')) {
                    const editor = Utils.getElement('parkLastVisitEditor');
                    if (editor) {
                        const isHidden = editor.style.display === 'none' || !editor.style.display;
                        editor.style.display = isHidden ? 'flex' : 'none';
                        if (isHidden) {
                            Utils.getElement('parkLastVisitSelect')?.focus();
                        }
                    }
                    return;
                }

                // 2. Cancel Last Visit edit
                if (e.target.closest('#cancelParkLastVisitBtn')) {
                    const editor = Utils.getElement('parkLastVisitEditor');
                    if (editor) editor.style.display = 'none';
                    return;
                }

                // 3. Save Last Visit edit & propagate to rides
                if (e.target.closest('#saveParkLastVisitBtn')) {
                    const select = Utils.getElement('parkLastVisitSelect');
                    const includeDefunctEl = Utils.getElement('parkLastVisitIncludeDefunct');
                    if (select && this._activeModalPark) {
                        await this.updateParkLastVisit(
                            this._activeModalPark,
                            select.value,
                            Boolean(includeDefunctEl && includeDefunctEl.checked)
                        );
                    }
                    return;
                }

                // 4. Click-through to Coaster Detail Modal
                const row = e.target.closest('.park-coaster-row[data-coaster-id]');
                if (!row) return;
                const coaster = AppState.coasters.find(c => c.id === row.dataset.coasterId);
                if (!coaster) return;
                this.closeParkModal();
                if (typeof Modals !== 'undefined' && typeof Modals.showDetail === 'function') {
                    Modals.showDetail(coaster);
                }
            });
        }
    },

    getParkMeta(parkName) {
        const customMap = (window.userProfile && window.userProfile.customParks) || {};
        if (customMap[parkName]) return customMap[parkName];
        const map = window.parksMetadata || {};
        if (map[parkName]) return map[parkName];
        if (parkName && parkName.toLowerCase() === 'traveling') {
            return {
                continent: 'Fairground / Portable',
                country: 'Traveling',
                isoNumeric: null,
                region: 'Portable & Fairground Coasters',
                lat: null,
                lng: null,
                isTraveling: true
            };
        }
        return {
            continent: 'Unknown',
            country: 'Unknown',
            isoNumeric: null,
            region: '',
            lat: null,
            lng: null,
            isTraveling: false
        };
    },

    computeLastVisit(parkName, coasters) {
        const selectedYear = parseInt(window.currentYearStr) || new Date().getFullYear();
        const latestYear = typeof window.getLatestActiveYearStr === 'function'
            ? parseInt(window.getLatestActiveYearStr())
            : selectedYear;

        const numericYears = [];
        let hasPre2010 = false;

        coasters.forEach(c => {
            const lr = (c.lastRide || '').trim();
            if (!lr) return;
            if (/pre\s*2010/i.test(lr) || /before\s*2010/i.test(lr)) {
                hasPre2010 = true;
                return;
            }
            const parsed = parseInt(lr, 10);
            if (!isNaN(parsed)) {
                if (selectedYear >= latestYear || parsed <= selectedYear) {
                    numericYears.push(parsed);
                }
            }
        });

        if (selectedYear < latestYear && window.userProfile && window.masterCoasters) {
            Object.keys(window.userProfile).forEach(k => {
                const m = /^logs_(\d{4})$/.exec(k);
                if (!m) return;
                const y = parseInt(m[1], 10);
                if (y > selectedYear) return;
                const logs = window.userProfile[k] || {};
                for (const id of Object.keys(logs)) {
                    const mc = window.masterCoasters[id];
                    if (mc && mc.park === parkName && logs[id]?.newCredit) {
                        numericYears.push(y);
                        break;
                    }
                }
            });
        }

        if (numericYears.length > 0) {
            return String(Math.max(...numericYears));
        }
        if (hasPre2010) return 'Pre 2010';
        return selectedYear < latestYear ? `≤ ${selectedYear}` : '—';
    },

    async updateParkLastVisit(parkName, newYear, includeDefunct = false) {
        if (!parkName || !newYear) return;
        const parks = this._parksCache.length ? this._parksCache : this.getParkSummaries();
        const park = parks.find(p => p.name === parkName);
        if (!park) return;

        const hasNonDefunct = park.coasters.some(c => c.status !== 'Defunct');
        const targets = park.coasters.filter(c => includeDefunct || !hasNonDefunct || c.status !== 'Defunct');
        if (targets.length === 0) return;

        if (!window.userProfile.customCoasters) window.userProfile.customCoasters = {};

        targets.forEach(coaster => {
            const id = coaster.id;
            const currentMaster = window.masterCoasters[id];
            if (!currentMaster) return;

            const updatedMetadata = {
                ...currentMaster,
                lastRide: newYear
            };
            window.masterCoasters[id] = updatedMetadata;

            // Differential persistence matching Forms.handleSubmit()
            const base = window.originalMasterCoasters && window.originalMasterCoasters[id];
            let isCustom = false;
            if (!base) {
                isCustom = true;
            } else if (
                base.name != updatedMetadata.name ||
                base.park != updatedMetadata.park ||
                base.manufacturer != updatedMetadata.manufacturer ||
                base.category != updatedMetadata.category ||
                base.type != updatedMetadata.type ||
                base.openingYear != updatedMetadata.openingYear ||
                base.lastRide != updatedMetadata.lastRide ||
                base.status != updatedMetadata.status
            ) {
                isCustom = true;
            }

            if (isCustom) {
                window.userProfile.customCoasters[id] = updatedMetadata;
            } else {
                delete window.userProfile.customCoasters[id];
            }
        });

        if (typeof window.saveProfileToLocal === 'function') {
            await window.saveProfileToLocal();
        }
        if (typeof window.refreshDataForYear === 'function') {
            window.refreshDataForYear(window.currentYearStr);
        }

        // Refresh open Park Detail modal in place so updated Last Visit & coaster rows show immediately
        this.getParkSummaries();
        this.openParkModal(parkName);
    },

    getParkSummaries() {
        const grouped = new Map();
        (AppState.coasters || []).forEach(coaster => {
            const parkName = coaster.park || 'Unknown Park';
            if (!grouped.has(parkName)) grouped.set(parkName, []);
            grouped.get(parkName).push(coaster);
        });

        const summaries = [];
        grouped.forEach((rides, parkName) => {
            const sortedRides = [...rides].sort((a, b) => {
                const aRanked = a.ranking > 0;
                const bRanked = b.ranking > 0;
                if (aRanked && bRanked) return a.ranking - b.ranking;
                if (aRanked) return -1;
                if (bRanked) return 1;
                if (b.rating !== a.rating) return b.rating - a.rating;
                return (a.name || '').localeCompare(b.name || '');
            });

            const rated = sortedRides.filter(c => c.rating > 0);
            const avgRating = rated.length > 0
                ? rated.reduce((sum, c) => sum + c.rating, 0) / rated.length
                : 0;

            const topRide = sortedRides[0] || null;
            let operatingCount = 0;
            let sbnoCount = 0;
            let defunctCount = 0;
            let hasNewCredit = false;

            sortedRides.forEach(c => {
                if (c.status === 'Operating') operatingCount++;
                else if (c.status === 'SBNO') sbnoCount++;
                else if (c.status === 'Defunct') defunctCount++;
                if (c.newCredit) hasNewCredit = true;
            });

            const meta = this.getParkMeta(parkName);
            summaries.push({
                name: parkName,
                meta,
                isTraveling: Boolean(meta.isTraveling),
                coasters: sortedRides,
                credits: sortedRides.length,
                avgRating,
                topRide,
                operatingCount,
                sbnoCount,
                defunctCount,
                hasNewCredit,
                lastVisit: this.computeLastVisit(parkName, sortedRides)
            });
        });

        summaries.sort((a, b) => {
            if (b.credits !== a.credits) return b.credits - a.credits;
            return a.name.localeCompare(b.name);
        });

        this._parksCache = summaries;
        return summaries;
    },

    getStatsSummary(parks) {
        const physicalParks = parks.filter(p => !p.isTraveling);
        const countries = new Set();
        const continents = new Set();
        const isoSet = new Set();
        const countryNames = new Set();
        const parksByIso = new Map();

        physicalParks.forEach(p => {
            if (p.meta.country && p.meta.country !== 'Unknown') {
                countries.add(p.meta.country);
                countryNames.add(p.meta.country);
                (COUNTRY_NAME_ALIASES[p.meta.country] || []).forEach(alias => countryNames.add(alias));
            }
            if (p.meta.continent && p.meta.continent !== 'Unknown') {
                continents.add(p.meta.continent);
            }
            if (p.meta.isoNumeric) {
                const iso = String(p.meta.isoNumeric).padStart(3, '0');
                isoSet.add(iso);
                if (!parksByIso.has(iso)) parksByIso.set(iso, []);
                if (typeof p.meta.lat === 'number' && typeof p.meta.lng === 'number') {
                    parksByIso.get(iso).push([p.meta.lng, p.meta.lat]);
                }
            }
        });

        return {
            physicalParkCount: physicalParks.length,
            totalEntries: parks.length,
            hasTraveling: parks.some(p => p.isTraveling),
            countryCount: countries.size,
            continentCount: continents.size,
            visitedIsoSet: isoSet,
            visitedCountryNames: countryNames,
            parksByIso
        };
    },

    isPolygonVisited(polyFeature, iso, countryName, stats) {
        const countryVisited = stats.visitedIsoSet.has(iso) || stats.visitedCountryNames.has(countryName);
        if (!countryVisited) return false;

        const d3 = window.d3;
        // 1. If any visited park in this country physically sits inside this polygon, ALWAYS highlight it
        const parkCoords = stats.parksByIso.get(iso) || [];
        for (const pt of parkCoords) {
            try {
                if (d3.geoContains(polyFeature, pt)) return true;
            } catch (e) { /* ignore degenerate polygons */ }
        }

        // 2. For countries with overseas/detached territories (France, UK, US, NL, DK, etc.),
        //    only highlight mainland polygons so French Guiana, Greenland, etc. stay unhighlighted
        const bounds = MAINLAND_BOUNDS[iso];
        if (bounds) {
            const centroid = d3.geoCentroid(polyFeature);
            if (!centroid || isNaN(centroid[0]) || isNaN(centroid[1])) return false;
            const [lon, lat] = centroid;
            return lon >= bounds.lonMin && lon <= bounds.lonMax && lat >= bounds.latMin && lat <= bounds.latMax;
        }

        return true;
    },

    expandCountriesToPolygons(countriesGeo, stats) {
        const out = [];
        (countriesGeo.features || []).forEach(feature => {
            const iso = feature.id !== undefined ? String(feature.id).padStart(3, '0') : '';
            const name = feature.properties?.name || '';
            const geom = feature.geometry;
            if (!geom) return;

            if (geom.type === 'Polygon') {
                out.push({
                    type: 'Feature',
                    id: iso,
                    properties: { name, visited: this.isPolygonVisited(feature, iso, name, stats) },
                    geometry: geom
                });
            } else if (geom.type === 'MultiPolygon') {
                geom.coordinates.forEach(polyCoords => {
                    const polyFeature = {
                        type: 'Feature',
                        id: iso,
                        properties: { name },
                        geometry: { type: 'Polygon', coordinates: polyCoords }
                    };
                    polyFeature.properties.visited = this.isPolygonVisited(polyFeature, iso, name, stats);
                    out.push(polyFeature);
                });
            }
        });
        return out;
    },

    async loadWorldTopology() {
        if (this.worldTopo) return this.worldTopo;
        if (this._worldLoadPromise) return this._worldLoadPromise;

        this._worldLoadPromise = (async () => {
            try {
                if (typeof localforage !== 'undefined') {
                    const cached = await localforage.getItem('worldAtlasCountries110m');
                    if (cached && cached.objects && cached.objects.countries) {
                        this.worldTopo = cached;
                        return cached;
                    }
                }
            } catch (e) { /* ignore cache errors */ }

            const urls = [
                'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
                'https://unpkg.com/world-atlas@2/countries-110m.json'
            ];
            for (const url of urls) {
                try {
                    const res = await fetch(url);
                    if (!res.ok) continue;
                    const topo = await res.json();
                    if (topo && topo.objects && topo.objects.countries) {
                        this.worldTopo = topo;
                        try {
                            if (typeof localforage !== 'undefined') {
                                await localforage.setItem('worldAtlasCountries110m', topo);
                            }
                        } catch (e) { /* ignore cache write errors */ }
                        return topo;
                    }
                } catch (e) { /* try next mirror */ }
            }
            return null;
        })();

        const result = await this._worldLoadPromise;
        if (!result) this._worldLoadPromise = null;
        return result;
    },

    render() {
        this.initControls();
        const parks = this.getParkSummaries();
        const stats = this.getStatsSummary(parks);

        this.renderSummaryBar(stats);
        this.renderParkCards(parks);
        this.renderMap(parks, stats);
    },

    renderSummaryBar(stats) {
        const bar = Utils.getElement('parksSummaryBar');
        if (!bar) return;
        const parkWord = stats.physicalParkCount === 1 ? 'Park' : 'Parks';
        const countryWord = stats.countryCount === 1 ? 'Country' : 'Countries';
        const continentWord = stats.continentCount === 1 ? 'Continent' : 'Continents';
        const travelingSuffix = stats.hasTraveling
            ? ' <span class="parks-summary-sep">•</span> <span class="parks-summary-extra">+ Traveling</span>'
            : '';

        bar.innerHTML = `
            <span><strong>${stats.physicalParkCount}</strong> ${parkWord} Visited</span>
            <span class="parks-summary-sep">•</span>
            <span><strong>${stats.countryCount}</strong> ${countryWord}</span>
            <span class="parks-summary-sep">•</span>
            <span><strong>${stats.continentCount}</strong> ${continentWord}</span>${travelingSuffix}
        `;
    },

    renderParkCards(parks) {
        const grid = Utils.getElement('parksGrid');
        const noParks = Utils.getElement('noParks');
        if (!grid) return;

        grid.innerHTML = '';
        if (parks.length === 0) {
            grid.style.display = 'none';
            if (noParks) noParks.style.display = 'block';
            return;
        }

        grid.style.display = 'grid';
        if (noParks) noParks.style.display = 'none';

        const fragment = document.createDocumentFragment();
        parks.forEach((park, idx) => {
            const card = document.createElement('div');
            card.className = 'park-card' + (park.isTraveling ? ' park-card-traveling' : '');
            card.dataset.park = park.name;

            const ratingColor = park.avgRating > 0 ? Utils.getRatingColor(park.avgRating) : '#94a3b8';
            const avgText = park.avgRating > 0 ? park.avgRating.toFixed(2) : '—';
            const locationLine = park.isTraveling
                ? `<span class="park-traveling-badge">🎪 Fairground / Portable</span>`
                : `${Utils.escapeHtml(park.meta.country)}${park.meta.continent && park.meta.continent !== 'Unknown' ? ' • ' + Utils.escapeHtml(park.meta.continent) : ''}`;

            let topRideText = '—';
            if (park.topRide) {
                const rankPrefix = park.topRide.ranking > 0 ? `#${park.topRide.ranking} ` : '';
                topRideText = `${rankPrefix}${park.topRide.name}`;
            }

            card.innerHTML = `
                <div class="park-card-top">
                    <div class="park-card-title-wrap">
                        <span class="park-card-order">${idx + 1}.</span>
                        <div class="park-card-title">${Utils.escapeHtml(park.name)}</div>
                    </div>
                    <div class="park-credits-pill">${park.credits} Credit${park.credits !== 1 ? 's' : ''}</div>
                </div>
                <div class="park-card-location">${locationLine}</div>
                <div class="park-card-meta">
                    <div class="park-meta-item">
                        <span class="park-meta-label">Top Ride</span>
                        <span class="park-meta-value">${Utils.escapeHtml(topRideText)}</span>
                    </div>
                    <div class="park-meta-item park-meta-rating">
                        <span class="park-meta-label">Avg Rating</span>
                        <span class="park-meta-value" style="color: ${ratingColor}; font-weight: 700;">${avgText}</span>
                    </div>
                </div>
            `;
            fragment.appendChild(card);
        });

        grid.appendChild(fragment);
    },

    // Dramatic credit-count scaling: 2.6px (1 credit) -> 16.5px (19+ credits), with deep-zoom inverse scaling
    getPinRadius(credits, zoomK = 1) {
        const minR = 2.6;
        const maxR = 16.5;
        const ratio = Math.min(1, Math.max(0, (credits - 1) / 18));
        const base = minR + Math.pow(ratio, 0.85) * (maxR - minR);
        return Math.max(1.8 / Math.sqrt(zoomK), base / Math.pow(zoomK, 0.82));
    },

    getPinFill(park) {
        if (this.pinColorMode === 'rating') {
            return park.avgRating > 0 ? Utils.getRatingColor(park.avgRating) : '#64748b';
        }
        return '#38bdf8';
    },

    getPinStroke(park) {
        if (this.pinColorMode === 'rating') {
            return '#0b0e14';
        }
        return '#e0f2fe';
    },

    hideClusterPopover() {
        const pop = Utils.getElement('parksClusterPopover');
        if (pop) pop.style.display = 'none';
    },

    showClusterPopover(event, overlappingParks) {
        const pop = Utils.getElement('parksClusterPopover');
        const mapWrap = Utils.getElement('parksMapWrap');
        if (!pop || !mapWrap) return;

        const sorted = [...overlappingParks].sort((a, b) => b.credits - a.credits || a.name.localeCompare(b.name));
        pop.innerHTML = `
            <div class="cluster-pop-header">Nearby Parks (${sorted.length})</div>
            ${sorted.map(p => `
                <button type="button" class="cluster-pop-item" data-park="${Utils.escapeHtml(p.name)}">
                    <span class="cluster-pop-name">${Utils.escapeHtml(p.name)}</span>
                    <span class="cluster-pop-count">${p.credits}</span>
                </button>
            `).join('')}
        `;

        pop.querySelectorAll('.cluster-pop-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.hideClusterPopover();
                this.openParkModal(btn.dataset.park);
            });
        });

        pop.style.display = 'block';
        const rect = mapWrap.getBoundingClientRect();
        let x = event.clientX - rect.left + 12;
        let y = event.clientY - rect.top - 12;
        const popW = pop.offsetWidth || 220;
        const popH = pop.offsetHeight || 120;
        if (x + popW > rect.width - 10) x = event.clientX - rect.left - popW - 12;
        if (y + popH > rect.height - 10) y = rect.height - popH - 10;
        if (x < 8) x = 8;
        if (y < 8) y = 8;
        pop.style.left = `${x}px`;
        pop.style.top = `${y}px`;
    },

    async renderMap(parks, stats) {
        const svgEl = Utils.getElement('parksMapSvg');
        const statusEl = Utils.getElement('parksMapStatus');
        if (!svgEl) return;

        if (typeof window.d3 === 'undefined') {
            if (statusEl) {
                statusEl.textContent = 'Map library unavailable offline.';
                statusEl.style.display = 'block';
            }
            return;
        }

        const d3 = window.d3;
        const svg = d3.select(svgEl);
        svg.attr('viewBox', `0 0 ${MAP_W} ${MAP_H}`)
           .attr('preserveAspectRatio', 'xMidYMid meet');

        const mappableParks = parks
            .filter(p => !p.isTraveling && typeof p.meta.lat === 'number' && typeof p.meta.lng === 'number');

        // Use focused NA + Europe Equal Earth framing (centered at 45°W) unless a park is logged outside NA/EU
        const hasParkOutsideNaEu = mappableParks.some(p =>
            p.meta.lng > 38 || p.meta.lng < -135 || p.meta.lat < 18
        );

        const projection = hasParkOutsideNaEu
            ? d3.geoEqualEarth().fitExtent([[22, 16], [MAP_W - 22, MAP_H - 16]], { type: 'Sphere' })
            : d3.geoEqualEarth().rotate([45, 0]).fitExtent([[24, 18], [MAP_W - 24, MAP_H - 18]], NA_EU_BOUNDS);

        this._projection = projection;
        const path = d3.geoPath(projection);

        if (!this.worldTopo && statusEl) {
            statusEl.textContent = 'Loading Equal Earth map...';
            statusEl.style.display = 'block';
        }
        const topo = await this.loadWorldTopology();
        if (statusEl) statusEl.style.display = 'none';

        svg.selectAll('*').remove();

        // SVG Defs: Monochrome ocean gradient
        const defs = svg.append('defs');
        const oceanGrad = defs.append('radialGradient')
            .attr('id', 'parksOceanGrad')
            .attr('cx', '50%').attr('cy', '40%').attr('r', '70%');
        oceanGrad.append('stop').attr('offset', '0%').attr('stop-color', '#10203a');
        oceanGrad.append('stop').attr('offset', '100%').attr('stop-color', '#08101e');

        // Static ocean backdrop rect so panning/zooming never exposes empty edge gaps
        svg.append('rect')
            .attr('width', MAP_W)
            .attr('height', MAP_H)
            .attr('fill', 'url(#parksOceanGrad)');

        const mapLayer = svg.append('g').attr('class', 'parks-map-layer');

        // 1. Equal Earth Ocean Sphere
        mapLayer.append('path')
            .datum({ type: 'Sphere' })
            .attr('class', 'parks-map-sphere')
            .attr('d', path)
            .attr('fill', 'url(#parksOceanGrad)')
            .attr('stroke', 'rgba(125, 211, 252, 0.25)')
            .attr('stroke-width', 1.2);

        // 2. Curved Equal Earth Graticule
        mapLayer.append('path')
            .datum(d3.geoGraticule().step([15, 10])())
            .attr('class', 'parks-map-graticule')
            .attr('d', path)
            .attr('fill', 'none')
            .attr('stroke', 'rgba(125, 211, 252, 0.08)')
            .attr('stroke-width', 0.65);

        // 3. Countries split into per-polygon features (overseas territories stay unhighlighted!)
        if (topo && typeof window.topojson !== 'undefined') {
            const countriesGeo = window.topojson.feature(topo, topo.objects.countries);
            const polygonFeatures = this.expandCountriesToPolygons(countriesGeo, stats);

            mapLayer.append('g')
                .attr('class', 'parks-countries-layer')
                .selectAll('path')
                .data(polygonFeatures)
                .join('path')
                .attr('class', 'parks-country')
                .attr('d', path)
                .attr('fill', d => d.properties.visited ? '#285287' : '#132136')
                .attr('stroke', d => d.properties.visited ? '#60a5fa' : '#1f3654')
                .attr('stroke-width', d => d.properties.visited ? 0.95 : 0.55)
                .attr('data-visited', d => d.properties.visited ? 'true' : 'false');
        }

        // 4. Park Pins — sorted LARGEST first (underneath) -> SMALLEST last (on top)
        //    so small parks near mega-parks are always visible and clickable!
        const sortedPins = [...mappableParks].sort((a, b) => b.credits - a.credits);
        sortedPins.forEach(p => {
            p._xy = projection([p.meta.lng, p.meta.lat]) || [-999, -999];
        });
        this._mappableParks = sortedPins;

        const tooltip = Utils.getElement('parksMapTooltip');
        const mapWrap = Utils.getElement('parksMapWrap');
        const currentK = this._currentTransform ? this._currentTransform.k : 1;

        const pinsLayer = mapLayer.append('g').attr('class', 'parks-pins-layer');
        const pinGroups = pinsLayer.selectAll('g.park-pin')
            .data(sortedPins, d => d.name)
            .join('g')
            .attr('class', 'park-pin')
            .attr('data-park', d => d.name)
            .attr('transform', d => `translate(${d._xy[0].toFixed(2)}, ${d._xy[1].toFixed(2)})`)
            .style('cursor', 'pointer');

        // Soft glowing outer halo
        pinGroups.append('circle')
            .attr('class', 'park-pin-halo')
            .attr('r', d => this.getPinRadius(d.credits, currentK) * 1.48)
            .attr('fill', d => this.getPinFill(d))
            .attr('fill-opacity', 0.22)
            .attr('stroke', 'none');

        // Crisp pin core
        pinGroups.append('circle')
            .attr('class', 'park-pin-core')
            .attr('r', d => this.getPinRadius(d.credits, currentK))
            .attr('fill', d => this.getPinFill(d))
            .attr('fill-opacity', 0.88)
            .attr('stroke', d => this.getPinStroke(d))
            .attr('stroke-width', 1.4 / Math.pow(currentK, 0.72));

        pinGroups
            .on('mouseenter', (event, d) => {
                const k = this._currentTransform ? this._currentTransform.k : 1;
                const grp = d3.select(event.currentTarget);
                grp.raise();
                grp.select('.park-pin-core')
                    .attr('r', this.getPinRadius(d.credits, k) * 1.24)
                    .attr('fill-opacity', 1);
                grp.select('.park-pin-halo')
                    .attr('r', this.getPinRadius(d.credits, k) * 1.85)
                    .attr('fill-opacity', 0.40);

                if (tooltip && mapWrap) {
                    const avgLabel = d.avgRating > 0 ? ` • Avg ${d.avgRating.toFixed(2)}` : '';
                    tooltip.innerHTML = `
                        <div class="map-tip-title">${Utils.escapeHtml(d.name)}</div>
                        <div class="map-tip-sub">${d.credits} Credit${d.credits !== 1 ? 's' : ''}${avgLabel}</div>
                        <div class="map-tip-loc">${Utils.escapeHtml(d.meta.region || d.meta.country)}</div>
                    `;
                    tooltip.style.display = 'block';
                    this._positionTooltip(event, tooltip, mapWrap);
                }
            })
            .on('mousemove', (event) => {
                if (tooltip && mapWrap && tooltip.style.display === 'block') {
                    this._positionTooltip(event, tooltip, mapWrap);
                }
            })
            .on('mouseleave', (event, d) => {
                const k = this._currentTransform ? this._currentTransform.k : 1;
                const grp = d3.select(event.currentTarget);
                grp.select('.park-pin-core')
                    .attr('r', this.getPinRadius(d.credits, k))
                    .attr('fill-opacity', 0.88);
                grp.select('.park-pin-halo')
                    .attr('r', this.getPinRadius(d.credits, k) * 1.48)
                    .attr('fill-opacity', 0.22);
                if (tooltip) tooltip.style.display = 'none';
            })
            .on('click', (event, d) => {
                event.stopPropagation();
                if (tooltip) tooltip.style.display = 'none';

                // Check if multiple parks are stacked within ~9 SVG screen pixels at current zoom
                const k = this._currentTransform ? this._currentTransform.k : 1;
                const thresholdSvgUnits = 9 / k;
                const nearby = this._mappableParks.filter(p => {
                    const dx = p._xy[0] - d._xy[0];
                    const dy = p._xy[1] - d._xy[1];
                    return Math.hypot(dx, dy) <= thresholdSvgUnits;
                });

                if (nearby.length > 1) {
                    this.showClusterPopover(event, nearby);
                } else {
                    this.hideClusterPopover();
                    this.openParkModal(d.name);
                }
            });

        // 5. Attach Deep D3 Zoom & Pan (up to 60x for ultra-dense corridors!)
        const zoom = d3.zoom()
            .scaleExtent([1, 60])
            .translateExtent([[0, 0], [MAP_W, MAP_H]])
            .on('zoom', (event) => {
                this.hideClusterPopover();
                const t = event.transform;
                this._currentTransform = t;
                mapLayer.attr('transform', t);
                const k = t.k;
                mapLayer.selectAll('.parks-country')
                    .attr('stroke-width', function() {
                        const isVisited = this.getAttribute('data-visited') === 'true';
                        return (isVisited ? 0.95 : 0.55) / Math.pow(k, 0.65);
                    });
                mapLayer.selectAll('.parks-map-sphere').attr('stroke-width', 1.2 / Math.pow(k, 0.65));
                mapLayer.selectAll('.parks-map-graticule').attr('stroke-width', 0.65 / Math.pow(k, 0.65));
                pinsLayer.selectAll('.park-pin-core')
                    .attr('r', d => this.getPinRadius(d.credits, k))
                    .attr('stroke-width', 1.4 / Math.pow(k, 0.72));
                pinsLayer.selectAll('.park-pin-halo')
                    .attr('r', d => this.getPinRadius(d.credits, k) * 1.48);
            });

        this._zoomBehavior = zoom;
        svg.call(zoom);

        if (this._currentTransform) {
            svg.call(zoom.transform, this._currentTransform);
        } else if (this.activeRegion !== 'all') {
            this.zoomToRegion(this.activeRegion, false);
        }
    },

    _positionTooltip(event, tooltip, wrap) {
        const rect = wrap.getBoundingClientRect();
        let x = event.clientX - rect.left + 14;
        let y = event.clientY - rect.top - 14;
        const tipW = tooltip.offsetWidth || 180;
        const tipH = tooltip.offsetHeight || 64;
        if (x + tipW > rect.width - 10) x = event.clientX - rect.left - tipW - 14;
        if (y + tipH > rect.height - 10) y = rect.height - tipH - 10;
        if (x < 8) x = 8;
        if (y < 8) y = 8;
        tooltip.style.left = `${x}px`;
        tooltip.style.top = `${y}px`;
    },

    updatePinColors() {
        const svgEl = Utils.getElement('parksMapSvg');
        if (!svgEl || typeof window.d3 === 'undefined') return;
        const d3 = window.d3;
        const svg = d3.select(svgEl);
        svg.selectAll('g.park-pin .park-pin-core')
            .attr('fill', d => this.getPinFill(d))
            .attr('stroke', d => this.getPinStroke(d));
        svg.selectAll('g.park-pin .park-pin-halo')
            .attr('fill', d => this.getPinFill(d));
    },

    zoomToRegion(regionKey, animate = true) {
        this.activeRegion = regionKey;
        document.querySelectorAll('[data-map-region]').forEach(btn =>
            btn.classList.toggle('active', btn.dataset.mapRegion === regionKey)
        );

        const svgEl = Utils.getElement('parksMapSvg');
        if (!svgEl || !this._zoomBehavior || !this._projection || typeof window.d3 === 'undefined') return;
        const d3 = window.d3;
        const svg = d3.select(svgEl);

        let targetTransform = d3.zoomIdentity;
        const preset = REGION_PRESETS[regionKey];
        if (preset) {
            const samplePts = [
                [preset.lonMin, preset.latMin],
                [preset.lonMax, preset.latMin],
                [preset.lonMin, preset.latMax],
                [preset.lonMax, preset.latMax],
                [(preset.lonMin + preset.lonMax) / 2, preset.latMin],
                [(preset.lonMin + preset.lonMax) / 2, preset.latMax]
            ].map(pt => this._projection(pt)).filter(Boolean);

            const xs = samplePts.map(p => p[0]);
            const ys = samplePts.map(p => p[1]);
            const x0 = Math.min(...xs), x1 = Math.max(...xs);
            const y0 = Math.min(...ys), y1 = Math.max(...ys);
            const dx = Math.max(1, x1 - x0);
            const dy = Math.max(1, y1 - y0);
            const cx = (x0 + x1) / 2;
            const cy = (y0 + y1) / 2;
            const scale = Math.min(40, 0.88 / Math.max(dx / MAP_W, dy / MAP_H));
            const tx = MAP_W / 2 - scale * cx;
            const ty = MAP_H / 2 - scale * cy;
            targetTransform = d3.zoomIdentity.translate(tx, ty).scale(scale);
        }

        if (animate) {
            svg.transition().duration(480).call(this._zoomBehavior.transform, targetTransform);
        } else {
            svg.call(this._zoomBehavior.transform, targetTransform);
        }
    },

    stepZoom(factor) {
        const svgEl = Utils.getElement('parksMapSvg');
        if (!svgEl || !this._zoomBehavior || typeof window.d3 === 'undefined') return;
        const d3 = window.d3;
        d3.select(svgEl).transition().duration(260).call(this._zoomBehavior.scaleBy, factor);
    },

    buildLastVisitOptionsHtml(currentVal) {
        const curYear = new Date().getFullYear();
        const opts = [];
        for (let y = curYear; y >= 2010; y--) {
            const s = String(y);
            opts.push(`<option value="${s}"${currentVal === s ? ' selected' : ''}>${s}</option>`);
        }
        opts.push(`<option value="Pre 2010"${currentVal === 'Pre 2010' ? ' selected' : ''}>Before 2010</option>`);
        return opts.join('');
    },

    openParkModal(parkName) {
        const parks = this._parksCache.length ? this._parksCache : this.getParkSummaries();
        const park = parks.find(p => p.name === parkName);
        if (!park) return;

        this._activeModalPark = park.name;

        const modal = Utils.getElement('parkDetailModal');
        const titleEl = Utils.getElement('parkDetailTitle');
        const locEl = Utils.getElement('parkDetailLocation');
        const contentEl = Utils.getElement('parkDetailContent');
        if (!modal || !titleEl || !locEl || !contentEl) return;

        titleEl.textContent = park.name;

        if (park.isTraveling) {
            locEl.innerHTML = `
                <span class="park-loc-pill park-loc-pill-traveling">🎪 Fairground / Portable</span>
                <span class="park-loc-pill">${park.credits} Credit${park.credits !== 1 ? 's' : ''}</span>
            `;
        } else {
            const pills = [];
            if (park.meta.continent && park.meta.continent !== 'Unknown') pills.push(`🌍 ${Utils.escapeHtml(park.meta.continent)}`);
            if (park.meta.country && park.meta.country !== 'Unknown') pills.push(Utils.escapeHtml(park.meta.country));
            if (park.meta.region) pills.push(Utils.escapeHtml(park.meta.region));
            locEl.innerHTML = pills.length
                ? pills.map(p => `<span class="park-loc-pill">${p}</span>`).join('')
                : `<span class="park-loc-pill">Location Not Set</span>`;
        }

        const avgColor = park.avgRating > 0 ? Utils.getRatingColor(park.avgRating) : '#94a3b8';
        const avgDisplay = park.avgRating > 0 ? park.avgRating.toFixed(2) : '—';

        let topRideHtml = '—';
        if (park.topRide) {
            const rankStr = park.topRide.ranking > 0 ? `#${park.topRide.ranking} ` : '';
            topRideHtml = `${rankStr}${Utils.escapeHtml(park.topRide.name)}`;
        }

        const splitParts = [];
        splitParts.push(`<span class="split-op">${park.operatingCount} Operating</span>`);
        if (park.sbnoCount > 0) splitParts.push(`<span class="split-sbno">${park.sbnoCount} SBNO</span>`);
        splitParts.push(`<span class="split-def">${park.defunctCount} Defunct</span>`);

        const hasNonDefunct = park.coasters.some(c => c.status !== 'Defunct');
        const hasDefunct = park.defunctCount > 0;
        const defunctToggleHtml = (hasNonDefunct && hasDefunct)
            ? `<label class="park-lv-check"><input type="checkbox" id="parkLastVisitIncludeDefunct"> Also update defunct rides</label>`
            : '';

        const coasterRowsHtml = park.coasters.map(coaster => {
            const r = coaster.rating || 0;
            const rColor = r > 0 ? Utils.getRatingColor(r) : '#94a3b8';
            const statusClass = coaster.status === 'Operating' ? 'status-operating' : coaster.status === 'SBNO' ? 'status-sbno' : 'status-defunct';
            const rowStateClass = coaster.newCredit ? ' is-new-credit' : (coaster.status === 'Defunct' ? ' is-defunct' : '');
            const subParts = [
                coaster.manufacturer,
                coaster.openingYear,
                coaster.lastRide ? `Last: ${coaster.lastRide}` : ''
            ].filter(Boolean).map(Utils.escapeHtml);

            return `
                <div class="park-coaster-row${rowStateClass}" data-coaster-id="${Utils.escapeHtml(coaster.id)}" title="View full coaster details">
                    <div class="park-coaster-rank" style="${coaster.ranking > 0 ? `background-color: ${rColor};` : ''}">${coaster.ranking > 0 ? '#' + coaster.ranking : '—'}</div>
                    <div class="park-coaster-info">
                        <div class="park-coaster-name">${Utils.escapeHtml(coaster.name)}</div>
                        <div class="park-coaster-sub">${subParts.join(' • ') || '—'}</div>
                    </div>
                    <span class="status-badge ${statusClass}">${Utils.escapeHtml(coaster.status || 'Unknown')}</span>
                    <div class="park-coaster-rating" style="color: ${rColor};">${r > 0 ? r.toFixed(2) : '—'}</div>
                </div>
            `;
        }).join('');

        contentEl.innerHTML = `
            <div class="park-dna-grid">
                <div class="park-dna-card">
                    <span class="park-dna-label">Average Rating</span>
                    <span class="park-dna-value" style="color: ${avgColor};">${avgDisplay}</span>
                </div>
                <div class="park-dna-card">
                    <span class="park-dna-label">Top-Ranked Ride</span>
                    <span class="park-dna-value park-dna-ride">${topRideHtml}</span>
                </div>
                <div class="park-dna-card">
                    <span class="park-dna-label">Operating / Defunct</span>
                    <span class="park-dna-value park-dna-split">${splitParts.join('<span class="split-dot">•</span>')}</span>
                </div>
                <div class="park-dna-card park-dna-editable" id="parkLastVisitCard" role="button" tabindex="0" title="Click to update Last Visit & propagate to rides">
                    <span class="park-dna-label">Last Visit <span class="park-edit-icon">✎</span></span>
                    <span class="park-dna-value" id="parkLastVisitValue">${Utils.escapeHtml(park.lastVisit)}</span>
                </div>
            </div>
            <div class="park-last-visit-editor" id="parkLastVisitEditor" style="display: none;">
                <div class="park-lv-row">
                    <label for="parkLastVisitSelect" class="park-lv-title">Update Last Visit Year (propagates to ${hasNonDefunct ? 'active ' : ''}rides):</label>
                    <select id="parkLastVisitSelect" class="park-lv-select">
                        ${this.buildLastVisitOptionsHtml(park.lastVisit)}
                    </select>
                    <button type="button" class="btn btn-primary park-lv-btn" id="saveParkLastVisitBtn">Save</button>
                    <button type="button" class="btn btn-secondary park-lv-btn" id="cancelParkLastVisitBtn">Cancel</button>
                </div>
                ${defunctToggleHtml}
            </div>
            <div class="park-coasters-header">
                <h3>Coasters Ridden (${park.credits})</h3>
                <span class="park-coasters-hint">Click any coaster for details</span>
            </div>
            <div class="park-coasters-list">
                ${coasterRowsHtml}
            </div>
        `;

        modal.classList.add('active');
    },

    closeParkModal() {
        const modal = Utils.getElement('parkDetailModal');
        if (modal) modal.classList.remove('active');
        this._activeModalPark = null;
    },

    /**
     * Renders the current Equal Earth map onto a detached 3200x1760 Electric Midnight
     * Aurora PNG canvas without resizing or mutating the live DOM SVG.
     */
    async renderMapToOffscreenCanvas() {
        const svgEl = Utils.getElement('parksMapSvg');
        if (!svgEl) return null;

        const parks = this._parksCache.length ? this._parksCache : this.getParkSummaries();
        const stats = this.getStatsSummary(parks);

        const clone = svgEl.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', '2860');
        clone.setAttribute('height', '1196');
        clone.setAttribute('viewBox', `0 0 ${MAP_W} ${MAP_H}`);

        const serialized = new XMLSerializer().serializeToString(clone);
        const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);

        const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = (err) => reject(err);
            image.src = url;
        }).finally(() => URL.revokeObjectURL(url));

        const finalW = 3200;
        const finalH = 1660;
        const outerPad = 90;
        const cardW = finalW - outerPad * 2;
        const cardH = finalH - outerPad * 2;

        const canvas = document.createElement('canvas');
        canvas.width = finalW;
        canvas.height = finalH;
        const ctx = canvas.getContext('2d');

        // 1. Obsidian backdrop + dual-corner aurora glow + telemetry dot-grid
        ctx.fillStyle = '#0b0e14';
        ctx.fillRect(0, 0, finalW, finalH);

        const glowTL = ctx.createRadialGradient(finalW * 0.15, 0, 40, finalW * 0.15, 0, finalW * 0.65);
        glowTL.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        glowTL.addColorStop(1, 'rgba(11, 14, 20, 0)');
        ctx.fillStyle = glowTL;
        ctx.fillRect(0, 0, finalW, finalH);

        const glowBR = ctx.createRadialGradient(finalW * 0.88, finalH * 0.95, 40, finalW * 0.88, finalH * 0.95, finalW * 0.60);
        glowBR.addColorStop(0, 'rgba(99, 102, 241, 0.20)');
        glowBR.addColorStop(1, 'rgba(11, 14, 20, 0)');
        ctx.fillStyle = glowBR;
        ctx.fillRect(0, 0, finalW, finalH);

        ctx.fillStyle = 'rgba(148, 179, 224, 0.14)';
        for (let gx = 28; gx < finalW; gx += 56) {
            for (let gy = 28; gy < finalH; gy += 56) {
                ctx.fillRect(gx, gy, 3, 3);
            }
        }

        // 2. Elevated rounded dark-slate card
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
        ctx.shadowBlur = 48;
        ctx.shadowOffsetY = 20;
        drawRoundedRect(ctx, outerPad, outerPad, cardW, cardH, 38);
        const cardGrad = ctx.createLinearGradient(outerPad, outerPad, outerPad, outerPad + cardH);
        cardGrad.addColorStop(0, '#1a2233');
        cardGrad.addColorStop(1, '#121722');
        ctx.fillStyle = cardGrad;
        ctx.fill();
        ctx.restore();

        // Top sky-to-indigo accent bar
        ctx.save();
        drawRoundedRect(ctx, outerPad, outerPad, cardW, cardH, 38);
        ctx.clip();
        const topBar = ctx.createLinearGradient(outerPad, outerPad, outerPad + cardW, outerPad);
        topBar.addColorStop(0, '#38bdf8');
        topBar.addColorStop(0.5, '#60a5fa');
        topBar.addColorStop(1, '#818cf8');
        ctx.fillStyle = topBar;
        ctx.fillRect(outerPad, outerPad, cardW, 10);
        ctx.restore();

        // Card border
        drawRoundedRect(ctx, outerPad, outerPad, cardW, cardH, 38);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 3. Title Header
        const regionNames = {
            all: ' — North America & Europe',
            na: ' — North America',
            neus: ' — Northeast US',
            eu: ' — Europe'
        };
        const regionLabel = regionNames[this.activeRegion] || '';
        ctx.fillStyle = '#f8fafc';
        ctx.font = "700 54px 'Space Grotesk', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Parks Visited As Of ${window.currentYearStr}${regionLabel}`, finalW / 2, outerPad + 84);

        // 4. Draw High-DPI Equal Earth Map
        const mapX = outerPad + 80;
        const mapY = outerPad + 145;
        ctx.drawImage(img, mapX, mapY, 2860, 1196);

        // 5. Bottom Summary Strip
        const summaryText = `${stats.physicalParkCount} Parks Visited   •   ${stats.countryCount} Countries   •   ${stats.continentCount} Continents${stats.hasTraveling ? '   •   + Traveling' : ''}`;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = "600 34px 'Space Grotesk', sans-serif";
        ctx.fillText(summaryText, finalW / 2, outerPad + cardH - 64);

        return canvas;
    },

    async downloadMap() {
        const canvas = await this.renderMapToOffscreenCanvas();
        if (!canvas) return;
        const regionSuffix = this.activeRegion && this.activeRegion !== 'all' ? `-${this.activeRegion}` : '';
        const link = document.createElement('a');
        link.download = `parks-map-${window.currentYearStr}${regionSuffix}.png`;
        link.href = canvas.toDataURL('image/png');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
};

const renderParksMapToCanvas = () => ParksView.renderMapToOffscreenCanvas();
const downloadParksMap = () => ParksView.downloadMap();

Object.assign(window, { ParksView, renderParksMapToCanvas, downloadParksMap });
export { ParksView, renderParksMapToCanvas, downloadParksMap };
