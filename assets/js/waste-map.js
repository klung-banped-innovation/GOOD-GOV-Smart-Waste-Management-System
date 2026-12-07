/**
 * waste-map.js — Leaflet Map Module
 * Customer Location Map with Year/Month Dynamic Status Filtering,
 * High-Performance Canvas Rendering & Tax Map House Location Registry Linking
 */

let wasteMap = null;
let wasteCanvasRenderer = null;
let wasteMarkers = [];
let wasteMarkerLayer = null;
let unlinkedMarkerLayer = null;
let wasteLabelLayer = null;
let wasteLabelPoints = [];
let wasteShowLabels = true;
let wasteUseCanvasPoints = false;

function formatMapPointLabel(houseNo, moo) {
    const h = (houseNo !== undefined && houseNo !== null) ? String(houseNo).trim() : '';
    const m = (moo !== undefined && moo !== null) ? String(moo).trim() : '';
    const hasH = h && h !== '-';
    const hasM = m && m !== '-';
    if (hasH && hasM) return `${h} ม.${m}`;
    if (hasH) return h;
    if (hasM) return `ม.${m}`;
    return '';
}

function toggleWasteMapLabels(show) {
    wasteShowLabels = !!show;
    if (wasteLabelLayer) wasteLabelLayer.redraw();
}

function createWasteLabelCanvasLayer() {
    const LabelCanvasLayer = L.Layer.extend({
        onAdd: function (map) {
            this._map = map;
            this._canvas = L.DomUtil.create('canvas', 'leaflet-zoom-hide waste-label-canvas');
            this._canvas.style.pointerEvents = 'none';
            this._canvas.style.position = 'absolute';
            const pane = map.getPane('tooltipPane') || map.getPane('overlayPane');
            pane.appendChild(this._canvas);

            map.on('moveend zoomend viewreset resize', this._redraw, this);
            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(() => this._redraw());
            }
            this._redraw();
        },

        onRemove: function (map) {
            map.off('moveend zoomend viewreset resize', this._redraw, this);
            if (this._canvas && this._canvas.parentNode) {
                this._canvas.parentNode.removeChild(this._canvas);
            }
            this._canvas = null;
            this._map = null;
        },

        redraw: function () {
            if (this._map) this._redraw();
        },

        _redraw: function () {
            if (!this._map || !this._canvas) return;
            const map = this._map;
            const size = map.getSize();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);

            this._canvas.width = Math.max(1, Math.floor(size.x * dpr));
            this._canvas.height = Math.max(1, Math.floor(size.y * dpr));
            this._canvas.style.width = size.x + 'px';
            this._canvas.style.height = size.y + 'px';

            const topLeft = map.containerPointToLayerPoint([0, 0]);
            L.DomUtil.setPosition(this._canvas, topLeft);

            const ctx = this._canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, size.x, size.y);

            if (!wasteShowLabels || !wasteLabelPoints || wasteLabelPoints.length === 0) return;

            const bounds = map.getBounds().pad(0.08);
            const zoom = map.getZoom();

            const fontSize = zoom >= 18 ? 11.5 : (zoom >= 16 ? 10.5 : 10);
            ctx.font = `600 ${fontSize}px 'Prompt', 'Sarabun', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const placedBoxes = [];
            const padX = zoom >= 19 ? 2 : (zoom >= 17 ? 4 : 6);
            const padY = zoom >= 19 ? 1 : (zoom >= 17 ? 3 : 5);
            const maxLabels = zoom >= 18 ? 600 : (zoom >= 16 ? 260 : 120);
            let drawn = 0;

            for (let i = 0; i < wasteLabelPoints.length; i++) {
                if (drawn >= maxLabels) break;
                const pt = wasteLabelPoints[i];
                if (!pt.label || !bounds.contains([pt.lat, pt.lng])) continue;

                const p = map.latLngToContainerPoint([pt.lat, pt.lng]);
                if (p.x < -80 || p.x > size.x + 80 || p.y < -30 || p.y > size.y + 30) continue;

                const textW = ctx.measureText(pt.label).width;
                const boxW = textW + 8;
                const boxH = fontSize + 5;
                const gapAbove = wasteUseCanvasPoints
                    ? (pt.isUnlinked ? 7 : 9)
                    : (pt.isUnlinked ? 15 : 17);
                const bx = p.x - boxW / 2;
                const by = p.y - gapAbove - boxH;

                let overlaps = false;
                for (let j = 0; j < placedBoxes.length; j++) {
                    const b = placedBoxes[j];
                    if (bx < b.x2 + padX && bx + boxW + padX > b.x1 && by < b.y2 + padY && by + boxH + padY > b.y1) {
                        overlaps = true;
                        break;
                    }
                }
                if (overlaps) continue;

                placedBoxes.push({ x1: bx, y1: by, x2: bx + boxW, y2: by + boxH });

                const r = 4;
                ctx.beginPath();
                ctx.moveTo(bx + r, by);
                ctx.lineTo(bx + boxW - r, by);
                ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
                ctx.lineTo(bx + boxW, by + boxH - r);
                ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
                ctx.lineTo(bx + r, by + boxH);
                ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - r);
                ctx.lineTo(bx, by + r);
                ctx.quadraticCurveTo(bx, by, bx + r, by);
                ctx.closePath();

                ctx.fillStyle = pt.isUnlinked ? 'rgba(241, 245, 249, 0.92)' : 'rgba(255, 255, 255, 0.93)';
                ctx.fill();
                ctx.lineWidth = 1.2;
                ctx.strokeStyle = pt.borderColor || '#334155';
                ctx.stroke();

                ctx.fillStyle = pt.isUnlinked ? '#475569' : '#0f172a';
                ctx.fillText(pt.label, p.x, by + boxH / 2 + 0.5);

                drawn++;
            }
        }
    });
    return new LabelCanvasLayer();
}

function getCurrentCalendarMonthKey() {
    const now = new Date();
    const m = now.getMonth(); // 0=Jan..11=Dec
    return WASTE_MONTH_KEYS[m >= 9 ? m - 9 : m + 3];
}

function getMonthDisplayLabel(monthKey, fiscalYear) {
    const idx = WASTE_MONTH_KEYS.indexOf(monthKey);
    if (idx < 0) return `ปีงบประมาณ ${fiscalYear}`;
    const fyNum = parseInt(fiscalYear, 10) || parseInt(getCurrentFiscalYear(), 10);
    const calYear = idx < 3 ? String(fyNum - 1) : String(fyNum);
    return `${WASTE_MONTHS[idx]} ${calYear.substring(2)}`;
}

function initWasteMap(containerId) {
    if (wasteMap) { wasteMap.remove(); wasteMap = null; }

    wasteCanvasRenderer = L.canvas({ padding: 0.5 });
    wasteMap = L.map(containerId, { preferCanvas: true }).setView([16.4322, 102.7850], 14);

    L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        attribution: '&copy; Google',
        maxZoom: 20
    }).addTo(wasteMap);

    wasteMarkerLayer = L.layerGroup().addTo(wasteMap);
    unlinkedMarkerLayer = L.layerGroup().addTo(wasteMap);
    wasteLabelLayer = createWasteLabelCanvasLayer().addTo(wasteMap);
    return wasteMap;
}

/**
 * คำนวณสถานะและสีของหมุดลูกค้าตามปีงบประมาณและเดือนที่กรอง
 * - ถ้า filterMonth เป็นเดือนเฉพาะ (เช่น 'dec'): อ้างอิงสถานะของเดือนนั้นตรงๆ (เริ่มต้นคือเดือนปัจจุบันตามปฏิทิน)
 * - ถ้า filterMonth === 'all' (รายปี):
 *   - ชำระครบทุกเดือนที่ต้องชำระในปีงบประมาณนั้น -> green
 *   - มีเดือนรออนุมัติ -> orange
 *   - ยกเว้นครบทุกเดือน -> blue
 *   - ยังมีเดือนค้างชำระ -> red
 */
function getMarkerStatusForPeriod(customerId, filterYear, filterMonth) {
    const ms = getMonthlyStatus();
    const targetYear = String(filterYear || (typeof getCurrentFiscalYear === 'function' ? getCurrentFiscalYear() : new Date().getFullYear() + 543));
    const targetMonth = filterMonth || getCurrentCalendarMonthKey();

    const custStatus = ms[customerId] || {};
    const yearStatus = custStatus[targetYear] || {};

    if (targetMonth === 'all') {
        let paidCount = 0;
        let pendingCount = 0;
        let exemptedCount = 0;
        let unpaidCount = 0;

        WASTE_MONTH_KEYS.forEach(mk => {
            const st = yearStatus[mk];
            if (st === 'paid') paidCount++;
            else if (st === 'pending') pendingCount++;
            else if (st === 'exempted') exemptedCount++;
            else unpaidCount++;
        });

        if (pendingCount > 0) {
            return { color: 'orange', statusKey: 'pending', paidCount, pendingCount, exemptedCount, unpaidCount };
        }
        if (unpaidCount === 0 && paidCount > 0) {
            return { color: 'green', statusKey: 'paid', paidCount, pendingCount, exemptedCount, unpaidCount };
        }
        if (unpaidCount === 0 && exemptedCount === 12) {
            return { color: 'blue', statusKey: 'exempted', paidCount, pendingCount, exemptedCount, unpaidCount };
        }
        return { color: 'red', statusKey: 'unpaid', paidCount, pendingCount, exemptedCount, unpaidCount };
    }

    // โหมดรายเดือน: อ้างอิงเดือนที่เลือก (ค่าเริ่มต้นคือเดือนตามปฏิทินปัจจุบัน)
    const st = yearStatus[targetMonth];
    let paidCount = 0, pendingCount = 0, exemptedCount = 0, unpaidCount = 0;
    WASTE_MONTH_KEYS.forEach(mk => {
        const s = yearStatus[mk];
        if (s === 'paid') paidCount++;
        else if (s === 'pending') pendingCount++;
        else if (s === 'exempted') exemptedCount++;
        else unpaidCount++;
    });

    if (st === 'paid') return { color: 'green', statusKey: 'paid', paidCount, pendingCount, exemptedCount, unpaidCount };
    if (st === 'pending') return { color: 'orange', statusKey: 'pending', paidCount, pendingCount, exemptedCount, unpaidCount };
    if (st === 'exempted') return { color: 'blue', statusKey: 'exempted', paidCount, pendingCount, exemptedCount, unpaidCount };
    return { color: 'red', statusKey: 'unpaid', paidCount, pendingCount, exemptedCount, unpaidCount };
}

function getMarkerColor(customerId, filterYear, filterMonth) {
    return getMarkerStatusForPeriod(customerId, filterYear, filterMonth).color;
}

function getHexForMarkerColor(color) {
    const colors = {
        green: '#10b981', red: '#ef4444', orange: '#f59e0b', gray: '#64748b', blue: '#0ea5e9'
    };
    return colors[color] || colors.gray;
}

function createColoredIcon(color, isUnlinked = false) {
    const c = getHexForMarkerColor(color);
    const iconCls = isUnlinked ? 'fa-solid fa-location-dot' : 'fa-solid fa-house';
    const size = isUnlinked ? 24 : 28;
    const border = isUnlinked ? '2px dashed #ffffff' : '3px solid #ffffff';

    return L.divIcon({
        className: 'waste-marker',
        html: `<div style="background:${c};width:${size}px;height:${size}px;border-radius:50%;border:${border};box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
            <i class="${iconCls}" style="color:white;font-size:${isUnlinked ? 11 : 12}px;"></i></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -(size / 2 + 2)]
    });
}

function resolveCustomerCoordinates(c) {
    const hasOwnCoords = c.lat !== null && c.lat !== undefined && c.lat !== '' && c.lng !== null && c.lng !== undefined && c.lng !== '' && !isNaN(parseFloat(c.lat)) && !isNaN(parseFloat(c.lng));
    const matchedLoc = typeof findHouseLocationByAddress === 'function'
        ? findHouseLocationByAddress(c.house_no, c.moo, c.subdistrict)
        : null;

    if (hasOwnCoords) {
        return {
            lat: parseFloat(c.lat),
            lng: parseFloat(c.lng),
            linkedLocation: matchedLoc
        };
    }
    if (matchedLoc && !isNaN(parseFloat(matchedLoc.lat)) && !isNaN(parseFloat(matchedLoc.lng))) {
        return {
            lat: parseFloat(matchedLoc.lat),
            lng: parseFloat(matchedLoc.lng),
            linkedLocation: matchedLoc
        };
    }
    return null;
}

function loadWasteMarkers(filterMoo = 'all', filterStatus = 'all', showUnlinked = false, filterYear = null, filterMonth = null) {
    if (!wasteMarkerLayer) return;
    wasteMarkerLayer.clearLayers();
    if (unlinkedMarkerLayer) unlinkedMarkerLayer.clearLayers();
    wasteMarkers = [];
    wasteLabelPoints = [];

    const targetYear = String(filterYear || (typeof getCurrentFiscalYear === 'function' ? getCurrentFiscalYear() : new Date().getFullYear() + 543));
    const targetMonth = filterMonth || getCurrentCalendarMonthKey();
    const isAnnualMode = targetMonth === 'all';
    const periodLabel = isAnnualMode
        ? `ทั้งปีงบประมาณ ${targetYear}`
        : `เดือน ${getMonthDisplayLabel(targetMonth, targetYear)} (ปีงบฯ ${targetYear})`;
    const shortPeriodLabel = isAnnualMode
        ? `ปีงบฯ ${targetYear}`
        : getMonthDisplayLabel(targetMonth, targetYear);

    const defaultSub = typeof getDefaultWasteSubdistrict === 'function' ? getDefaultWasteSubdistrict() : 'บ้านเป็ด';

    let customers = getWasteCustomers().filter(c => c && c.status !== 'deleted' && c.status === 'active');

    if (filterMoo && filterMoo !== 'all') {
        const targetMoo = typeof normalizeMoo === 'function' ? normalizeMoo(filterMoo) : String(filterMoo);
        customers = customers.filter(c => (typeof normalizeMoo === 'function' ? normalizeMoo(c.moo) : String(c.moo)) === targetMoo);
    }

    const linkedKeysRendered = new Set();
    const customerPoints = [];

    let countPaid = 0;
    let countUnpaid = 0;
    let countPending = 0;
    let countExempted = 0;

    customers.forEach(c => {
        const coords = resolveCustomerCoordinates(c);
        if (!coords) return;

        const stInfo = getMarkerStatusForPeriod(c.id, targetYear, targetMonth);

        if (stInfo.statusKey === 'paid') countPaid++;
        else if (stInfo.statusKey === 'pending') countPending++;
        else if (stInfo.statusKey === 'exempted') countExempted++;
        else countUnpaid++;

        if (filterStatus && filterStatus !== 'all') {
            if (filterStatus === 'paid' && stInfo.statusKey !== 'paid') return;
            if (filterStatus === 'unpaid' && stInfo.statusKey !== 'unpaid') return;
            if (filterStatus === 'pending' && stInfo.statusKey !== 'pending') return;
            if (filterStatus === 'exempted' && stInfo.statusKey !== 'exempted') return;
            if (filterStatus === 'unlinked') return;
        }

        const subName = typeof normalizeSubdistrict === 'function'
            ? normalizeSubdistrict(c.subdistrict || (coords.linkedLocation ? coords.linkedLocation.subdistrict : defaultSub))
            : (c.subdistrict || defaultSub);

        if (coords.linkedLocation && typeof makeHouseLocationKey === 'function') {
            linkedKeysRendered.add(makeHouseLocationKey(c.house_no, c.moo, subName));
        }

        customerPoints.push({ c, coords, stInfo, subName });
    });

    const unlinkedCandidates = [];
    if ((showUnlinked || filterStatus === 'unlinked') && typeof getWasteHouseLocations === 'function') {
        let locations = getWasteHouseLocations() || [];
        if (filterMoo && filterMoo !== 'all') {
            const targetMoo = typeof normalizeMoo === 'function' ? normalizeMoo(filterMoo) : String(filterMoo);
            locations = locations.filter(l => (typeof normalizeMoo === 'function' ? normalizeMoo(l.moo) : String(l.moo)) === targetMoo);
        }
        locations.forEach(loc => {
            if (!loc || isNaN(parseFloat(loc.lat)) || isNaN(parseFloat(loc.lng))) return;
            const addrKey = typeof makeHouseLocationKey === 'function'
                ? makeHouseLocationKey(loc.house_no, loc.moo, loc.subdistrict)
                : `${loc.house_no}|${loc.moo}|${loc.subdistrict}`;
            if (loc.is_linked || linkedKeysRendered.has(addrKey)) return;
            unlinkedCandidates.push(loc);
        });
    }

    const useCanvasPoints = (customerPoints.length + unlinkedCandidates.length) > 450;
    wasteUseCanvasPoints = useCanvasPoints;

    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    const trackBounds = (lat, lng) => {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
    };

    customerPoints.forEach(({ c, coords, stInfo, subName }) => {
        trackBounds(coords.lat, coords.lng);

        const buildPopup = () => {
            const monthFee = (!isAnnualMode && typeof getFeeForMonth === 'function')
                ? Number(getFeeForMonth(c.id, targetMonth, targetYear) || c.fee || 0)
                : (Number(c.fee) || 0);
            const totalDebtYear = stInfo.unpaidCount * (Number(c.fee) || 0);

            let periodStatusHtml = '';
            if (isAnnualMode) {
                if (stInfo.statusKey === 'paid') {
                    periodStatusHtml = `<span class="badge bg-success">ชำระครบแล้ว (${stInfo.paidCount} เดือน)</span>`;
                } else if (stInfo.statusKey === 'pending') {
                    periodStatusHtml = `<span class="badge bg-warning text-dark">รออนุมัติ (${stInfo.pendingCount} เดือน)</span>`;
                } else if (stInfo.statusKey === 'exempted') {
                    periodStatusHtml = `<span class="badge bg-info text-white">ยกเว้นทั้งปี</span>`;
                } else {
                    periodStatusHtml = `<span class="badge bg-danger">ค้าง ${stInfo.unpaidCount} เดือน (ชำระแล้ว ${stInfo.paidCount})</span>`;
                }
            } else {
                if (stInfo.statusKey === 'paid') {
                    periodStatusHtml = `<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>ชำระแล้ว (${shortPeriodLabel})</span>`;
                } else if (stInfo.statusKey === 'pending') {
                    periodStatusHtml = `<span class="badge bg-warning text-dark"><i class="fa-solid fa-clock me-1"></i>รออนุมัติ (${shortPeriodLabel})</span>`;
                } else if (stInfo.statusKey === 'exempted') {
                    periodStatusHtml = `<span class="badge bg-info text-white"><i class="fa-solid fa-ban me-1"></i>ยกเว้นชำระ (${shortPeriodLabel})</span>`;
                } else {
                    periodStatusHtml = `<span class="badge bg-danger"><i class="fa-solid fa-xmark me-1"></i>ยังไม่ชำระ ${shortPeriodLabel} (฿${formatMoney(monthFee)})</span>`;
                }
            }

            const linkedBadge = coords.linkedLocation
                ? `<div class="mt-1"><span class="badge bg-info bg-opacity-10 text-info border border-info-subtle" style="font-size:10px;"><i class="fa-solid fa-link me-1"></i>เชื่อมโยงทะเบียนตำแหน่งบ้านเลขที่</span></div>`
                : '';

            return `<div style="font-family:'Prompt',sans-serif;min-width:235px;">
                <h6 style="margin:0 0 6px;font-weight:600;color:#1a56db;"><i class="fa-solid fa-house me-1"></i>${c.name || '-'}</h6>
                ${linkedBadge}
                <table style="font-size:12px;width:100%;margin-top:6px;">
                    <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">รหัสลูกค้า</td><td><b>${c.id}</b></td></tr>
                    <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">บ้านเลขที่</td><td><b>${c.house_no} ม.${c.moo} ต.${subName}</b></td></tr>
                    <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">เบอร์โทร</td><td>${c.phone || '-'}</td></tr>
                    <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">สถานะ ${shortPeriodLabel}</td><td>${periodStatusHtml}</td></tr>
                    <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">สรุปปีงบฯ ${targetYear}</td><td>ชำระแล้ว <b>${stInfo.paidCount}</b> เดือน${stInfo.unpaidCount > 0 ? ` • <span class="text-danger fw-semibold">ค้าง ${stInfo.unpaidCount} เดือน (฿${formatMoney(totalDebtYear)})</span>` : ''}</td></tr>
                </table>
                <div style="margin-top:8px;display:flex;justify-content:space-between;gap:6px;">
                    <a href="waste-payments.html" class="btn btn-xs btn-outline-success" style="font-size:11px;">
                        <i class="fa-solid fa-hand-holding-dollar me-1"></i>รับชำระเงิน
                    </a>
                    <a href="https://www.google.com/maps?q=${coords.lat},${coords.lng}" target="_blank" class="btn btn-xs btn-outline-primary" style="font-size:11px;">
                        <i class="fa-solid fa-map-location-dot me-1"></i>Google Maps
                    </a>
                </div>
            </div>`;
        };

        const markerHex = getHexForMarkerColor(stInfo.color);
        const pointLabel = formatMapPointLabel(c.house_no, c.moo);
        const marker = useCanvasPoints
            ? L.circleMarker([coords.lat, coords.lng], {
                renderer: wasteCanvasRenderer,
                radius: 6,
                fillColor: markerHex,
                color: '#ffffff',
                weight: 1.5,
                opacity: 1,
                fillOpacity: 0.92
            }).bindPopup(buildPopup)
            : L.marker([coords.lat, coords.lng], { icon: createColoredIcon(stInfo.color, false) }).bindPopup(buildPopup);

        if (pointLabel) {
            marker.bindTooltip(pointLabel, {
                direction: 'top',
                offset: useCanvasPoints ? [0, -8] : [0, -16],
                opacity: 0.95
            });
            wasteLabelPoints.push({
                lat: coords.lat,
                lng: coords.lng,
                label: pointLabel,
                borderColor: markerHex,
                isUnlinked: false
            });
        }

        wasteMarkers.push({
            marker,
            customer: c,
            color: stInfo.color,
            searchText: `${c.id} ${c.name || ''} ${c.house_no || ''} ม.${c.moo || ''} ${subName}`.toLowerCase()
        });
        wasteMarkerLayer.addLayer(marker);
    });

    unlinkedCandidates.forEach(loc => {
        const lat = parseFloat(loc.lat);
        const lng = parseFloat(loc.lng);
        trackBounds(lat, lng);

        const buildUnlinkedPopup = () => `<div style="font-family:'Prompt',sans-serif;min-width:210px;">
            <h6 style="margin:0 0 6px;font-weight:600;color:#475569;"><i class="fa-solid fa-location-dot me-1"></i>บ้านเลขที่ ${loc.house_no}</h6>
            <div class="mb-2"><span class="badge bg-secondary">ยังไม่เชื่อมโยงทะเบียนลูกค้า</span></div>
            <table style="font-size:12px;width:100%;">
                <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">ที่อยู่</td><td><b>${loc.house_no} ม.${loc.moo || '-'} ต.${loc.subdistrict || defaultSub}</b></td></tr>
                <tr><td style="color:#6b7280;padding:2px 8px 2px 0;">พิกัด</td><td>${lat.toFixed(6)}, ${lng.toFixed(6)}</td></tr>
            </table>
            <div style="margin-top:8px;display:flex;justify-content:space-between;gap:6px;">
                <a href="waste-house-locations.html" class="btn btn-xs btn-outline-secondary" style="font-size:11px;">
                    <i class="fa-solid fa-list me-1"></i>ทะเบียนตำแหน่ง
                </a>
                <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" class="btn btn-xs btn-outline-primary" style="font-size:11px;">
                    <i class="fa-solid fa-map-location-dot me-1"></i>Google Maps
                </a>
            </div>
        </div>`;

        const pointLabel = formatMapPointLabel(loc.house_no, loc.moo);
        const marker = useCanvasPoints
            ? L.circleMarker([lat, lng], {
                renderer: wasteCanvasRenderer,
                radius: 4.5,
                fillColor: '#64748b',
                color: '#ffffff',
                weight: 1,
                opacity: 0.9,
                fillOpacity: 0.75
            }).bindPopup(buildUnlinkedPopup)
            : L.marker([lat, lng], { icon: createColoredIcon('gray', true) }).bindPopup(buildUnlinkedPopup);

        if (pointLabel) {
            marker.bindTooltip(pointLabel, {
                direction: 'top',
                offset: useCanvasPoints ? [0, -6] : [0, -14],
                opacity: 0.95
            });
            wasteLabelPoints.push({
                lat,
                lng,
                label: pointLabel,
                borderColor: '#64748b',
                isUnlinked: true
            });
        }

        wasteMarkers.push({
            marker,
            customer: { name: `บ้านเลขที่ ${loc.house_no}`, house_no: loc.house_no, moo: loc.moo },
            color: 'gray',
            searchText: `${loc.house_no} ม.${loc.moo || ''} ${loc.subdistrict || ''}`.toLowerCase()
        });
        if (unlinkedMarkerLayer) unlinkedMarkerLayer.addLayer(marker);
    });

    const periodBadgeEl = document.getElementById('mapActivePeriodBadge');
    if (periodBadgeEl) {
        periodBadgeEl.innerHTML = `<i class="fa-regular fa-calendar-check me-1"></i>อ้างอิงสถานะ: <b>${periodLabel}</b>`;
    }

    const statsEl = document.getElementById('mapStatsSummary');
    if (statsEl) {
        const totalLocs = typeof getWasteHouseLocations === 'function' ? (getWasteHouseLocations() || []).length : 0;
        statsEl.innerHTML = `แสดง <b>${formatMoney(customerPoints.length)}</b> หลัง (<span class="text-success fw-semibold">ชำระแล้ว ${formatMoney(countPaid)}</span> • <span class="text-danger fw-semibold">ยังไม่ชำระ ${formatMoney(countUnpaid)}</span>${countPending > 0 ? ` • <span class="text-warning fw-semibold">รออนุมัติ ${formatMoney(countPending)}</span>` : ''}${countExempted > 0 ? ` • <span class="text-info fw-semibold">ยกเว้น ${formatMoney(countExempted)}</span>` : ''})${unlinkedCandidates.length > 0 ? ` • ยังไม่เชื่อมโยง <b>${formatMoney(unlinkedCandidates.length)}</b> หลัง` : ''} | ฐานทะเบียนตำแหน่ง <b>${formatMoney(totalLocs)}</b> หลัง`;
    }

    if (wasteMarkers.length > 0 && wasteMap && isFinite(minLat)) {
        wasteMap.fitBounds([[minLat, minLng], [maxLat, maxLng]], { padding: [30, 30], maxZoom: 17 });
    }
    if (wasteLabelLayer) wasteLabelLayer.redraw();
}

function focusCustomerOnMapById(customerId) {
    if (!customerId || !wasteMap) return false;
    const found = wasteMarkers.find(m => m.customer && String(m.customer.id) === String(customerId));
    if (found) {
        wasteMap.setView(found.marker.getLatLng(), 18);
        found.marker.openPopup();
        return true;
    }
    return false;
}

function searchWasteMap(query) {
    if (!query || !query.trim()) {
        if (typeof applyMapFilter === 'function') applyMapFilter();
        else loadWasteMarkers();
        return;
    }
    const q = query.trim().toLowerCase();
    const found = wasteMarkers.find(m =>
        (m.customer && m.customer.id && String(m.customer.id).toLowerCase() === q) ||
        (m.searchText && m.searchText.includes(q)) ||
        (m.customer && m.customer.name && m.customer.name.toLowerCase().includes(q)) ||
        (m.customer && m.customer.house_no && String(m.customer.house_no).toLowerCase().includes(q))
    );
    if (found && wasteMap) {
        wasteMap.setView(found.marker.getLatLng(), 18);
        found.marker.openPopup();
    } else if (typeof showToast === 'function') {
        showToast('ไม่พบตำแหน่งที่ค้นหาบนแผนที่', 'warning');
    }
}
