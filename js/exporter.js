import { AppState, Utils, DOM } from './state.js';
import { ChartManager, GeneralStats, Chart, OverTimeChart } from './charts.js';

// js/exporter.js — Electric Midnight Sky-Blue Offscreen Canvas PNG & ZIP Export Pipeline (v2)

const EXPORT_THEME = {
    canvasBg: '#0b0e14',
    cardTop: '#1a2233',
    cardBottom: '#121722',
    cardBorder: 'rgba(125, 211, 252, 0.28)',
    topBarStart: '#38bdf8',
    topBarMid: '#60a5fa',
    topBarEnd: '#818cf8',
    glowPrimary: 'rgba(56, 189, 248, 0.24)',
    glowSecondary: 'rgba(99, 102, 241, 0.20)',
    dotColor: 'rgba(148, 179, 224, 0.14)',
    titleColor: '#f8fafc',
    axisTitleColor: '#f1f5f9',
    tickColor: '#e2e8f0',
    gridColor: 'rgba(148, 179, 224, 0.16)',
    legendText: '#f1f5f9',
    donutStroke: '#151b28'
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

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

/**
 * Renders any active Chart.js instance onto a detached offscreen 1600x900 canvas
 * (scaled at 2x = 3200x1800) framed in the Electric Midnight Sky-Blue dark card
 * without resizing or mutating the live DOM chart.
 */
async function renderChartToOffscreenCanvas(chartInstance, isOverTime = false) {
    if (!chartInstance) return null;

    const width = 1600;
    const height = 900;
    const scale = 2; // 3200x1800 crisp export resolution
    const outerPad = 90;
    const cardPad = 52;

    // 1. Create detached offscreen chart canvas
    const offscreenChartCanvas = document.createElement('canvas');
    offscreenChartCanvas.width = width * scale;
    offscreenChartCanvas.height = height * scale;

    const isDonut = chartInstance.config.type === 'doughnut';
    const clonedData = {
        labels: chartInstance.data.labels ? [...chartInstance.data.labels] : [],
        datasets: chartInstance.data.datasets.map(ds => {
            const isAreaLine = (ds.type === 'line' || chartInstance.config.type === 'line') && Boolean(ds.fill);
            const clonedPoints = Array.isArray(ds.data)
                ? ds.data.map(v => Array.isArray(v) ? [...v] : (v && typeof v === 'object' ? { ...v } : v))
                : ds.data;
            return {
                ...ds,
                data: clonedPoints,
                backgroundColor: isAreaLine
                    ? ChartManager.createAreaGradient('rgba(56, 189, 248, 0.36)', 'rgba(59, 130, 246, 0.02)')
                    : (Array.isArray(ds.backgroundColor) ? [...ds.backgroundColor] : ds.backgroundColor),
                borderWidth: ds.borderWidth ? ds.borderWidth * 1.45 : ds.borderWidth,
                pointRadius: ds.pointRadius ? ds.pointRadius * 1.45 : ds.pointRadius,
                pointBorderColor: isDonut ? EXPORT_THEME.donutStroke : (ds.pointBorderColor || EXPORT_THEME.donutStroke),
                borderColor: isDonut ? EXPORT_THEME.donutStroke : ds.borderColor
            };
        })
    };

    const srcOpts = chartInstance.options;
    const exportOptions = {
        responsive: false,
        maintainAspectRatio: false,
        animation: false,
        devicePixelRatio: scale,
        cutout: isDonut ? '58%' : undefined,
        layout: isDonut ? { padding: 24 } : { padding: { top: 12, right: 24, bottom: 12, left: 12 } },
        plugins: {
            legend: {
                display: isDonut ? true : false,
                position: 'right',
                labels: {
                    color: EXPORT_THEME.legendText,
                    boxWidth: 28,
                    padding: 22,
                    usePointStyle: true,
                    pointStyle: 'circle',
                    font: { family: "'Space Grotesk', sans-serif", size: 26, weight: '600' }
                }
            },
            title: {
                display: Boolean(srcOpts.plugins?.title?.display),
                text: srcOpts.plugins?.title?.text || '',
                color: EXPORT_THEME.titleColor,
                padding: { top: 6, bottom: 28 },
                font: { family: "'Space Grotesk', sans-serif", size: 40, weight: '700' }
            }
        }
    };

    if (!isDonut && srcOpts.scales) {
        exportOptions.scales = {};
        ['x', 'y'].forEach(axis => {
            const s = srcOpts.scales[axis];
            if (!s) return;
            exportOptions.scales[axis] = {
                ...s,
                border: { color: EXPORT_THEME.cardBorder },
                grid: s.grid ? { ...s.grid, color: s.grid.display === false ? 'transparent' : EXPORT_THEME.gridColor } : { color: EXPORT_THEME.gridColor },
                title: s.title ? {
                    ...s.title,
                    color: EXPORT_THEME.axisTitleColor,
                    font: { family: "'Space Grotesk', sans-serif", size: 28, weight: '700' }
                } : undefined,
                ticks: s.ticks ? {
                    ...s.ticks,
                    color: EXPORT_THEME.tickColor,
                    font: { family: "'Space Grotesk', sans-serif", size: axis === 'x' ? 22 : 24, weight: '600' }
                } : undefined
            };
        });
    }

    const tempChart = new window.ChartJS(offscreenChartCanvas.getContext('2d'), {
        type: chartInstance.config.type,
        data: clonedData,
        options: exportOptions
    });

    // 2. Calculate optional native 2D legend height for OverTime multi-ride filter view
    const hasCustomLegend = isOverTime && OverTimeChart.sourceMode === 'filters' && clonedData.datasets.length > 0;
    const legendItems = hasCustomLegend
        ? clonedData.datasets.map(ds => ({ label: ds.label || '', color: ds.borderColor || '#38bdf8' }))
        : [];
    const cols = 4;
    const legendRows = hasCustomLegend ? Math.ceil(legendItems.length / cols) : 0;
    const legendRowHeight = 66;
    const extraLegendHeight = hasCustomLegend ? (legendRows * legendRowHeight + 76) : 0;

    // 3. Composite onto Electric Midnight Aurora card canvas
    const cardWidth = offscreenChartCanvas.width + (cardPad * 2);
    const cardHeight = offscreenChartCanvas.height + (cardPad * 2) + extraLegendHeight;

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = cardWidth + (outerPad * 2);
    finalCanvas.height = cardHeight + (outerPad * 2);

    const ctx = finalCanvas.getContext('2d');

    // Obsidian base canvas
    ctx.fillStyle = EXPORT_THEME.canvasBg;
    ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

    // Dual-corner aurora atmosphere
    const glowTL = ctx.createRadialGradient(
        finalCanvas.width * 0.15, 0, 40,
        finalCanvas.width * 0.15, 0, finalCanvas.width * 0.65
    );
    glowTL.addColorStop(0, EXPORT_THEME.glowPrimary);
    glowTL.addColorStop(1, 'rgba(11, 14, 20, 0)');
    ctx.fillStyle = glowTL;
    ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

    const glowBR = ctx.createRadialGradient(
        finalCanvas.width * 0.88, finalCanvas.height * 0.95, 40,
        finalCanvas.width * 0.88, finalCanvas.height * 0.95, finalCanvas.width * 0.60
    );
    glowBR.addColorStop(0, EXPORT_THEME.glowSecondary);
    glowBR.addColorStop(1, 'rgba(11, 14, 20, 0)');
    ctx.fillStyle = glowBR;
    ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

    // Subtle telemetry dot-grid on outer backdrop
    ctx.fillStyle = EXPORT_THEME.dotColor;
    for (let gx = 28; gx < finalCanvas.width; gx += 56) {
        for (let gy = 28; gy < finalCanvas.height; gy += 56) {
            ctx.fillRect(gx, gy, 3, 3);
        }
    }

    // Elevated rounded dark-slate card
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = 48;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 20;
    drawRoundedRect(ctx, outerPad, outerPad, cardWidth, cardHeight, 38);
    const cardGrad = ctx.createLinearGradient(outerPad, outerPad, outerPad, outerPad + cardHeight);
    cardGrad.addColorStop(0, EXPORT_THEME.cardTop);
    cardGrad.addColorStop(1, EXPORT_THEME.cardBottom);
    ctx.fillStyle = cardGrad;
    ctx.fill();
    ctx.restore();

    // Vibrant sky-to-indigo accent ribbon clipped to top edge of card
    ctx.save();
    drawRoundedRect(ctx, outerPad, outerPad, cardWidth, cardHeight, 38);
    ctx.clip();
    const topBarGrad = ctx.createLinearGradient(outerPad, outerPad, outerPad + cardWidth, outerPad);
    topBarGrad.addColorStop(0, EXPORT_THEME.topBarStart);
    topBarGrad.addColorStop(0.5, EXPORT_THEME.topBarMid);
    topBarGrad.addColorStop(1, EXPORT_THEME.topBarEnd);
    ctx.fillStyle = topBarGrad;
    ctx.fillRect(outerPad, outerPad, cardWidth, 10);
    ctx.restore();

    // Luminous card border
    drawRoundedRect(ctx, outerPad, outerPad, cardWidth, cardHeight, 38);
    ctx.strokeStyle = EXPORT_THEME.cardBorder;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Draw high-DPI chart inside the card
    ctx.drawImage(offscreenChartCanvas, outerPad + cardPad, outerPad + cardPad);

    // Optional native 2D dark-mode legend strip for Over Time multi-ride charts
    if (hasCustomLegend) {
        const dividerY = outerPad + cardPad + offscreenChartCanvas.height + 18;
        ctx.strokeStyle = EXPORT_THEME.gridColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(outerPad + cardPad, dividerY);
        ctx.lineTo(outerPad + cardWidth - cardPad, dividerY);
        ctx.stroke();

        const startY = dividerY + 54;
        const innerWidth = cardWidth - (cardPad * 2);
        const colWidth = innerWidth / Math.min(cols, legendItems.length);
        ctx.font = "600 32px 'Space Grotesk', sans-serif";
        ctx.textBaseline = 'middle';

        legendItems.forEach((item, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const x = outerPad + cardPad + c * colWidth + 24;
            const y = startY + r * legendRowHeight;

            ctx.fillStyle = item.color;
            ctx.beginPath();
            ctx.arc(x, y, 13, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = EXPORT_THEME.legendText;
            const labelText = item.label.length > 22 ? item.label.slice(0, 22) + '...' : item.label;
            ctx.fillText(labelText, x + 28, y);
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

async function downloadGeneralChartsZip() {
    if (typeof JSZip === 'undefined') return;
    const zip = new JSZip();
    const chartsToExport = [
        { instance: GeneralStats.instance, name: 'total-credits-over-time.png' },
        { instance: GeneralStats.newCreditsInstance, name: 'new-credits-per-year.png' },
        { instance: GeneralStats.mfrBreakdownInstance, name: 'manufacturer-breakdown.png' },
        { instance: GeneralStats.newMfrBreakdownInstance, name: 'new-credit-manufacturer-breakdown.png' },
        { instance: GeneralStats.parkBreakdownInstance, name: 'park-breakdown.png' },
        { instance: GeneralStats.newParkBreakdownInstance, name: 'new-credit-park-breakdown.png' },
        { instance: GeneralStats.ageDistributionInstance, name: 'coaster-age-distribution.png' },
        { instance: GeneralStats.ratingAgeCorrInstance, name: 'rating-age-correlation.png' }
    ];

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
    link.download = `general-charts-summary-${currentYearStr}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

Object.assign(window, { safeExtractChartStyles, restoreChartStyles, renderChartToOffscreenCanvas, downloadChart, simpleDownload, downloadGeneralChartsZip });
export { safeExtractChartStyles, restoreChartStyles, renderChartToOffscreenCanvas, downloadChart, simpleDownload, downloadGeneralChartsZip };
