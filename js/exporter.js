import { AppState, Utils, DOM } from './state.js';
import { ChartManager, GeneralStats, TopRankedStats, Chart, OverTimeChart, horizontalBarValuePlugin } from './charts.js';

// js/exporter.js — White-Background High-Readability Offscreen Canvas PNG & ZIP Export Pipeline
// Renders every chart at a fixed 1600x900 logical layout @ 2x DPR (3200x1800 output)
// so exports are crisp, readable, and 100% identical on both mobile and desktop.

const EXPORT_THEME = {
    canvasBg: '#ffffff',
    titleColor: '#0f172a',
    subtitleColor: '#475569',
    axisTitleColor: '#0f172a',
    tickColor: '#1e293b',
    axisBorderColor: '#64748b',
    gridColor: 'rgba(100, 116, 139, 0.34)',
    dividerColor: '#cbd5e1',
    legendText: '#0f172a',
    donutStroke: '#ffffff',
    linePrimary: '#3b7ea1',
    areaTop: 'rgba(59, 126, 161, 0.24)',
    areaBottom: 'rgba(59, 126, 161, 0.02)',
    scatterFill: 'rgba(59, 126, 161, 0.78)',
    scatterBorder: '#265873'
};

function safeExtractChartStyles(chartInstance) {
    if (!chartInstance) return {};
    return {
        titleColor: chartInstance.options.plugins?.title?.color,
        yTitleColor: chartInstance.options.scales?.y?.title?.color,
        yTicksColor: chartInstance.options.scales?.y?.ticks?.color,
        yGridColor: chartInstance.options.scales?.y?.grid?.color,
        xTicksColor: chartInstance.options.scales?.x?.ticks?.color,
        xGridColor: chartInstance.options.scales?.x?.grid?.color,
        xTitleColor: chartInstance.options.scales?.x?.title?.color,
        legendColor: chartInstance.options.plugins?.legend?.labels?.color,
        titleSize: chartInstance.options.plugins?.title?.font?.size,
        yTitleSize: chartInstance.options.scales?.y?.title?.font?.size,
        yTicksSize: chartInstance.options.scales?.y?.ticks?.font?.size,
        xTicksSize: chartInstance.options.scales?.x?.ticks?.font?.size,
        xTitleSize: chartInstance.options.scales?.x?.title?.font?.size
    };
}

function restoreChartStyles(chartInstance, orig) {
    if (!chartInstance || !orig) return;
    if (chartInstance.options.plugins?.title) {
        chartInstance.options.plugins.title.color = orig.titleColor;
        if (chartInstance.options.plugins.title.font) chartInstance.options.plugins.title.font.size = orig.titleSize;
    }
}

function layoutOverTimeLegendRows(ctx, items, maxWidth) {
    const dotDiameter = 32;
    const dotGap = 18;
    const minItemGap = 72;
    const maxItemGap = 148;

    const measured = items.map(item => {
        const raw = String(item.label || '');
        const displayLabel = raw.length > 40 ? raw.slice(0, 39) + '…' : raw;
        const textWidth = ctx.measureText(displayLabel).width;
        return {
            ...item,
            displayLabel,
            width: dotDiameter + dotGap + textWidth
        };
    });

    const greedyRows = [];
    let current = [];
    let curW = 0;
    measured.forEach(item => {
        const addW = current.length === 0 ? item.width : minItemGap + item.width;
        if (current.length > 0 && curW + addW > maxWidth) {
            greedyRows.push(current);
            current = [item];
            curW = item.width;
        } else {
            current.push(item);
            curW += addW;
        }
    });
    if (current.length > 0) greedyRows.push(current);

    let chosenRows = greedyRows;
    const numRows = greedyRows.length;
    if (numRows > 1) {
        const balanced = [];
        const baseSize = Math.floor(measured.length / numRows);
        const remainder = measured.length % numRows;
        let offset = 0;
        let allFit = true;

        for (let r = 0; r < numRows; r++) {
            const count = baseSize + (r < remainder ? 1 : 0);
            const slice = measured.slice(offset, offset + count);
            offset += count;
            const minWidth = slice.reduce((acc, it) => acc + it.width, 0) + Math.max(0, slice.length - 1) * minItemGap;
            if (minWidth > maxWidth) {
                allFit = false;
                break;
            }
            balanced.push(slice);
        }
        if (allFit) chosenRows = balanced;
    }

    const targetSpan = maxWidth * 0.90;
    const rows = chosenRows.map(rowItems => {
        const contentW = rowItems.reduce((acc, it) => acc + it.width, 0);
        let gap = minItemGap;
        if (rowItems.length > 1) {
            const idealGap = (targetSpan - contentW) / (rowItems.length - 1);
            gap = Math.max(minItemGap, Math.min(maxItemGap, idealGap));
            const maxAllowedGap = (maxWidth - contentW) / (rowItems.length - 1);
            gap = Math.min(gap, maxAllowedGap);
        }
        const totalWidth = contentW + Math.max(0, rowItems.length - 1) * gap;
        return { items: rowItems, width: totalWidth, gap };
    });

    return { rows, dotDiameter, dotGap };
}

async function renderChartToOffscreenCanvas(chartInstance, isOverTime = false) {
    if (!chartInstance) return null;

    if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch (_) {}
    }

    const logicalWidth = 1600;
    const logicalHeight = 900;
    const scale = 2;
    const chartPxW = logicalWidth * scale;
    const chartPxH = logicalHeight * scale;
    const padX = 80;
    const padTop = 64;
    const padBottom = 64;

    const offscreenChartCanvas = document.createElement('canvas');
    offscreenChartCanvas.width = logicalWidth;
    offscreenChartCanvas.height = logicalHeight;
    offscreenChartCanvas.style.width = `${logicalWidth}px`;
    offscreenChartCanvas.style.height = `${logicalHeight}px`;

    const chartType = chartInstance.config.type;
    const srcOpts = chartInstance.options || {};
    const isDonut = chartType === 'doughnut';
    const isScatter = chartType === 'scatter';
    const isComparisonBar = chartInstance === Chart.instance;
    const isScoreDist = chartInstance === GeneralStats.scoreDistributionInstance;
    const isHorizontalBar = chartType === 'bar' && srcOpts.indexAxis === 'y';
    const hasHorizBarValues = Boolean(srcOpts.plugins?.horizontalBarValues?.display);

    let clonedLabels = chartInstance.data.labels ? [...chartInstance.data.labels] : [];
    if (isComparisonBar) {
        clonedLabels = clonedLabels.map(lbl => {
            const flat = Array.isArray(lbl) ? lbl.join(' ') : String(lbl);
            return Utils.wrapLabel(flat, 20);
        });
    } else if (isHorizontalBar) {
        // Normalize Y labels for export parity across mobile & desktop
        clonedLabels = clonedLabels.map(lbl => {
            const flat = Array.isArray(lbl) ? lbl.join(' ') : String(lbl);
            return hasHorizBarValues ? Utils.wrapLabel(flat, 24) : flat;
        });
    }

    const clonedDatasets = chartInstance.data.datasets.map(ds => {
        const isLineDs = ds.type === 'line' || chartType === 'line';
        const isAreaLine = isLineDs && Boolean(ds.fill);
        const clonedPoints = Array.isArray(ds.data)
            ? ds.data.map(v => Array.isArray(v) ? [...v] : (v && typeof v === 'object' ? { ...v } : v))
            : ds.data;

        if (isDonut) {
            return {
                ...ds,
                data: clonedPoints,
                backgroundColor: Array.isArray(ds.backgroundColor) ? [...ds.backgroundColor] : ds.backgroundColor,
                borderColor: EXPORT_THEME.donutStroke,
                borderWidth: 3
            };
        }

        if (isScatter) {
            return {
                ...ds,
                data: clonedPoints,
                backgroundColor: EXPORT_THEME.scatterFill,
                borderColor: EXPORT_THEME.scatterBorder,
                pointRadius: 8.5,
                pointBorderWidth: 1.8
            };
        }

        if (isComparisonBar && Array.isArray(ds._baseColors) && Array.isArray(ds._isDefunct)) {
            const exportFills = ds._baseColors.map((clr, idx) =>
                ds._isDefunct[idx] ? ChartManager.createDefunctBarPattern(clr, true) : clr
            );
            return {
                ...ds,
                data: clonedPoints,
                backgroundColor: exportFills,
                borderColor: 'transparent',
                borderWidth: 0
            };
        }

        if (isAreaLine) {
            return {
                ...ds,
                data: clonedPoints,
                borderColor: EXPORT_THEME.linePrimary,
                backgroundColor: ChartManager.createAreaGradient(EXPORT_THEME.areaTop, EXPORT_THEME.areaBottom),
                pointBackgroundColor: EXPORT_THEME.linePrimary,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2.5,
                borderWidth: 4.2,
                pointRadius: Math.max(8.5, (ds.pointRadius || 8) * 1.12),
                clip: 16
            };
        }

        if (isLineDs) {
            const isDefunctSeries = Boolean(ds._isDefunct);
            return {
                ...ds,
                data: clonedPoints,
                backgroundColor: Array.isArray(ds.backgroundColor) ? [...ds.backgroundColor] : ds.backgroundColor,
                borderDash: isDefunctSeries ? [12, 7] : [],
                pointBackgroundColor: isDefunctSeries
                    ? '#ffffff'
                    : (Array.isArray(ds.pointBackgroundColor) ? [...ds.pointBackgroundColor] : (ds.pointBackgroundColor || ds.borderColor)),
                pointBorderColor: isDefunctSeries ? ds.borderColor : '#ffffff',
                pointBorderWidth: isDefunctSeries ? 3.8 : 2,
                borderWidth: 4.2,
                pointRadius: Math.max(8.5, (ds.pointRadius || 8) * 1.12),
                clip: 16
            };
        }

        return {
            ...ds,
            data: clonedPoints,
            backgroundColor: Array.isArray(ds.backgroundColor) ? [...ds.backgroundColor] : ds.backgroundColor
        };
    });

    const clonedData = {
        labels: clonedLabels,
        datasets: clonedDatasets
    };

    const hasSubtitle = Boolean(srcOpts.plugins?.subtitle?.display && srcOpts.plugins?.subtitle?.text);

    const exportOptions = {
        responsive: false,
        maintainAspectRatio: false,
        animation: false,
        devicePixelRatio: scale,
        indexAxis: srcOpts.indexAxis,
        cutout: isDonut ? '38%' : undefined,
        layout: isDonut
            ? { padding: { top: 12, right: 24, bottom: 16, left: 24 } }
            : { padding: { top: 14, right: hasHorizBarValues ? 36 : 28, bottom: 12, left: 16 } },
        plugins: {
            legend: {
                display: isDonut,
                position: 'right',
                labels: {
                    color: EXPORT_THEME.legendText,
                    boxWidth: 32,
                    padding: 24,
                    usePointStyle: true,
                    pointStyle: 'circle',
                    font: { family: "'IBM Plex Sans', sans-serif", size: 32, weight: '600' }
                }
            },
            horizontalBarValues: hasHorizBarValues
                ? {
                    display: true,
                    insideColor: '#ffffff',
                    outsideColor: EXPORT_THEME.titleColor,
                    boxFill: 'rgba(11, 14, 20, 0.84)',
                    boxBorder: 'rgba(255, 255, 255, 0.45)',
                    boxBorderWidth: 1.8,
                    boxRadius: 10,
                    fontSize: 25,
                    offset: 12
                }
                : { display: false },
            title: {
                display: Boolean(srcOpts.plugins?.title?.display),
                text: srcOpts.plugins?.title?.text || '',
                color: EXPORT_THEME.titleColor,
                padding: { top: 4, bottom: hasSubtitle ? 8 : 26 },
                font: { family: "'IBM Plex Sans', sans-serif", size: 42, weight: '700' }
            },
            subtitle: {
                display: hasSubtitle,
                text: hasSubtitle ? srcOpts.plugins.subtitle.text : '',
                color: EXPORT_THEME.subtitleColor,
                padding: { top: 0, bottom: 20 },
                font: { family: "'IBM Plex Sans', sans-serif", size: 22, style: 'italic', weight: '600' }
            }
        }
    };

    if (!isDonut && srcOpts.scales) {
        exportOptions.scales = {};
        ['x', 'y'].forEach(axis => {
            const s = srcOpts.scales[axis];
            if (!s) return;

            const isLogX = axis === 'x' && s.type === 'logarithmic';
            const isBreakdownY = hasHorizBarValues && axis === 'y';
            const tickFontSize = (isComparisonBar && axis === 'x')
                ? 20
                : (isScoreDist && axis === 'x')
                    ? 18
                    : isBreakdownY
                        ? 27
                        : (isHorizontalBar && axis === 'y')
                            ? 22
                            : (isLogX ? 22 : 24);
            const tickFontWeight = isBreakdownY ? '700' : '600';
            const showGrid = s.grid ? s.grid.display !== false : true;

            const scaleCfg = {
                border: { color: EXPORT_THEME.axisBorderColor, width: 1.5 },
                grid: {
                    display: showGrid,
                    color: showGrid ? EXPORT_THEME.gridColor : 'transparent',
                    lineWidth: 1
                },
                ticks: {
                    color: isBreakdownY ? EXPORT_THEME.titleColor : EXPORT_THEME.tickColor,
                    padding: isBreakdownY ? 12 : 8,
                    font: { family: "'IBM Plex Sans', sans-serif", size: tickFontSize, weight: tickFontWeight }
                }
            };

            if (s.type !== undefined) scaleCfg.type = s.type;
            if (s.min !== undefined) scaleCfg.min = s.min;
            if (s.max !== undefined) scaleCfg.max = s.max;
            if (s.grace !== undefined) scaleCfg.grace = s.grace;
            if (s.reverse !== undefined) scaleCfg.reverse = s.reverse;
            if (s.beginAtZero !== undefined) scaleCfg.beginAtZero = s.beginAtZero;
            if (typeof s.afterBuildTicks === 'function') scaleCfg.afterBuildTicks = s.afterBuildTicks;

            if (s.title && s.title.display) {
                scaleCfg.title = {
                    display: true,
                    text: s.title.text || '',
                    color: EXPORT_THEME.axisTitleColor,
                    padding: { top: 10, bottom: 10 },
                    font: { family: "'IBM Plex Sans', sans-serif", size: 30, weight: '700' }
                };
            }

            if (s.ticks) {
                if (typeof s.ticks.callback === 'function') scaleCfg.ticks.callback = s.ticks.callback;
                if (s.ticks.stepSize !== undefined) scaleCfg.ticks.stepSize = s.ticks.stepSize;
                if (s.ticks.precision !== undefined) scaleCfg.ticks.precision = s.ticks.precision;
                if (s.ticks.autoSkip !== undefined) scaleCfg.ticks.autoSkip = s.ticks.autoSkip;
                if (s.ticks.maxRotation !== undefined) scaleCfg.ticks.maxRotation = s.ticks.maxRotation;
                if (s.ticks.minRotation !== undefined) scaleCfg.ticks.minRotation = s.ticks.minRotation;
            }

            if ((isComparisonBar || isScoreDist) && axis === 'x') {
                scaleCfg.ticks.autoSkip = false;
                scaleCfg.ticks.maxRotation = 45;
                scaleCfg.ticks.minRotation = 45;
            }

            if (isHorizontalBar && axis === 'y') {
                scaleCfg.ticks.autoSkip = false;
            }

            exportOptions.scales[axis] = scaleCfg;
        });
    }

    const tempChart = new window.ChartJS(offscreenChartCanvas.getContext('2d'), {
        type: chartType,
        plugins: hasHorizBarValues ? [horizontalBarValuePlugin] : [],
        data: clonedData,
        options: exportOptions
    });

    const hasCustomLegend = isOverTime && OverTimeChart.sourceMode === 'filters' && clonedData.datasets.length > 0;
    const legendItems = hasCustomLegend
        ? clonedData.datasets.map(ds => ({
            label: ds.label || '',
            color: ds.borderColor || '#3b7ea1',
            isDefunct: Boolean(ds._isDefunct)
        }))
        : [];

    const legendFont = "600 46px 'IBM Plex Sans', sans-serif";
    const legendRowHeight = 82;
    let legendLayout = null;
    let extraLegendHeight = 0;

    if (hasCustomLegend) {
        const measureCanvas = document.createElement('canvas');
        const mCtx = measureCanvas.getContext('2d');
        mCtx.font = legendFont;
        legendLayout = layoutOverTimeLegendRows(mCtx, legendItems, chartPxW - 40);
        extraLegendHeight = 26 + 64 + (legendLayout.rows.length - 1) * legendRowHeight + 36;
    }

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = chartPxW + padX * 2;
    finalCanvas.height = padTop + chartPxH + extraLegendHeight + padBottom;

    const ctx = finalCanvas.getContext('2d');
    ctx.fillStyle = EXPORT_THEME.canvasBg;
    ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
    ctx.drawImage(offscreenChartCanvas, padX, padTop, chartPxW, chartPxH);

    if (hasCustomLegend && legendLayout) {
        const dividerY = padTop + chartPxH + 26;
        ctx.strokeStyle = EXPORT_THEME.dividerColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padX, dividerY);
        ctx.lineTo(finalCanvas.width - padX, dividerY);
        ctx.stroke();

        const startY = dividerY + 64;
        ctx.font = legendFont;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        const { rows, dotDiameter, dotGap } = legendLayout;
        rows.forEach((row, rIdx) => {
            let x = (finalCanvas.width - row.width) / 2;
            const y = startY + rIdx * legendRowHeight;

            row.items.forEach(item => {
                const cx = x + dotDiameter / 2;
                ctx.beginPath();
                if (item.isDefunct) {
                    ctx.arc(cx, y, dotDiameter / 2 - 2, 0, Math.PI * 2);
                    ctx.fillStyle = '#ffffff';
                    ctx.fill();
                    ctx.strokeStyle = item.color;
                    ctx.lineWidth = 7;
                    ctx.stroke();
                } else {
                    ctx.arc(cx, y, dotDiameter / 2, 0, Math.PI * 2);
                    ctx.fillStyle = item.color;
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }

                ctx.fillStyle = EXPORT_THEME.legendText;
                ctx.fillText(item.displayLabel, x + dotDiameter + dotGap, y);
                x += item.width + row.gap;
            });
        });
    }

    tempChart.destroy();
    return finalCanvas;
}

async function downloadChart(chartInstance, isOverTime = false) {
    if (!chartInstance) return;
    const rawTitle = chartInstance.options.plugins?.title?.text || 'chart';
    const chartTitle = Array.isArray(rawTitle) ? rawTitle.join(' ') : String(rawTitle);
    const filename = chartTitle.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + (isOverTime ? '-over-time' : '') + '.png';

    const exportCanvas = await renderChartToOffscreenCanvas(chartInstance, isOverTime);
    if (!exportCanvas) return;

    const link = document.createElement('a');
    link.download = filename;
    link.href = exportCanvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function simpleDownload(chartInstance, filename) {
    return downloadChart(chartInstance, false);
}

async function _exportChartsZip(chartsToExport, zipFilename) {
    if (typeof JSZip === 'undefined') return;
    const zip = new JSZip();

    for (const target of chartsToExport) {
        if (!target.instance) continue;
        const canvas = await renderChartToOffscreenCanvas(target.instance, false);
        if (!canvas) continue;
        const base64Data = canvas.toDataURL('image/png').split(',')[1];
        zip.file(target.name, base64Data, { base64: true });
    }

    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = zipFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function downloadGeneralChartsZip() {
    const chartsToExport = [
        { instance: GeneralStats.instance, name: 'total-credits-over-time.png' },
        { instance: GeneralStats.newCreditsInstance, name: 'new-credits-per-year.png' },
        { instance: GeneralStats.scoreDistributionInstance, name: 'credit-score-distribution.png' },
        { instance: GeneralStats.mfrBreakdownInstance, name: 'manufacturer-breakdown.png' },
        { instance: GeneralStats.newMfrBreakdownInstance, name: 'new-credit-manufacturer-breakdown.png' },
        { instance: GeneralStats.parkBreakdownInstance, name: 'park-breakdown.png' },
        { instance: GeneralStats.newParkBreakdownInstance, name: 'new-credit-park-breakdown.png' },
        { instance: GeneralStats.catBreakdownInstance, name: 'category-breakdown.png' },
        { instance: GeneralStats.newCatBreakdownInstance, name: 'new-credit-category-breakdown.png' },
        { instance: GeneralStats.continentBreakdownInstance, name: 'continent-breakdown.png' },
        { instance: GeneralStats.statusBreakdownInstance, name: 'status-breakdown.png' },
        { instance: GeneralStats.ageDistributionInstance, name: 'coaster-age-distribution.png' },
        { instance: GeneralStats.ratingAgeCorrInstance, name: 'rating-age-correlation.png' }
    ];
    return _exportChartsZip(chartsToExport, `general-charts-summary-${currentYearStr}.zip`);
}

async function downloadTopRankedChartsZip() {
    const tier = TopRankedStats.tier || 50;
    const chartsToExport = [
        { instance: TopRankedStats.newCreditsInstance, name: `top-${tier}-new-credits-per-year.png` },
        { instance: TopRankedStats.mfrBreakdownInstance, name: `top-${tier}-manufacturer-breakdown.png` },
        { instance: TopRankedStats.catBreakdownInstance, name: `top-${tier}-category-breakdown.png` },
        { instance: TopRankedStats.continentBreakdownInstance, name: `top-${tier}-continent-breakdown.png` },
        { instance: TopRankedStats.statusBreakdownInstance, name: `top-${tier}-status-breakdown.png` },
        { instance: TopRankedStats.ageDistributionInstance, name: `top-${tier}-coaster-age-distribution.png` }
    ];
    return _exportChartsZip(chartsToExport, `top-${tier}-charts-summary-${currentYearStr}.zip`);
}

Object.assign(window, { safeExtractChartStyles, restoreChartStyles, renderChartToOffscreenCanvas, downloadChart, simpleDownload, downloadGeneralChartsZip, downloadTopRankedChartsZip });
export { safeExtractChartStyles, restoreChartStyles, renderChartToOffscreenCanvas, downloadChart, simpleDownload, downloadGeneralChartsZip, downloadTopRankedChartsZip };
