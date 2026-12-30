import { AppState, Utils, DOM } from './state.js';

// js/charts.js — Unified ChartManager & Chart.js Controllers (Electric Midnight Sky-Blue v3)

const horizontalBarValuePlugin = {
    id: 'horizontalBarValueLabels',
    afterDatasetsDraw(chart) {
        const cfg = chart.options?.plugins?.horizontalBarValues;
        if (!cfg || !cfg.display) return;
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        const data = chart.data.datasets[0]?.data || [];
        if (!meta || !meta.data) return;

        const fontSize = cfg.fontSize || 15;
        const fontFamily = (typeof ChartManager !== 'undefined' && ChartManager.FONT_FAMILY)
            ? ChartManager.FONT_FAMILY
            : "'IBM Plex Sans', sans-serif";

        ctx.save();
        ctx.font = `700 ${fontSize}px ${fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        meta.data.forEach((bar, i) => {
            const val = data[i];
            if (val === null || val === undefined) return;
            const text = String(val);
            const barLeft = Math.min(bar.base, bar.x);
            const barRight = Math.max(bar.base, bar.x);
            const barWidth = barRight - barLeft;
            const textWidth = ctx.measureText(text).width;

            const padX = cfg.boxPadX ?? Math.max(8, Math.round(fontSize * 0.52));
            const padY = cfg.boxPadY ?? Math.max(4, Math.round(fontSize * 0.28));
            const boxW = textWidth + padX * 2;
            const boxH = fontSize + padY * 2;
            const radius = cfg.boxRadius ?? Math.min(8, Math.round(boxH * 0.36));

            if (barWidth >= boxW + 8) {
                const cx = (barLeft + barRight) / 2;
                const cy = bar.y;
                const bx = cx - boxW / 2;
                const by = cy - boxH / 2;

                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') {
                    ctx.roundRect(bx, by, boxW, boxH, radius);
                } else {
                    ctx.moveTo(bx + radius, by);
                    ctx.arcTo(bx + boxW, by, bx + boxW, by + boxH, radius);
                    ctx.arcTo(bx + boxW, by + boxH, bx, by + boxH, radius);
                    ctx.arcTo(bx, by + boxH, bx, by, radius);
                    ctx.arcTo(bx, by, bx + boxW, by, radius);
                    ctx.closePath();
                }
                ctx.fillStyle = cfg.boxFill || 'rgba(11, 14, 20, 0.84)';
                ctx.fill();
                ctx.lineWidth = cfg.boxBorderWidth || 1.4;
                ctx.strokeStyle = cfg.boxBorder || 'rgba(255, 255, 255, 0.42)';
                ctx.stroke();

                ctx.textAlign = 'center';
                ctx.fillStyle = cfg.insideColor || '#ffffff';
                ctx.fillText(text, cx, cy + 0.5);
            } else {
                ctx.textAlign = 'left';
                ctx.fillStyle = cfg.outsideColor || cfg.color || '#f8fafc';
                ctx.fillText(text, barRight + (cfg.offset || 8), bar.y);
            }
        });
        ctx.restore();
    }
};

const ChartManager = {
    FONT_FAMILY: (typeof getComputedStyle === 'function' && getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim()) || "'IBM Plex Sans', sans-serif",
    // Distinct blue-anchored editorial palette for Breakdown bar & donut charts
    // Okabe-Ito / Nature-inspired academic palette (colorblind-considerate, tuned for dark UI + white export)
    SERIES_PRIMARY: '#5fa8d3',
    SERIES_ACCENT: '#8ecae6',
    DONUT_PALETTE: [
        '#5fa8d3', '#d97724', '#3ca38b', '#c9626b', '#d4b33b',
        '#8f78ba', '#7098c9', '#82a85f', '#d48aa8', '#4d9eb3',
        '#e09653', '#6b7fd1', '#47b89c', '#c77f54', '#9aa7b8'
    ],
    BAR_YEAR_PALETTE: [
        '#3b7ea1', '#2e8b75', '#d97724', '#7b61a6', '#c94a53',
        '#5fa8d3', '#c9a227', '#6e8c52', '#b86b8a', '#5a6fb8'
    ],
    STATUS_COLORS: {
        'Operating': '#2e8b75',
        'SBNO': '#c9a227',
        'Defunct': '#c94a53',
        'Unknown': '#64748b'
    },
    MFR_ABBR_MAP: {
        'Bolliger and Mabillard': 'B&M',
        'Arrow Dynamics': 'Arrow',
        'Mack Rides': 'Mack',
        'Philadelphia Toboggan Co.': 'PTC',
        'Premier Rides': 'Premier',
        'Rocky Mountain Construction': 'RMC',
        'Great Coasters International': 'GCI',
        'Custom Coasters International': 'CCI',
        'Dinn Corporation': 'Dinn',
        'E&F Miler': 'Miler',
        'Chance Rides': 'Chance',
        'Reverchon Industries': 'Reverchon',
        'D.H. Morgan / Arrow Dynamics': 'Morgan / Arrow',
        'D.H. Morgan': 'Morgan'
    },
    // High-contrast multi-series palette for Over Time Filters (5-15 overlapping coasters)
    PALETTE: [
        '#38bdf8', '#818cf8', '#2dd4bf', '#fb7185', '#fbbf24',
        '#60a5fa', '#a78bfa', '#34d399', '#fb923c', '#22d3ee',
        '#c084fc', '#f472b6', '#4ade80', '#93c5fd', '#facc15'
    ],
    TOOLTIP_STYLE: {
        backgroundColor: 'rgba(13, 18, 28, 0.96)',
        titleColor: '#f8fafc',
        bodyColor: '#e2e8f0',
        borderColor: 'rgba(56, 189, 248, 0.48)',
        borderWidth: 1,
        padding: 12,
        cornerRadius: 10
    },

    abbreviateMfr(raw) {
        const val = raw || 'Unknown';
        return this.MFR_ABBR_MAP[val] || val;
    },

    abbreviatePark(raw) {
        return (raw || 'Unknown').replace(/Six Flags/g, 'SF');
    },

    createAreaGradient(topRgba = 'rgba(56, 189, 248, 0.36)', bottomRgba = 'rgba(56, 189, 248, 0.02)') {
        return (context) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return topRgba;
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, topRgba);
            gradient.addColorStop(1, bottomRgba);
            return gradient;
        };
    },

    createDefunctBarPattern(baseColor, isExport = false) {
        const size = 20;
        const tile = document.createElement('canvas');
        tile.width = size;
        tile.height = size;
        const pctx = tile.getContext('2d');
        pctx.fillStyle = baseColor;
        pctx.fillRect(0, 0, size, size);
        pctx.strokeStyle = isExport ? 'rgba(15, 23, 42, 0.17)' : 'rgba(9, 13, 22, 0.22)';
        pctx.lineWidth = 2.2;
        pctx.beginPath();
        pctx.moveTo(-size / 2, size / 2); pctx.lineTo(size / 2, -size / 2);
        pctx.moveTo(0, size);             pctx.lineTo(size, 0);
        pctx.moveTo(size / 2, size * 1.5); pctx.lineTo(size * 1.5, size / 2);
        pctx.stroke();
        return pctx.createPattern(tile, 'repeat') || baseColor;
    },

    getThemeTokens() {
        return {
            primary: Utils.getCSSVariable('--primary-bright') || '#38bdf8',
            accent: Utils.getCSSVariable('--accent') || '#7dd3fc',
            textColor: Utils.getCSSVariable('--chart-title') || '#f8fafc',
            axisTitleColor: Utils.getCSSVariable('--chart-axis-title') || '#f1f5f9',
            tickColor: Utils.getCSSVariable('--chart-ticks') || '#e2e8f0',
            borderColor: Utils.getCSSVariable('--chart-grid') || 'rgba(148, 179, 224, 0.16)',
            cardBg: Utils.getCSSVariable('--card-bg') || '#171d2a',
            fontSizes: Utils.getChartFontSizes(),
            isMobile: window.innerWidth <= 768,
            isDark: true
        };
    },

    processBreakdownBarData(counts, maxDisplay, detailStore, detailKey, isCategory = false) {
        const explicitOther = isCategory ? (counts['Other'] || 0) : 0;
        const entries = Object.entries(counts)
            .filter(([k, v]) => v > 0 && !(isCategory && k === 'Other'))
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

        const isMobile = window.innerWidth <= 768;
        const wrapLen = isMobile ? 16 : 26;
        const labels = [];
        const data = [];
        let otherTotal = explicitOther;
        const overflow = [];

        entries.forEach(([key, count], idx) => {
            if (idx < maxDisplay) {
                labels.push(Utils.wrapLabel(key, wrapLen));
                data.push(count);
            } else {
                otherTotal += count;
                overflow.push({ name: key, count });
            }
        });

        if (isCategory && explicitOther > 0 && overflow.length > 0) {
            overflow.unshift({ name: 'Other (Category)', count: explicitOther });
        }

        if (detailStore) {
            detailStore[detailKey] = overflow;
        }

        if (otherTotal > 0) {
            labels.push('Other');
            data.push(otherTotal);
        }

        const colors = labels.map((lbl, i) => {
            const str = Array.isArray(lbl) ? lbl.join(' ') : String(lbl);
            return str === 'Other' ? '#475569' : this.DONUT_PALETTE[i % this.DONUT_PALETTE.length];
        });

        return { labels, data, colors };
    },

    processDonutBreakdownData(counts, colorOverrideMap = null) {
        const entries = Object.entries(counts)
            .filter(([, v]) => v > 0)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

        const labels = entries.map(([k]) => Utils.wrapLabel(k, 18));
        const data = entries.map(([, v]) => v);
        const colors = entries.map(([k], i) => {
            if (colorOverrideMap && colorOverrideMap[k]) return colorOverrideMap[k];
            return this.DONUT_PALETTE[i % this.DONUT_PALETTE.length];
        });

        return { labels, data, colors };
    },

    createBreakdownBarConfig(titleText, detailStore, detailKey, tokens) {
        const { textColor, axisTitleColor, tickColor, borderColor, fontSizes: fs, isMobile } = tokens;
        const yTickSize = isMobile ? Math.max(15, fs.ticks) : fs.ticks + 3;
        return {
            type: 'bar',
            plugins: [horizontalBarValuePlugin],
            data: {
                labels: [],
                datasets: [{
                    label: 'Credits',
                    data: [],
                    backgroundColor: [],
                    categoryPercentage: 0.90,
                    barPercentage: 0.92,
                    borderRadius: { topRight: 6, bottomRight: 6, topLeft: 0, bottomLeft: 0 },
                    borderSkipped: false
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 16 / 9,
                layout: { padding: { right: 16 } },
                plugins: {
                    legend: { display: false },
                    horizontalBarValues: {
                        display: true,
                        insideColor: '#ffffff',
                        outsideColor: textColor,
                        boxFill: 'rgba(11, 14, 20, 0.84)',
                        boxBorder: 'rgba(255, 255, 255, 0.42)',
                        boxBorderWidth: 1.4,
                        boxRadius: 6,
                        fontSize: Math.max(14, fs.ticks),
                        offset: 8
                    },
                    title: {
                        display: true,
                        text: titleText,
                        font: { family: this.FONT_FAMILY, size: fs.title, weight: 'bold' },
                        color: textColor
                    },
                    tooltip: {
                        ...this.TOOLTIP_STYLE,
                        titleFont: { family: this.FONT_FAMILY, size: fs.tooltipTitle },
                        bodyFont: { family: this.FONT_FAMILY, size: fs.tooltipBody },
                        callbacks: {
                            label: (context) => {
                                const rawLabel = context.label || '';
                                const labelStr = Array.isArray(rawLabel) ? rawLabel.join(' ') : rawLabel;
                                const value = context.parsed.x || 0;
                                const total = (context.dataset.data || []).reduce((a, b) => a + b, 0);
                                const pct = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';
                                if (labelStr === 'Other' && detailStore[detailKey] && detailStore[detailKey].length > 0) {
                                    return [`Other: ${value} (${pct}%)`, ...detailStore[detailKey].map(x => `  • ${x.name}: ${x.count}`)];
                                }
                                return `${labelStr}: ${value} (${pct}%)`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        grace: '6%',
                        grid: { color: borderColor },
                        title: {
                            display: true,
                            text: 'Credits',
                            font: { family: this.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' },
                            color: axisTitleColor
                        },
                        ticks: {
                            precision: 0,
                            font: { family: this.FONT_FAMILY, size: fs.ticks, weight: '500' },
                            color: tickColor
                        }
                    },
                    y: {
                        grid: { display: false },
                        ticks: {
                            autoSkip: false,
                            padding: 8,
                            font: { family: this.FONT_FAMILY, size: yTickSize, weight: '700' },
                            color: textColor
                        }
                    }
                }
            }
        };
    },

    createDonutConfig(titleText, tokens) {
        const { textColor, cardBg, fontSizes: fs, isMobile } = tokens;
        return {
            type: 'doughnut',
            data: {
                labels: [],
                datasets: [{
                    data: [],
                    backgroundColor: [],
                    borderWidth: 2.5,
                    borderColor: cardBg,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 1,
                layout: { padding: 15 },
                cutout: '38%',
                plugins: {
                    legend: {
                        display: true,
                        position: isMobile ? 'bottom' : 'right',
                        labels: {
                            color: textColor,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            padding: isMobile ? 12 : 18,
                            boxWidth: isMobile ? 14 : 22,
                            font: { family: this.FONT_FAMILY, size: fs.legend, weight: '600' }
                        }
                    },
                    title: {
                        display: true,
                        text: titleText,
                        font: { family: this.FONT_FAMILY, size: fs.title, weight: 'bold' },
                        color: textColor
                    },
                    tooltip: {
                        ...this.TOOLTIP_STYLE,
                        titleFont: { family: this.FONT_FAMILY, size: fs.tooltipTitle },
                        bodyFont: { family: this.FONT_FAMILY, size: fs.tooltipBody },
                        callbacks: {
                            label: (context) => {
                                const rawLabel = context.label || '';
                                const labelStr = Array.isArray(rawLabel) ? rawLabel.join(' ') : rawLabel;
                                const value = context.parsed || 0;
                                const total = (context.dataset.data || []).reduce((a, b) => a + b, 0);
                                const pct = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';
                                return `${labelStr}: ${value} (${pct}%)`;
                            }
                        }
                    }
                }
            }
        };
    },

    updateBreakdownBarChart(chart, dataObj, titleText, tokens) {
        if (!chart) return;
        const { textColor, axisTitleColor, tickColor, borderColor, fontSizes: fs, isMobile } = tokens;
        const yTickSize = isMobile ? Math.max(15, fs.ticks) : fs.ticks + 3;
        chart.data.labels = dataObj.labels;
        chart.data.datasets[0].data = dataObj.data;
        chart.data.datasets[0].backgroundColor = dataObj.colors;
        chart.options.plugins.title.text = titleText;
        chart.options.plugins.title.color = textColor;
        chart.options.plugins.title.font.size = fs.title;
        if (chart.options.plugins.horizontalBarValues) {
            chart.options.plugins.horizontalBarValues.insideColor = '#ffffff';
            chart.options.plugins.horizontalBarValues.outsideColor = textColor;
            chart.options.plugins.horizontalBarValues.fontSize = Math.max(14, fs.ticks);
        }
        chart.options.plugins.tooltip.titleFont.size = fs.tooltipTitle;
        chart.options.plugins.tooltip.bodyFont.size = fs.tooltipBody;
        chart.options.scales.x.title.color = axisTitleColor;
        chart.options.scales.x.title.font.size = fs.axisTitle;
        chart.options.scales.x.ticks.color = tickColor;
        chart.options.scales.x.ticks.font.size = fs.ticks;
        chart.options.scales.x.grid.color = borderColor;
        chart.options.scales.y.ticks.color = textColor;
        chart.options.scales.y.ticks.font = { family: this.FONT_FAMILY, size: yTickSize, weight: '700' };
    },

    updateDonutChart(chart, dataObj, titleText, tokens) {
        if (!chart) return;
        const { textColor, cardBg, fontSizes: fs, isMobile } = tokens;
        chart.data.labels = dataObj.labels;
        chart.data.datasets[0].data = dataObj.data;
        chart.data.datasets[0].backgroundColor = dataObj.colors;
        chart.data.datasets[0].borderColor = cardBg;
        chart.options.plugins.title.text = titleText;
        chart.options.plugins.title.color = textColor;
        chart.options.plugins.title.font.size = fs.title;
        chart.options.plugins.legend.labels.color = textColor;
        chart.options.plugins.legend.labels.font = { family: this.FONT_FAMILY, size: fs.legend, weight: '600' };
        chart.options.plugins.legend.labels.boxWidth = isMobile ? 14 : 22;
        chart.options.plugins.tooltip.titleFont.size = fs.tooltipTitle;
        chart.options.plugins.tooltip.bodyFont.size = fs.tooltipBody;
    },

    buildAgeBins(entries, currentYearNum, omitEmpty = false) {
        const ageBins = { 'Pre-1970': 0 };
        for (let y = 1970; y <= currentYearNum; y += 5) {
            ageBins[`${y}-${y + 4}`] = 0;
        }
        entries.forEach(({ master }) => {
            const yearInt = parseInt(master.openingYear, 10);
            if (isNaN(yearInt)) return;
            if (yearInt < 1970) {
                ageBins['Pre-1970']++;
            } else {
                const binStart = Math.floor(yearInt / 5) * 5;
                const label = `${binStart}-${binStart + 4}`;
                ageBins[label] = (ageBins[label] || 0) + 1;
            }
        });
        let binEntries = Object.entries(ageBins);
        if (omitEmpty) {
            const nonEmpty = binEntries.filter(([, count]) => count > 0);
            if (nonEmpty.length > 0) binEntries = nonEmpty;
        }
        const labels = binEntries.map(([lbl]) => lbl);
        const data = binEntries.map(([, count]) => count);
        const numBins = labels.length;
        const colors = labels.map((_, i) => {
            const factor = numBins > 1 ? (i / (numBins - 1)) : 1.0;
            const hue = Math.round(228 - (58 * factor));
            const saturation = Math.round(40 + (18 * factor));
            const lightness = Math.round(48 + (10 * factor));
            return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
        });
        return { labels, data, colors };
    },

    updateAll() {
        if (GeneralStats.instance) GeneralStats.update();
        if (TopRankedStats.newCreditsInstance) TopRankedStats.update();
        if (Chart.instance) Chart.update();
        if (OverTimeChart.instance) OverTimeChart.update();
    }
};

const GeneralStats = {
    instance: null,
    newCreditsInstance: null,
    scoreDistributionInstance: null,
    mfrBreakdownInstance: null,
    newMfrBreakdownInstance: null,
    parkBreakdownInstance: null,
    newParkBreakdownInstance: null,
    catBreakdownInstance: null,
    newCatBreakdownInstance: null,
    continentBreakdownInstance: null,
    statusBreakdownInstance: null,
    ageDistributionInstance: null,
    ratingAgeCorrInstance: null,
    pieColors: ChartManager.DONUT_PALETTE,

    initialize() {
        const tokens = ChartManager.getThemeTokens();
        const { textColor, axisTitleColor, tickColor, borderColor, fontSizes: fs } = tokens;

        const ctxTotal = Utils.getElement('generalStatsChart').getContext('2d');
        this.instance = new window.ChartJS(ctxTotal, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Total Credits',
                    data: [],
                    borderWidth: 3.5,
                    tension: 0.35,
                    fill: 'start',
                    backgroundColor: ChartManager.createAreaGradient('rgba(95, 168, 211, 0.30)', 'rgba(59, 126, 161, 0.02)'),
                    pointRadius: 8,
                    pointHoverRadius: 11,
                    pointBorderWidth: 2.5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Total Credits Over Time', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor },
                    tooltip: { ...ChartManager.TOOLTIP_STYLE, titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle }, bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody }, callbacks: { label: (context) => `Credits: ${context.parsed.y}` } }
                },
                scales: {
                    y: { beginAtZero: false, grid: { color: borderColor }, title: { display: true, text: 'Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } },
                    x: { grid: { display: false }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' }, color: tickColor } }
                }
            }
        });

        const ctxNew = Utils.getElement('generalNewCreditsChart').getContext('2d');
        this.newCreditsInstance = new window.ChartJS(ctxNew, {
            type: 'bar',
            data: { labels: [], datasets: [{ label: 'New Credits', data: [], borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 }, borderSkipped: false }] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'New Credits Per Year', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor },
                    tooltip: { ...ChartManager.TOOLTIP_STYLE, titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle }, bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody }, callbacks: { label: (context) => `New Credits: ${context.parsed.y}` } }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: borderColor }, title: { display: true, text: 'New Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { precision: 0, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } },
                    x: { grid: { display: false }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' }, color: tickColor } }
                }
            }
        });

        const ctxScoreDist = Utils.getElement('scoreDistributionChart').getContext('2d');
        this.scoreDistributionInstance = new window.ChartJS(ctxScoreDist, {
            type: 'bar',
            data: {
                labels: [],
                datasets: [{
                    label: 'Credits',
                    data: [],
                    backgroundColor: [],
                    borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 0, bottomRight: 0 },
                    borderSkipped: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Credit Score Distribution', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor },
                    tooltip: {
                        ...ChartManager.TOOLTIP_STYLE,
                        titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle },
                        bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody },
                        callbacks: {
                            title: (items) => items.length ? `Rating Bin: ${items[0].label}` : '',
                            label: (context) => {
                                const count = context.parsed.y || 0;
                                const total = (context.dataset.data || []).reduce((a, b) => a + b, 0);
                                const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
                                return `Credits: ${count} (${pct}%)`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: borderColor },
                        title: { display: true, text: 'Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor },
                        ticks: { precision: 0, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor }
                    },
                    x: {
                        grid: { display: false },
                        title: { display: true, text: 'Rating', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor },
                        ticks: { autoSkip: false, maxRotation: 45, minRotation: 45, font: { family: ChartManager.FONT_FAMILY, size: Math.max(11, fs.ticks - 4), weight: '600' }, color: tickColor }
                    }
                }
            }
        });

        this._otherDetails = { mfr: [], newMfr: [], park: [], newPark: [], cat: [], newCat: [] };

        this.mfrBreakdownInstance = new window.ChartJS(
            Utils.getElement('manufacturerBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('Manufacturer Breakdown', this._otherDetails, 'mfr', tokens)
        );
        this.newMfrBreakdownInstance = new window.ChartJS(
            Utils.getElement('newCreditManufacturerBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('New Credit Manufacturer Breakdown', this._otherDetails, 'newMfr', tokens)
        );
        this.parkBreakdownInstance = new window.ChartJS(
            Utils.getElement('parkBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('Park Breakdown', this._otherDetails, 'park', tokens)
        );
        this.newParkBreakdownInstance = new window.ChartJS(
            Utils.getElement('newCreditParkBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('New Credit Park Breakdown', this._otherDetails, 'newPark', tokens)
        );
        this.catBreakdownInstance = new window.ChartJS(
            Utils.getElement('categoryBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('Category Breakdown', this._otherDetails, 'cat', tokens)
        );
        this.newCatBreakdownInstance = new window.ChartJS(
            Utils.getElement('newCreditCategoryBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('New Credit Category Breakdown', this._otherDetails, 'newCat', tokens)
        );

        this.continentBreakdownInstance = new window.ChartJS(
            Utils.getElement('continentBreakdownChart').getContext('2d'),
            ChartManager.createDonutConfig('Continent Breakdown', tokens)
        );
        this.statusBreakdownInstance = new window.ChartJS(
            Utils.getElement('statusBreakdownChart').getContext('2d'),
            ChartManager.createDonutConfig('Status Breakdown', tokens)
        );

        this.ageDistributionInstance = new window.ChartJS(Utils.getElement('ageDistributionChart').getContext('2d'), {
            type: 'bar',
            data: { labels: [], datasets: [{ label: 'Credits', data: [], borderRadius: 6 }] },
            options: {
                indexAxis: 'y',
                responsive: true, maintainAspectRatio: false, aspectRatio: 16 / 9,
                plugins: { legend: { display: false }, title: { display: true, text: 'Coaster Age Distribution', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor }, tooltip: { ...ChartManager.TOOLTIP_STYLE, titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle }, bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody }, callbacks: { label: (context) => `Credits: ${context.parsed.x}` } } },
                scales: { x: { beginAtZero: true, grid: { color: borderColor }, title: { display: true, text: 'Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { precision: 0, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } }, y: { grid: { display: false }, ticks: { autoSkip: false, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' }, color: tickColor } } }
            }
        });

        this.ratingAgeCorrInstance = new window.ChartJS(Utils.getElement('ratingAgeCorrChart').getContext('2d'), {
            type: 'scatter',
            data: { datasets: [{ label: 'Credits', data: [], pointRadius: 7, pointHoverRadius: 10, pointBorderWidth: 1.5 }] },
            options: {
                responsive: true, maintainAspectRatio: false, aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Rating vs. Age Correlation', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor },
                    tooltip: {
                        ...ChartManager.TOOLTIP_STYLE,
                        titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle },
                        bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody },
                        callbacks: { label: (context) => { const p = context.raw; return `${p.name}: Rating ${p.y.toFixed(2)} (Year ${p.rawYear})`; } }
                    }
                },
                scales: {
                    y: { min: 1, max: 10, grid: { color: borderColor }, title: { display: true, text: 'Rating', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } },
                    x: {
                        type: 'logarithmic',
                        grid: { color: borderColor },
                        title: { display: true, text: 'Opening Year (Expanded Recent History)', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor },
                        min: 1,
                        max: 130,
                        reverse: true,
                        afterBuildTicks: function(axis) {
                            const currentYear = new Date().getFullYear();
                            const baseYear = currentYear + 1;
                            const targetYears = [1900, 1920, 1940, 1960, 1970, 1980, 1990, 2000, 2010, 2020, currentYear - 1, currentYear];
                            axis.ticks = targetYears.map(year => ({ value: baseYear - year }));
                        },
                        ticks: {
                            autoSkip: true,
                            maxRotation: 45,
                            minRotation: 45,
                            font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' },
                            color: tickColor,
                            callback: function(value) {
                                const baseYear = new Date().getFullYear() + 1;
                                return (baseYear - value).toString();
                            }
                        }
                    }
                }
            }
        });

        this.update();
    },

    update() {
        if (!this.instance || !this.newCreditsInstance || !this.mfrBreakdownInstance) return;

        const validYears = Object.keys(userProfile)
            .filter(k => /^logs_\d{4}$/.test(k))
            .map(k => parseInt(k.replace('logs_', ''), 10))
            .filter(y => y <= parseInt(currentYearStr, 10))
            .sort((a, b) => a - b);
        const labels = validYears.map(y => y.toString());
        const totalData = validYears.map(y => Object.keys(userProfile[`logs_${y}`] || {}).length);
        const newData = validYears.map(y => Object.values(userProfile[`logs_${y}`] || {}).filter(log => log.newCredit).length);

        const tokens = ChartManager.getThemeTokens();
        const { primary: color, accent: accentColor, textColor, axisTitleColor, tickColor, borderColor, cardBg, fontSizes: fs } = tokens;

        this.instance.data.labels = labels;
        this.instance.data.datasets[0].data = totalData;
        this.instance.data.datasets[0].borderColor = ChartManager.SERIES_PRIMARY;
        this.instance.data.datasets[0].fill = 'start';
        this.instance.data.datasets[0].backgroundColor = ChartManager.createAreaGradient('rgba(95, 168, 211, 0.30)', 'rgba(59, 126, 161, 0.02)');
        this.instance.data.datasets[0].pointBackgroundColor = ChartManager.SERIES_ACCENT;
        this.instance.data.datasets[0].pointBorderColor = cardBg;

        this.newCreditsInstance.data.labels = labels;
        this.newCreditsInstance.data.datasets[0].data = newData;
        this.newCreditsInstance.data.datasets[0].backgroundColor = labels.map((_, i) => ChartManager.BAR_YEAR_PALETTE[i % ChartManager.BAR_YEAR_PALETTE.length]);

        const currentLogs = userProfile[`logs_${currentYearStr}`] || {};
        const mfrCounts = {}, newMfrCounts = {};
        const parkCounts = {}, newParkCounts = {};
        const catCounts = {}, newCatCounts = {};
        const continentCounts = {}, statusCounts = {};
        const scoreBinCounts = {};
        let minScoreStep = Infinity;
        let maxScoreStep = -Infinity;
        const activeEntries = [];
        const scatterData = [];

        const currentYearNum = new Date().getFullYear();
        const baseYear = currentYearNum + 1;

        Object.entries(currentLogs).forEach(([id, log]) => {
            const master = masterCoasters[id];
            if (!master) return;
            activeEntries.push({ id, master, log });

            const mfr = ChartManager.abbreviateMfr(master.manufacturer);
            const park = ChartManager.abbreviatePark(master.park);
            const cat = Utils.normalizeCategory(master.category) || 'Other';
            const continent = Utils.getParkContinent(master.park) || 'Unknown';
            const status = master.status || 'Unknown';

            mfrCounts[mfr] = (mfrCounts[mfr] || 0) + 1;
            parkCounts[park] = (parkCounts[park] || 0) + 1;
            catCounts[cat] = (catCounts[cat] || 0) + 1;
            continentCounts[continent] = (continentCounts[continent] || 0) + 1;
            statusCounts[status] = (statusCounts[status] || 0) + 1;

            if (log.newCredit) {
                newMfrCounts[mfr] = (newMfrCounts[mfr] || 0) + 1;
                newParkCounts[park] = (newParkCounts[park] || 0) + 1;
                newCatCounts[cat] = (newCatCounts[cat] || 0) + 1;
            }

            if (log.rating > 0) {
                const step = Math.floor((log.rating + 1e-9) * 4);
                scoreBinCounts[step] = (scoreBinCounts[step] || 0) + 1;
                if (step < minScoreStep) minScoreStep = step;
                if (step > maxScoreStep) maxScoreStep = step;
            }

            const yearInt = parseInt(master.openingYear, 10);
            if (!isNaN(yearInt) && log.rating > 0) {
                const transformedX = Math.max(1, baseYear - yearInt);
                scatterData.push({ x: transformedX, y: log.rating, name: master.name, rawYear: yearInt });
            }
        });

        const scoreLabels = [];
        const scoreData = [];
        const scoreColors = [];
        if (minScoreStep <= maxScoreStep) {
            for (let step = minScoreStep; step <= maxScoreStep; step++) {
                const binVal = step / 4;
                scoreLabels.push(Number.isInteger(binVal) ? String(binVal) : binVal.toFixed(2).replace(/0$/, ''));
                scoreData.push(scoreBinCounts[step] || 0);
                scoreColors.push(Utils.getRatingColor(binVal));
            }
        }
        if (this.scoreDistributionInstance) {
            this.scoreDistributionInstance.data.labels = scoreLabels;
            this.scoreDistributionInstance.data.datasets[0].data = scoreData;
            this.scoreDistributionInstance.data.datasets[0].backgroundColor = scoreColors;
            this.scoreDistributionInstance.options.plugins.title.text = `Credit Score Distribution (As of ${currentYearStr})`;
        }

        ChartManager.updateBreakdownBarChart(
            this.mfrBreakdownInstance,
            ChartManager.processBreakdownBarData(mfrCounts, 8, this._otherDetails, 'mfr', false),
            `Manufacturer Breakdown (As of ${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.newMfrBreakdownInstance,
            ChartManager.processBreakdownBarData(newMfrCounts, 8, this._otherDetails, 'newMfr', false),
            `New Credit Manufacturer Breakdown (${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.parkBreakdownInstance,
            ChartManager.processBreakdownBarData(parkCounts, 8, this._otherDetails, 'park', false),
            `Park Breakdown (As of ${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.newParkBreakdownInstance,
            ChartManager.processBreakdownBarData(newParkCounts, 8, this._otherDetails, 'newPark', false),
            `New Credit Park Breakdown (${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.catBreakdownInstance,
            ChartManager.processBreakdownBarData(catCounts, 8, this._otherDetails, 'cat', true),
            `Category Breakdown (As of ${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.newCatBreakdownInstance,
            ChartManager.processBreakdownBarData(newCatCounts, 8, this._otherDetails, 'newCat', true),
            `New Credit Category Breakdown (${currentYearStr})`,
            tokens
        );

        ChartManager.updateDonutChart(
            this.continentBreakdownInstance,
            ChartManager.processDonutBreakdownData(continentCounts),
            `Continent Breakdown (As of ${currentYearStr})`,
            tokens
        );
        ChartManager.updateDonutChart(
            this.statusBreakdownInstance,
            ChartManager.processDonutBreakdownData(statusCounts, ChartManager.STATUS_COLORS),
            `Status Breakdown (As of ${currentYearStr})`,
            tokens
        );

        const ageResult = ChartManager.buildAgeBins(activeEntries, currentYearNum);
        this.ageDistributionInstance.data.labels = ageResult.labels;
        this.ageDistributionInstance.data.datasets[0].data = ageResult.data;
        this.ageDistributionInstance.data.datasets[0].backgroundColor = ageResult.colors;
        this.ageDistributionInstance.data.datasets[0].borderRadius = 6;
        this.ageDistributionInstance.options.plugins.title.text = `Coaster Age Distribution As Of ${currentYearStr}`;

        this.ratingAgeCorrInstance.data.datasets[0].data = scatterData;
        this.ratingAgeCorrInstance.data.datasets[0].backgroundColor = 'rgba(95, 168, 211, 0.78)';
        this.ratingAgeCorrInstance.data.datasets[0].borderColor = '#c9e4f5';
        this.ratingAgeCorrInstance.data.datasets[0].pointHoverBackgroundColor = '#8ecae6';
        this.ratingAgeCorrInstance.data.datasets[0].pointHoverBorderColor = '#ffffff';
        this.ratingAgeCorrInstance.options.plugins.title.text = `Rating vs. Age Correlation As Of ${currentYearStr}`;

        [this.instance, this.newCreditsInstance, this.scoreDistributionInstance, this.ageDistributionInstance, this.ratingAgeCorrInstance].filter(Boolean).forEach(chart => {
            chart.options.plugins.title.color = textColor;
            if (chart.options.plugins?.title?.font) chart.options.plugins.title.font.size = fs.title;
            if (chart.options.plugins?.tooltip?.titleFont) chart.options.plugins.tooltip.titleFont.size = fs.tooltipTitle;
            if (chart.options.plugins?.tooltip?.bodyFont) chart.options.plugins.tooltip.bodyFont.size = fs.tooltipBody;
            if (chart.options.scales?.y?.title) {
                chart.options.scales.y.title.color = axisTitleColor;
                if (chart.options.scales.y.title.font) chart.options.scales.y.title.font.size = fs.axisTitle;
            }
            if (chart.options.scales?.y?.ticks) {
                chart.options.scales.y.ticks.color = tickColor;
                if (chart.options.scales.y.ticks.font) chart.options.scales.y.ticks.font.size = fs.ticks;
            }
            if (chart.options.scales?.y?.grid && chart.options.scales.y.grid.display !== false) {
                chart.options.scales.y.grid.color = borderColor;
            }
            if (chart.options.scales?.x?.title) {
                chart.options.scales.x.title.color = axisTitleColor;
                if (chart.options.scales.x.title.font) chart.options.scales.x.title.font.size = fs.axisTitle;
            }
            if (chart.options.scales?.x?.ticks) {
                chart.options.scales.x.ticks.color = tickColor;
                if (chart.options.scales.x.ticks.font) chart.options.scales.x.ticks.font.size = fs.ticks;
            }
            if (chart.options.scales?.x?.grid && chart.options.scales.x.grid.display !== false) {
                chart.options.scales.x.grid.color = borderColor;
            }
        });

        if (this.scoreDistributionInstance) {
            this.scoreDistributionInstance.options.scales.x.ticks.autoSkip = tokens.isMobile;
            this.scoreDistributionInstance.options.scales.x.ticks.font.size = tokens.isMobile ? 11 : Math.max(12, fs.ticks - 4);
        }

        [
            this.instance,
            this.newCreditsInstance,
            this.scoreDistributionInstance,
            this.mfrBreakdownInstance,
            this.newMfrBreakdownInstance,
            this.parkBreakdownInstance,
            this.newParkBreakdownInstance,
            this.catBreakdownInstance,
            this.newCatBreakdownInstance,
            this.continentBreakdownInstance,
            this.statusBreakdownInstance,
            this.ageDistributionInstance,
            this.ratingAgeCorrInstance
        ].forEach(ch => ch && ch.update());
    }
};

const TopRankedStats = {
    tier: 50,
    newCreditsInstance: null,
    mfrBreakdownInstance: null,
    catBreakdownInstance: null,
    continentBreakdownInstance: null,
    statusBreakdownInstance: null,
    ageDistributionInstance: null,
    _otherDetails: { mfr: [], cat: [] },
    _newCreditsByYear: [],

    initialize() {
        const tokens = ChartManager.getThemeTokens();
        const { textColor, axisTitleColor, tickColor, borderColor, fontSizes: fs } = tokens;

        this._otherDetails = { mfr: [], cat: [] };
        this._newCreditsByYear = [];

        this.newCreditsInstance = new window.ChartJS(Utils.getElement('topNewCreditsChart').getContext('2d'), {
            type: 'bar',
            data: {
                labels: [],
                datasets: [{
                    label: 'New Credits',
                    data: [],
                    borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
                    borderSkipped: false
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: 'Top 50 New Credits Per Year', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor },
                    tooltip: {
                        ...ChartManager.TOOLTIP_STYLE,
                        titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle },
                        bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody },
                        callbacks: {
                            label: (context) => {
                                const val = context.parsed.y || 0;
                                const rides = this._newCreditsByYear[context.dataIndex] || [];
                                if (rides.length === 0) return `New Credits: ${val}`;
                                const lines = [`New Credits: ${val}`];
                                rides.slice(0, 12).forEach(r => lines.push(`  • #${r.rank} ${r.name}`));
                                if (rides.length > 12) lines.push(`  • +${rides.length - 12} more`);
                                return lines;
                            }
                        }
                    }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: borderColor }, title: { display: true, text: 'New Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { precision: 0, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } },
                    x: { grid: { display: false }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' }, color: tickColor } }
                }
            }
        });

        this.mfrBreakdownInstance = new window.ChartJS(
            Utils.getElement('topManufacturerBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('Top 50 Manufacturer Breakdown', this._otherDetails, 'mfr', tokens)
        );
        this.catBreakdownInstance = new window.ChartJS(
            Utils.getElement('topCategoryBreakdownChart').getContext('2d'),
            ChartManager.createBreakdownBarConfig('Top 50 Category Breakdown', this._otherDetails, 'cat', tokens)
        );
        this.continentBreakdownInstance = new window.ChartJS(
            Utils.getElement('topContinentBreakdownChart').getContext('2d'),
            ChartManager.createDonutConfig('Top 50 Continent Breakdown', tokens)
        );
        this.statusBreakdownInstance = new window.ChartJS(
            Utils.getElement('topStatusBreakdownChart').getContext('2d'),
            ChartManager.createDonutConfig('Top 50 Status Breakdown', tokens)
        );

        this.ageDistributionInstance = new window.ChartJS(Utils.getElement('topAgeDistributionChart').getContext('2d'), {
            type: 'bar',
            data: { labels: [], datasets: [{ label: 'Credits', data: [], borderRadius: 6 }] },
            options: {
                indexAxis: 'y',
                responsive: true, maintainAspectRatio: false, aspectRatio: 16 / 9,
                plugins: { legend: { display: false }, title: { display: true, text: 'Top 50 Coaster Age Distribution', font: { family: ChartManager.FONT_FAMILY, size: fs.title, weight: 'bold' }, color: textColor }, tooltip: { ...ChartManager.TOOLTIP_STYLE, titleFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipTitle }, bodyFont: { family: ChartManager.FONT_FAMILY, size: fs.tooltipBody }, callbacks: { label: (context) => `Credits: ${context.parsed.x}` } } },
                scales: { x: { beginAtZero: true, grid: { color: borderColor }, title: { display: true, text: 'Credits', font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' }, color: axisTitleColor }, ticks: { precision: 0, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' }, color: tickColor } }, y: { grid: { display: false }, ticks: { autoSkip: false, font: { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '600' }, color: tickColor } } }
            }
        });

        this.update();
    },

    setTier(tier) {
        this.tier = tier === 100 ? 100 : 50;
        this.update();
        if (typeof window._syncChartAspect === 'function') window._syncChartAspect();
    },

    update() {
        if (!this.newCreditsInstance || !this.mfrBreakdownInstance) return;

        const tier = this.tier;
        const tokens = ChartManager.getThemeTokens();
        const { textColor, axisTitleColor, tickColor, borderColor, fontSizes: fs } = tokens;

        const currentLogs = userProfile[`logs_${currentYearStr}`] || {};
        const topEntries = [];
        const topRankById = {};

        Object.entries(currentLogs).forEach(([id, log]) => {
            const master = masterCoasters[id];
            if (!master || !log) return;
            if (log.ranking > 0 && log.ranking <= tier) {
                topEntries.push({ id, master, log });
                topRankById[id] = log.ranking;
            }
        });

        const validYears = Object.keys(userProfile)
            .filter(k => /^logs_\d{4}$/.test(k))
            .map(k => parseInt(k.replace('logs_', ''), 10))
            .filter(y => y <= parseInt(currentYearStr, 10))
            .sort((a, b) => a - b);

        const yearLabels = validYears.map(y => y.toString());
        this._newCreditsByYear = [];
        const newCountsByYear = validYears.map(y => {
            const yLogs = userProfile[`logs_${y}`] || {};
            const hits = [];
            topEntries.forEach(({ id, master }) => {
                if (yLogs[id] && yLogs[id].newCredit) {
                    hits.push({ name: master.name, rank: topRankById[id] });
                }
            });
            hits.sort((a, b) => a.rank - b.rank);
            this._newCreditsByYear.push(hits);
            return hits.length;
        });

        this.newCreditsInstance.data.labels = yearLabels;
        this.newCreditsInstance.data.datasets[0].data = newCountsByYear;
        this.newCreditsInstance.data.datasets[0].backgroundColor = yearLabels.map((_, i) => ChartManager.BAR_YEAR_PALETTE[i % ChartManager.BAR_YEAR_PALETTE.length]);
        this.newCreditsInstance.options.plugins.title.text = `Top ${tier} New Credits Per Year (As of ${currentYearStr})`;

        const mfrCounts = {}, catCounts = {}, continentCounts = {}, statusCounts = {};
        topEntries.forEach(({ master }) => {
            const mfr = ChartManager.abbreviateMfr(master.manufacturer);
            const cat = Utils.normalizeCategory(master.category) || 'Other';
            const continent = Utils.getParkContinent(master.park) || 'Unknown';
            const status = master.status || 'Unknown';

            mfrCounts[mfr] = (mfrCounts[mfr] || 0) + 1;
            catCounts[cat] = (catCounts[cat] || 0) + 1;
            continentCounts[continent] = (continentCounts[continent] || 0) + 1;
            statusCounts[status] = (statusCounts[status] || 0) + 1;
        });

        ChartManager.updateBreakdownBarChart(
            this.mfrBreakdownInstance,
            ChartManager.processBreakdownBarData(mfrCounts, 8, this._otherDetails, 'mfr', false),
            `Top ${tier} Manufacturer Breakdown (${currentYearStr})`,
            tokens
        );
        ChartManager.updateBreakdownBarChart(
            this.catBreakdownInstance,
            ChartManager.processBreakdownBarData(catCounts, 8, this._otherDetails, 'cat', true),
            `Top ${tier} Category Breakdown (${currentYearStr})`,
            tokens
        );
        ChartManager.updateDonutChart(
            this.continentBreakdownInstance,
            ChartManager.processDonutBreakdownData(continentCounts),
            `Top ${tier} Continent Breakdown (${currentYearStr})`,
            tokens
        );
        ChartManager.updateDonutChart(
            this.statusBreakdownInstance,
            ChartManager.processDonutBreakdownData(statusCounts, ChartManager.STATUS_COLORS),
            `Top ${tier} Status Breakdown (${currentYearStr})`,
            tokens
        );

        const ageResult = ChartManager.buildAgeBins(topEntries, new Date().getFullYear(), true);
        this.ageDistributionInstance.data.labels = ageResult.labels;
        this.ageDistributionInstance.data.datasets[0].data = ageResult.data;
        this.ageDistributionInstance.data.datasets[0].backgroundColor = ageResult.colors;
        this.ageDistributionInstance.data.datasets[0].borderRadius = 6;
        this.ageDistributionInstance.options.plugins.title.text = `Top ${tier} Coaster Age Distribution As Of ${currentYearStr}`;

        [this.newCreditsInstance, this.ageDistributionInstance].forEach(chart => {
            chart.options.plugins.title.color = textColor;
            if (chart.options.plugins?.title?.font) chart.options.plugins.title.font.size = fs.title;
            if (chart.options.plugins?.tooltip?.titleFont) chart.options.plugins.tooltip.titleFont.size = fs.tooltipTitle;
            if (chart.options.plugins?.tooltip?.bodyFont) chart.options.plugins.tooltip.bodyFont.size = fs.tooltipBody;
            if (chart.options.scales?.y?.title) {
                chart.options.scales.y.title.color = axisTitleColor;
                if (chart.options.scales.y.title.font) chart.options.scales.y.title.font.size = fs.axisTitle;
            }
            if (chart.options.scales?.y?.ticks) {
                chart.options.scales.y.ticks.color = tickColor;
                if (chart.options.scales.y.ticks.font) chart.options.scales.y.ticks.font.size = fs.ticks;
            }
            if (chart.options.scales?.y?.grid && chart.options.scales.y.grid.display !== false) {
                chart.options.scales.y.grid.color = borderColor;
            }
            if (chart.options.scales?.x?.title) {
                chart.options.scales.x.title.color = axisTitleColor;
                if (chart.options.scales.x.title.font) chart.options.scales.x.title.font.size = fs.axisTitle;
            }
            if (chart.options.scales?.x?.ticks) {
                chart.options.scales.x.ticks.color = tickColor;
                if (chart.options.scales.x.ticks.font) chart.options.scales.x.ticks.font.size = fs.ticks;
            }
            if (chart.options.scales?.x?.grid && chart.options.scales.x.grid.display !== false) {
                chart.options.scales.x.grid.color = borderColor;
            }
        });

        [
            this.newCreditsInstance,
            this.mfrBreakdownInstance,
            this.catBreakdownInstance,
            this.continentBreakdownInstance,
            this.statusBreakdownInstance,
            this.ageDistributionInstance
        ].forEach(ch => ch && ch.update());
    }
};

const Chart = {
    instance: null,
    mode: 'rating',
    useWeightedRanking: false,

    initialize() {
        const ctx = Utils.getElement('ratingsChart').getContext('2d');
        const { textColor, tickColor, borderColor } = ChartManager.getThemeTokens();

        // Both Rating and Ranking Comparison charts use bar graphs
        this.instance = new window.ChartJS(ctx, {
            type: 'bar',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true, maintainAspectRatio: false, aspectRatio: 16 / 9,
                plugins: {
                    legend: { display: false },
                    title: { display: true, text: '', font: { family: ChartManager.FONT_FAMILY, size: window.innerWidth <= 768 ? 22 : 26, weight: 'bold' }, color: textColor },
                    subtitle: { display: false, text: '', font: { family: ChartManager.FONT_FAMILY, size: 15, style: 'italic', weight: '500' }, color: tickColor, padding: { bottom: 10 } },
                    tooltip: {
                        ...ChartManager.TOOLTIP_STYLE,
                        titleFont: { family: ChartManager.FONT_FAMILY, size: 18 },
                        bodyFont: { family: ChartManager.FONT_FAMILY, size: 16 },
                        callbacks: {
                            label: (context) => {
                                const defunctTag = context.dataset._isDefunct?.[context.dataIndex] ? ' (Defunct)' : '';
                                if (this.mode === 'rating') {
                                    return `Rating: ${Number(context.parsed.y).toFixed(2)}${defunctTag}`;
                                }
                                const rawVal = Array.isArray(context.raw) ? context.raw[1] : context.parsed.y;
                                const labelPrefix = this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking';
                                return `${labelPrefix}: #${this.useWeightedRanking ? Number(rawVal).toFixed(2) : rawVal}${defunctTag}`;
                            }
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 45, minRotation: 45, color: tickColor, font: { family: ChartManager.FONT_FAMILY, size: 15, weight: '600' } } },
                    y: { grid: { color: borderColor }, ticks: { color: tickColor, font: { family: ChartManager.FONT_FAMILY, size: 15, weight: '500' } } }
                }
            }
        });
        this.update();
    },

    setMode(mode) {
        this.mode = mode;
        const wrap = Utils.getElement('statsWeightedWrap');
        if (mode === 'ranking') {
            wrap.style.display = '';
        } else {
            wrap.style.display = 'none';
            this.useWeightedRanking = false;
            Utils.getElement('statsWeightedCheck').checked = false;
        }
        if (this.instance) {
            this.instance.destroy();
            this.initialize();
        }
    },

    update() {
        if (!this.instance) return;

        const continent = Utils.getElement('statsContinent')?.value || '';
        const park = Utils.getElement('statsPark').value;
        const mfr = Utils.getElement('statsManufacturer').value;
        const cat = Utils.getElement('statsCategory').value;
        const type = Utils.getElement('statsType').value;
        const status = Utils.getElement('statsStatus').value;
        const limit = AppState.chartLimit;

        const currentLogs = userProfile[`logs_${currentYearStr}`] || {};
        let candidates = [];

        Object.keys(currentLogs).forEach(id => {
            const master = masterCoasters[id];
            const log = currentLogs[id];
            if (!master) return;

            if (continent && Utils.getParkContinent(master.park) !== continent) return;
            if (park && master.park !== park) return;
            if (mfr && master.manufacturer !== mfr) return;
            if (cat && master.category !== cat) return;
            if (type && master.type !== type) return;
            if (status && master.status !== status) return;

            const isDefunct = master.status === 'Defunct';
            if (this.mode === 'rating' && log.rating > 0) {
                candidates.push({ name: master.name, val: log.rating, rating: log.rating, isDefunct });
            } else if (this.mode === 'ranking' && log.ranking > 0) {
                let val = log.ranking;
                if (this.useWeightedRanking) {
                    const yearTotal = Object.keys(currentLogs).length;
                    const currentTotal = getBaselineTotal();
                    const multiplier = yearTotal > 0 ? (currentTotal / yearTotal) : 1;
                    val = val * multiplier;
                }
                candidates.push({ name: master.name, val: val, rating: log.rating || 0, isDefunct });
            }
        });

        candidates.sort((a, b) => this.mode === 'rating' ? b.val - a.val : a.val - b.val);
        candidates = candidates.slice(0, limit);

        const { textColor, axisTitleColor, tickColor, borderColor } = ChartManager.getThemeTokens();

        const dataPoints = candidates.map(c => this.mode === 'rating' ? c.val : Math.round(c.val * 100) / 100);
        const maxRank = (this.mode === 'ranking' && dataPoints.length) ? Math.max(...dataPoints) : 10;
        const rankingYMax = Math.max(Math.ceil(maxRank * 1.18), maxRank + 2);

        const barData = this.mode === 'rating'
            ? dataPoints
            : dataPoints.map(v => [rankingYMax, v]);

        const barColors = candidates.map(c =>
            c.rating > 0 ? Utils.getRatingColor(c.rating) : '#64748b'
        );

        const isDefunctFlags = candidates.map(c => Boolean(c.isDefunct));
        const hasDefunct = isDefunctFlags.some(Boolean);
        const barFills = barColors.map((clr, idx) =>
            isDefunctFlags[idx] ? ChartManager.createDefunctBarPattern(clr, false) : clr
        );

        const isMobile = window.innerWidth <= 768;
        this.instance.data.labels = candidates.map(c => isMobile ? Utils.wrapLabel(c.name, 13) : Utils.wrapLabel(c.name, 20));
        this.instance.data.datasets = [{
            type: 'bar',
            data: barData,
            backgroundColor: barFills,
            _baseColors: barColors,
            _isDefunct: isDefunctFlags,
            borderColor: 'transparent',
            borderWidth: 0,
            borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
            borderSkipped: false
        }];

        const fs = Utils.getChartFontSizes();
        this.instance.options.plugins.title.text = Utils.buildFilterTitle(limit, 'statsStatus', 'statsPark', 'statsManufacturer', 'statsCategory', 'statsType', candidates.length, 'statsContinent');
        if (!this.instance.options.plugins.subtitle) this.instance.options.plugins.subtitle = {};
        this.instance.options.plugins.subtitle.display = hasDefunct;
        this.instance.options.plugins.subtitle.text = hasDefunct ? 'Diagonal-striped bars indicate defunct credits' : '';
        this.instance.options.plugins.subtitle.color = tickColor;
        this.instance.options.plugins.subtitle.font = { family: ChartManager.FONT_FAMILY, size: Math.max(13, fs.ticks - 4), style: 'italic', weight: '500' };
        this.instance.options.plugins.title.color = textColor;
        this.instance.options.plugins.title.font.size = fs.title;
        this.instance.options.plugins.tooltip.titleFont.size = fs.tooltipTitle;
        this.instance.options.plugins.tooltip.bodyFont.size = fs.tooltipBody;

        this.instance.options.scales.x.ticks = {
            ...this.instance.options.scales.x.ticks,
            autoSkip: false,
            maxRotation: 45,
            minRotation: 45,
            color: tickColor,
            font: { family: ChartManager.FONT_FAMILY, size: fs.xTicksBar, weight: '600' }
        };

        this.instance.options.scales.y.grid.color = borderColor;
        this.instance.options.scales.y.ticks.color = tickColor;
        this.instance.options.scales.y.ticks.font = { family: ChartManager.FONT_FAMILY, size: fs.ticks, weight: '500' };
        if (this.mode === 'rating') {
            this.instance.options.scales.y.title = { display: true, text: 'Rating', color: axisTitleColor, font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' } };
            this.instance.options.scales.y.min = 1;
            this.instance.options.scales.y.max = 10;
            this.instance.options.scales.y.reverse = false;
            this.instance.options.scales.y.ticks.callback = function(value) {
                return value;
            };
        } else {
            this.instance.options.scales.y.title = { display: true, text: this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking', color: axisTitleColor, font: { family: ChartManager.FONT_FAMILY, size: fs.axisTitle, weight: 'bold' } };
            this.instance.options.scales.y.min = 0;
            this.instance.options.scales.y.max = rankingYMax;
            this.instance.options.scales.y.reverse = true;
            const isWeighted = this.useWeightedRanking;
            this.instance.options.scales.y.ticks.callback = function(value) {
                if (isWeighted) return value >= 1 ? '#' + Number(value.toFixed(1)) : '';
                return (Number.isInteger(value) && value >= 1) ? '#' + value : '';
            };
        }

        this.instance.update();
    }
};

const OverTimeChart = {
    instance: null,
    mode: 'rating',
    sourceMode: 'filters',
    selectedRideId: null,
    useWeightedRanking: false,
    otLimit: 5,
    _colorOverrides: {},

    colors: ChartManager.PALETTE,

    initialize() {
        const ctx = Utils.getElement('overTimeChart').getContext('2d');
        const { textColor, axisTitleColor, tickColor, borderColor } = ChartManager.getThemeTokens();

        this.instance = new window.ChartJS(ctx, {
            type: 'line',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true, maintainAspectRatio: false, aspectRatio: 16 / 9,
                plugins: {
                    legend: {
                        display: false, position: 'right', align: 'center',
                        labels: { font: { family: ChartManager.FONT_FAMILY, size: 14 }, color: textColor, boxWidth: 14, boxHeight: 14, padding: 12, usePointStyle: true, pointStyle: 'circle', pointStyleWidth: 12, maxWidth: 140 }
                    },
                    title: { display: true, text: 'Average Rating Over Time', font: { family: ChartManager.FONT_FAMILY, size: window.innerWidth <= 768 ? 22 : 26, weight: 'bold' }, color: textColor },
                    subtitle: { display: false, text: '', font: { family: ChartManager.FONT_FAMILY, size: 15, style: 'italic', weight: '500' }, color: tickColor, padding: { bottom: 10 } },
                    tooltip: {
                        ...ChartManager.TOOLTIP_STYLE,
                        titleFont: { family: ChartManager.FONT_FAMILY, size: 18 }, bodyFont: { family: ChartManager.FONT_FAMILY, size: 16 },
                        callbacks: {
                            label: (context) => {
                                const ds    = context.dataset;
                                const val   = ds._originalData ? ds._originalData[context.dataIndex] : context.parsed.y;
                                const label = ds.label;
                                if (val === null || val === undefined) return '';
                                if (this.sourceMode === 'filters') {
                                    const defunctTag = ds._isDefunct ? ' (Defunct)' : '';
                                    return this.mode === 'rating' ? `${label}${defunctTag}: ${val.toFixed(2)}` : `${label}${defunctTag}: #${this.useWeightedRanking ? val.toFixed(2) : val}`;
                                } else if (this.selectedRideId !== null) {
                                    return this.mode === 'rating' ? `Rating: ${val.toFixed(2)}` : `${this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking'}: #${this.useWeightedRanking ? val.toFixed(2) : val}`;
                                } else {
                                    return this.mode === 'rating' ? `Avg Rating: ${val.toFixed(2)}` : `${this.useWeightedRanking ? 'Avg Weighted Ranking' : 'Avg Ranking'}: #${val.toFixed(1)}`;
                                }
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: false, min: 1, max: 10, reverse: false, grid: { color: borderColor },
                        afterBuildTicks: function(axis) {
                            if (axis.options.reverse && axis.ticks.length && !axis.ticks.some(t => t.value === 1)) {
                                axis.ticks.push({ value: 1 });
                                axis.ticks.sort((a, b) => a.value - b.value);
                            }
                        },
                        title: { display: true, text: 'Rating', font: { family: ChartManager.FONT_FAMILY, size: window.innerWidth <= 768 ? 18 : 22, weight: 'bold' }, color: axisTitleColor },
                        ticks: { font: { family: ChartManager.FONT_FAMILY, size: window.innerWidth <= 768 ? 15 : 18, weight: '500' }, color: tickColor }
                    },
                    x: { grid: { color: borderColor }, ticks: { font: { family: ChartManager.FONT_FAMILY, size: window.innerWidth <= 768 ? 15 : 18, weight: '600' }, color: tickColor } }
                }
            }
        });
        this.update();
    },

    getValidYears() {
        return Object.keys(userProfile)
            .filter(k => /^logs_\d{4}$/.test(k))
            .map(k => k.replace('logs_', ''))
            .filter(y => parseInt(y, 10) <= parseInt(currentYearStr, 10))
            .sort();
    },

    getYearlyAverages() {
        const years = this.getValidYears();
        const currentTotal = getBaselineTotal();

        return years.map(year => {
            const logs = userProfile[`logs_${year}`] || {};
            const yearTotal = Object.keys(logs).length;
            let sumRating = 0, countRating = 0;
            let sumRanking = 0, countRanking = 0;
            let sumWR = 0, countWR = 0;

            Object.values(logs).forEach(log => {
                const r = log.rating;
                const k = log.ranking;
                if (r > 0) { sumRating += r; countRating++; }
                if (k > 0) {
                    sumRanking += k; countRanking++;
                    const multiplier = yearTotal > 0 ? (currentTotal / yearTotal) : 1;
                    sumWR += (k * multiplier); countWR++;
                }
            });

            return {
                year,
                avgRating  : countRating ? sumRating / countRating : null,
                avgRanking : countRanking ? sumRanking / countRanking : null,
                avgWeightedRanking : countWR ? sumWR / countWR : null
            };
        });
    },

    getRideDataById(id) {
        const years = this.getValidYears();
        const currentTotal = getBaselineTotal();

        return years.map(year => {
            const logs = userProfile[`logs_${year}`] || {};
            const log = logs[id];
            if (!log) return { year, rating: null, ranking: null, weightedRanking: null };

            const r = log.rating;
            const k = log.ranking;
            const yearTotal = Object.keys(logs).length;
            const multiplier = yearTotal > 0 ? (currentTotal / yearTotal) : 1;

            return {
                year,
                rating: r > 0 ? r : null,
                ranking: k > 0 ? k : null,
                weightedRanking: k > 0 ? (k * multiplier) : null
            };
        });
    },

    getFilteredTopRides() {
        const continent = Utils.getElement('otContinent')?.value || '';
        const park   = Utils.getElement('otPark').value;
        const mfr    = Utils.getElement('otManufacturer').value;
        const cat    = Utils.getElement('otCategory').value;
        const type   = Utils.getElement('otType').value;
        const status = Utils.getElement('otStatus').value;

        const logs = userProfile[`logs_${currentYearStr}`] || {};
        let candidates = [];

        Object.keys(logs).forEach(id => {
            const master = masterCoasters[id];
            const log = logs[id];
            if (!master) return;

            if (continent && Utils.getParkContinent(master.park) !== continent) return;
            if (park   && master.park !== park) return;
            if (mfr    && master.manufacturer !== mfr) return;
            if (cat    && master.category !== cat) return;
            if (type   && master.type !== type) return;
            if (status && master.status !== status) return;

            if (this.mode === 'rating'  && log.rating > 0) candidates.push({ id, rating: log.rating, ranking: log.ranking });
            if (this.mode === 'ranking' && log.ranking > 0) candidates.push({ id, rating: log.rating, ranking: log.ranking });
        });

        candidates.sort((a, b) => this.mode === 'rating' ? b.rating - a.rating : a.ranking - b.ranking);
        return candidates.slice(0, this.otLimit).map(c => c.id);
    },

    selectRide(id) {
        this.selectedRideId = id;
        Utils.getElement('otRideSearch').value = masterCoasters[id].name;
        Utils.getElement('otRideClear').style.display = 'inline-flex';
        Utils.getElement('otRideDropdown').style.display = 'none';
        this.update();
    },

    clearRide() {
        this.selectedRideId = null;
        Utils.getElement('otRideSearch').value = '';
        Utils.getElement('otRideClear').style.display = 'none';
        this.update();
    },

    setMode(mode) {
        this.mode = mode;
        const wrap = Utils.getElement('otWeightedWrap');
        if (mode === 'ranking') {
            wrap.style.display = '';
        } else {
            wrap.style.display = 'none';
            this.useWeightedRanking = false;
            Utils.getElement('otWeightedCheck').checked = false;
        }
        this.update();
    },

    setSource(src) {
        this.sourceMode = src;
        if (src === 'filters') {
            this.selectedRideId = null;
            Utils.getElement('otRideSearch').value = '';
            Utils.getElement('otRideClear').style.display = 'none';
        }
        Utils.getElement('otRidePanel').style.display     = (src === 'ride')    ? 'block' : 'none';
        Utils.getElement('otFiltersPanel').style.display   = (src === 'filters') ? 'block' : 'none';
        this.update();
    },

    computeRatingYAxis(values) {
        const valid = values.filter(v => v !== null && v !== undefined && !isNaN(v));
        if (valid.length === 0) return { min: 1, max: 10, stepSize: 1 };

        const rawMin = Math.min(...valid);
        const rawMax = Math.max(...valid);

        const yMax = Math.min(10, Math.max(2, Math.ceil(rawMax - 1e-9)));

        const rawSpan = Math.max(0.25, yMax - rawMin);
        let stepSize = 0.25;
        if (rawSpan > 4.5) stepSize = 1;
        else if (rawSpan > 2.0) stepSize = 0.5;
        else stepSize = 0.25;

        let yMin = Math.floor((rawMin - 1e-9) / stepSize) * stepSize;
        if (rawMin - yMin < stepSize * 0.25 && yMin - stepSize >= 1) {
            yMin -= stepSize;
        }
        yMin = Math.max(1, Math.round(yMin * 100) / 100);
        if (yMin >= yMax) yMin = Math.max(1, yMax - stepSize);

        if ((yMax - yMin) / stepSize > 10) {
            stepSize = stepSize === 0.25 ? 0.5 : 1;
            yMin = Math.max(1, Math.floor((rawMin - 1e-9) / stepSize) * stepSize);
        }

        return { min: yMin, max: yMax, stepSize };
    },

    update() {
        if (!this.instance) return;

        const { primary, accent, textColor, axisTitleColor, tickColor, borderColor, cardBg } = ChartManager.getThemeTokens();
        const years = this.getValidYears();
        const opts  = this.instance.options;
        const yOpts = opts.scales.y;

        const fs = Utils.getChartFontSizes();
        const applyYAxis = (label, min, max, reverse, beginAtZero, stepSize = null) => {
            yOpts.title.text  = label;
            if (min !== null) { yOpts.min = min; } else { delete yOpts.min; }
            if (max !== null) { yOpts.max = max; } else { delete yOpts.max; }
            yOpts.reverse     = reverse;
            yOpts.beginAtZero = beginAtZero;
            yOpts.title.color = axisTitleColor;
            yOpts.title.font.size = fs.axisTitle;
            yOpts.ticks.color = tickColor;
            yOpts.ticks.font.size = fs.ticks;
            if (stepSize !== null) {
                yOpts.ticks.stepSize = stepSize;
                yOpts.ticks.autoSkip = false;
            } else {
                delete yOpts.ticks.stepSize;
                delete yOpts.ticks.autoSkip;
            }
            yOpts.grid.color  = borderColor;
            opts.scales.x.ticks.color = tickColor;
            opts.scales.x.ticks.font.size = fs.ticks;
            opts.scales.x.grid.color  = borderColor;
            opts.plugins.title.color  = textColor;
            opts.plugins.title.font.size = fs.title;
            opts.plugins.tooltip.titleFont.size = fs.tooltipTitle;
            opts.plugins.tooltip.bodyFont.size = fs.tooltipBody;
        };

        const formatRatingTick = (value) => {
            const rounded = Math.round(value * 100) / 100;
            if (Number.isInteger(rounded)) return String(rounded);
            return rounded.toFixed(2);
        };

        if (this.sourceMode === 'filters') {
            const topIndices = this.getFilteredTopRides();

            this.instance.data.labels = years;
            this.instance.data.datasets = topIndices.map((id, i) => {
                const rideData = this.getRideDataById(id);
                const color = this._colorOverrides[id] || this.colors[i % this.colors.length];
                const master = masterCoasters[id] || { name: 'Unknown' };
                const isDefunct = master.status === 'Defunct';
                return {
                    label: master.name,
                    _baseIdx: id,
                    _isDefunct: isDefunct,
                    data: this.mode === 'rating' ? rideData.map(d => d.rating) : (this.useWeightedRanking ? rideData.map(d => d.weightedRanking) : rideData.map(d => d.ranking)),
                    _originalData: this.mode === 'rating' ? rideData.map(d => d.rating) : (this.useWeightedRanking ? rideData.map(d => d.weightedRanking) : rideData.map(d => d.ranking)),
                    borderColor: color,
                    borderDash: isDefunct ? [10, 6] : [],
                    pointBackgroundColor: isDefunct ? cardBg : color,
                    pointBorderColor: isDefunct ? color : cardBg,
                    pointBorderWidth: isDefunct ? 3.5 : 2,
                    borderWidth: 3.5,
                    tension: 0.3,
                    fill: false,
                    pointRadius: 8,
                    pointHoverRadius: 11,
                    spanGaps: true,
                    clip: 16
                };
            });

            const datasets = this.instance.data.datasets;
            const STAGGER_NORMAL = 0.02;
            const STAGGER_TIGHT = 0.01;
            for (let yi = 0; yi < years.length; yi++) {
                const groups = {};
                datasets.forEach((ds, di) => {
                    const v = ds.data[yi];
                    if (v === null || v === undefined) return;
                    const key = String(v);
                    if (!groups[key]) groups[key] = [];
                    groups[key].push(di);
                });
                Object.values(groups).forEach(indices => {
                    if (indices.length < 2) return;
                    const stagger = indices.length > 3 ? STAGGER_TIGHT : STAGGER_NORMAL;
                    const mid = (indices.length - 1) / 2;
                    indices.forEach((di, pos) => {
                        let staggeredVal = datasets[di]._originalData[yi] + (pos - mid) * stagger;
                        if (this.mode === 'rating') staggeredVal = Math.min(10, Math.max(1, staggeredVal));
                        datasets[di].data[yi] = staggeredVal;
                    });
                });
            }

            const hasDefunctSeries = this.instance.data.datasets.some(ds => ds._isDefunct);
            opts.plugins.legend.display = false;
            opts.plugins.legend.labels.color = textColor;
            opts.plugins.title.text = Utils.buildFilterTitle(this.otLimit, 'otStatus', 'otPark', 'otManufacturer', 'otCategory', 'otType', topIndices.length, 'otContinent');
            if (!opts.plugins.subtitle) opts.plugins.subtitle = {};
            opts.plugins.subtitle.display = hasDefunctSeries;
            opts.plugins.subtitle.text = hasDefunctSeries ? 'Dashed lines & hollow rings indicate defunct credits' : '';
            opts.plugins.subtitle.color = tickColor;
            opts.plugins.subtitle.font = { family: ChartManager.FONT_FAMILY, size: Math.max(13, fs.ticks - 4), style: 'italic', weight: '500' };

            if (this.mode === 'rating') {
                const allRatings = this.instance.data.datasets.flatMap(ds => ds._originalData || ds.data);
                const yBounds = this.computeRatingYAxis(allRatings);
                applyYAxis('Rating', yBounds.min, yBounds.max, false, false, yBounds.stepSize);
            } else {
                const axisLabel = this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking';
                const allRankings = this.instance.data.datasets.flatMap(ds => ds.data).filter(v => v !== null);
                const maxRank     = allRankings.length ? Math.max(...allRankings) : 20;
                applyYAxis(axisLabel, 0.5, Math.max(Math.ceil(maxRank * 1.25), 10), true, false);
            }

            const isWeightedF = this.useWeightedRanking;
            yOpts.ticks.callback = function(value, index, ticks) {
                if (yOpts.reverse) {
                    if (index === 0 || index === ticks.length - 1) return null;
                    if (isWeightedF) return value >= 1 ? '#' + Number(value.toFixed(1)) : '';
                    return (Number.isInteger(value) && value >= 1) ? '#' + value : '';
                }
                return formatRatingTick(value);
            };

        } else {
            const isRide = this.selectedRideId !== null;
            const data   = isRide ? this.getRideDataById(this.selectedRideId) : this.getYearlyAverages();

            let values, color, title;
            if (this.mode === 'rating') {
                values = isRide
                    ? data.map(d => d.rating !== null ? Math.round(d.rating * 100) / 100 : null)
                    : data.map(d => d.avgRating !== null ? Math.round(d.avgRating * 100) / 100 : null);
                color = ChartManager.SERIES_PRIMARY;
                title = isRide ? `${masterCoasters[this.selectedRideId].name} — Rating` : 'Average Rating Over Time';
            } else if (this.useWeightedRanking) {
                values = isRide ? data.map(d => d.weightedRanking !== null ? Math.round(d.weightedRanking * 100) / 100 : null) : data.map(d => d.avgWeightedRanking !== null ? Math.round(d.avgWeightedRanking * 100) / 100 : null);
                color = ChartManager.SERIES_ACCENT;
                title = isRide ? `${masterCoasters[this.selectedRideId].name} — Weighted Ranking` : 'Average Weighted Ranking Over Time';
            } else {
                values = isRide ? data.map(d => d.ranking !== null ? d.ranking : null) : data.map(d => d.avgRanking !== null ? Math.round(d.avgRanking * 10) / 10 : null);
                color = ChartManager.SERIES_ACCENT;
                title = isRide ? `${masterCoasters[this.selectedRideId].name} — Ranking` : 'Average Ranking Over Time';
            }

            this.instance.data.labels = data.map(d => d.year);
            this.instance.data.datasets = [{
                label: this.mode === 'rating' ? (isRide ? 'Rating' : 'Average Rating') : (isRide ? (this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking') : (this.useWeightedRanking ? 'Average Weighted Ranking' : 'Average Ranking')),
                data: values,
                borderColor: color,
                backgroundColor: ChartManager.createAreaGradient('rgba(95, 168, 211, 0.28)', 'rgba(59, 126, 161, 0.02)'),
                pointBackgroundColor: ChartManager.SERIES_ACCENT,
                pointBorderColor: cardBg,
                pointBorderWidth: 2.5,
                borderWidth: 3.5,
                tension: 0.35,
                fill: 'start',
                pointRadius: 8.5,
                pointHoverRadius: 11.5,
                spanGaps: isRide,
                clip: 16
            }];

            opts.plugins.legend.display = false;
            opts.plugins.title.text = title;
            if (opts.plugins.subtitle) opts.plugins.subtitle.display = false;

            if (this.mode === 'rating') {
                const yBounds = this.computeRatingYAxis(values);
                applyYAxis('Rating', yBounds.min, yBounds.max, false, false, yBounds.stepSize);
            } else {
                const axisLabel = this.useWeightedRanking ? 'Weighted Ranking' : 'Ranking';
                const allRankings = this.instance.data.datasets.flatMap(ds => ds.data).filter(v => v !== null);
                const maxRank     = allRankings.length ? Math.max(...allRankings) : 20;
                applyYAxis(axisLabel, 0.5, Math.max(Math.ceil(maxRank * 1.25), 10), true, false);
            }

            const isWeighted = this.useWeightedRanking;
            yOpts.ticks.callback = function(value) {
                if (yOpts.reverse) {
                    if (isWeighted) return value >= 1 ? '#' + Number(value.toFixed(1)) : '';
                    return (Number.isInteger(value) && value >= 1) ? '#' + value : '';
                }
                return formatRatingTick(value);
            };
        }
        this.renderLegend();
        this.instance.update();
    },

    _palette: ['#ef4444','#f97316','#f59e0b','#eab308','#84cc16','#22c55e','#10b981','#14b8a6','#06b6d4','#0ea5e9','#3b82f6','#6366f1','#8b5cf6','#a855f7','#d946ef','#ec4899','#dc2626','#ea580c','#d97706','#ca8a04','#65a30d','#16a34a','#059669','#0d9488','#0891b2','#0284c7','#2563eb','#4f46e5','#7c3aed','#9333ea','#c026d3','#db2777','#991b1b','#9a3412','#92400e','#854d0e','#3f6212','#166534','#065f46','#115e59','#155e75','#075985','#1e40af','#3730a3','#5b21b6','#6b21a8','#86198f','#9d174d','#fca5a5','#fdba74','#fcd34d','#fde047','#bef264','#86efac','#6ee7b7','#5eead4','#67e8f9','#7dd3fc','#93c5fd','#a5b4fc','#c4b5fd','#d8b4fe','#f0abfc','#f9a8d4'],

    renderLegend() {
        const container = document.getElementById('otLegend');
        if (!container || !this.instance) return;
        if (this.sourceMode !== 'filters' || this.instance.data.datasets.length === 0) {
            container.innerHTML = ''; return;
        }
        container.innerHTML = this.instance.data.datasets.map((ds, i) => {
            const color = ds.borderColor;
            const full = ds.label;
            const short = full.length > 15 ? full.slice(0, 15) + '...' : full;
            const isDefunct = Boolean(ds._isDefunct);
            const swatchClass = isDefunct ? 'ot-legend-swatch is-defunct' : 'ot-legend-swatch';
            const swatchStyle = isDefunct
                ? 'border-color:' + color + ';background-color:transparent;'
                : 'background-color:' + color + ';';
            const titleText = isDefunct ? full + ' (Defunct)' : full;
            return '<div class="ot-legend-item" title="' + Utils.escapeHtml(titleText) + '">'
                + '<span class="' + swatchClass + '" data-ds-index="' + i + '" style="' + swatchStyle + '"></span>'
                + '<span class="ot-legend-label">' + Utils.escapeHtml(short) + '</span></div>';
        }).join('');
        container.querySelectorAll('.ot-legend-swatch').forEach(swatch => {
            swatch.addEventListener('click', (e) => { e.stopPropagation(); this._openColorPicker(swatch, parseInt(swatch.dataset.dsIndex)); });
        });
    },

    _openColorPicker(swatch, dsIndex) {
        const existing = document.querySelector('.ot-color-picker');
        if (existing) existing.remove();
        const picker = document.createElement('div');
        picker.className = 'ot-color-picker';
        picker.innerHTML = this._palette.map(c => '<div class="ot-color-picker-cell" data-color="' + c + '" style="background-color:' + c + ';"></div>').join('');
        document.body.appendChild(picker);
        const swatchRect = swatch.getBoundingClientRect();
        const pickerW = picker.offsetWidth; const pickerH = picker.offsetHeight;
        let left = swatchRect.left + swatchRect.width / 2 - pickerW / 2; let top = swatchRect.bottom + 6;
        if (left < 4) left = 4;
        if (left + pickerW > window.innerWidth - 4) left = window.innerWidth - pickerW - 4;
        if (top + pickerH > window.innerHeight - 4) top = swatchRect.top - pickerH - 6;
        picker.style.left = left + 'px'; picker.style.top = top + 'px'; picker.style.position = 'fixed';
        picker.querySelectorAll('.ot-color-picker-cell').forEach(cell => {
            cell.addEventListener('click', (e) => {
                e.stopPropagation();
                const color = cell.dataset.color;
                this._applyColor(dsIndex, color);
                if (swatch.classList.contains('is-defunct')) {
                    swatch.style.borderColor = color;
                    swatch.style.backgroundColor = 'transparent';
                } else {
                    swatch.style.backgroundColor = color;
                }
                picker.remove();
            });
        });
        const dismiss = (e) => { if (!picker.contains(e.target)) { picker.remove(); document.removeEventListener('click', dismiss, true); } };
        setTimeout(() => document.addEventListener('click', dismiss, true), 0);
    },

    _applyColor(dsIndex, color) {
        const ds = this.instance.data.datasets[dsIndex];
        if (!ds) return;
        if (ds._baseIdx !== undefined) this._colorOverrides[ds._baseIdx] = color;
        const { cardBg } = ChartManager.getThemeTokens();
        ds.borderColor = color;
        if (ds._isDefunct) {
            ds.pointBackgroundColor = cardBg;
            ds.pointBorderColor = color;
        } else {
            ds.pointBackgroundColor = Array.isArray(ds.pointBackgroundColor) ? ds.pointBackgroundColor.map(() => color) : color;
            ds.pointBorderColor = Array.isArray(ds.pointBorderColor) ? ds.pointBorderColor.map(() => cardBg) : cardBg;
        }
        this.instance.update();
    }
};

(function setupChartResize() {
    const BP = 768;
    function ratio() { return window.innerWidth <= BP ? 3 / 4 : 16 / 9; }

    function syncCartesian(chart, r) {
        if (!chart) return;
        const p = chart.canvas.parentElement;
        p.style.minWidth = '0';
        p.style.height = '';
        p.style.aspectRatio = '';
        chart.options.aspectRatio = r;
        chart.resize();
    }

    function syncDonut(chart, isMobile) {
        if (!chart) return;
        const p = chart.canvas.parentElement;
        p.style.paddingBottom = '';
        p.style.aspectRatio = isMobile ? 'auto' : '1 / 1';
        p.style.height = isMobile ? '440px' : '660px';
        p.style.maxWidth = '100%';
        p.style.margin = '0 auto';
        p.style.minWidth = '0';
        chart.options.aspectRatio = null;
        chart.options.maintainAspectRatio = false;
        chart.options.plugins.legend.position = isMobile ? 'bottom' : 'right';
        if (chart.options.plugins.legend.labels) {
            chart.options.plugins.legend.labels.boxWidth = isMobile ? 14 : 22;
            const fs = Utils.getChartFontSizes();
            chart.options.plugins.legend.labels.font = {
                family: ChartManager.FONT_FAMILY,
                size: isMobile ? 15 : fs.legend,
                weight: '600'
            };
        }
        chart.options.layout = { padding: isMobile ? 6 : 15 };
        chart.update('none');
    }

    function apply() {
        const r = ratio();
        const isMobile = window.innerWidth <= BP;

        const generalView = document.getElementById('generalStatsView');
        if (generalView && generalView.style.display !== 'none') {
            [
                GeneralStats.instance,
                GeneralStats.newCreditsInstance,
                GeneralStats.scoreDistributionInstance,
                GeneralStats.mfrBreakdownInstance,
                GeneralStats.newMfrBreakdownInstance,
                GeneralStats.parkBreakdownInstance,
                GeneralStats.newParkBreakdownInstance,
                GeneralStats.catBreakdownInstance,
                GeneralStats.newCatBreakdownInstance,
                GeneralStats.ageDistributionInstance,
                GeneralStats.ratingAgeCorrInstance
            ].forEach(c => syncCartesian(c, r));
            [
                GeneralStats.continentBreakdownInstance,
                GeneralStats.statusBreakdownInstance
            ].forEach(c => syncDonut(c, isMobile));
        }

        const topRankedView = document.getElementById('topRankedStatsView');
        if (topRankedView && topRankedView.style.display !== 'none') {
            [
                TopRankedStats.newCreditsInstance,
                TopRankedStats.mfrBreakdownInstance,
                TopRankedStats.catBreakdownInstance,
                TopRankedStats.ageDistributionInstance
            ].forEach(c => syncCartesian(c, r));
            [
                TopRankedStats.continentBreakdownInstance,
                TopRankedStats.statusBreakdownInstance
            ].forEach(c => syncDonut(c, isMobile));
        }

        const specificView = document.getElementById('specificStatsView');
        if (specificView && specificView.style.display !== 'none') {
            syncCartesian(Chart.instance, r);
            syncCartesian(OverTimeChart.instance, r);
        }
    }

    let prev = window.innerWidth <= BP;
    window.addEventListener('resize', () => {
        const cur = window.innerWidth <= BP;
        if (cur !== prev) {
            prev = cur;
            apply();
            ChartManager.updateAll();
        }
        Stats.autoFitStatBoxes();
    });
    window._syncChartAspect = apply;
})();

Object.assign(window, { ChartManager, GeneralStats, TopRankedStats, Chart, OverTimeChart, horizontalBarValuePlugin });
export { ChartManager, GeneralStats, TopRankedStats, Chart, OverTimeChart, horizontalBarValuePlugin };
