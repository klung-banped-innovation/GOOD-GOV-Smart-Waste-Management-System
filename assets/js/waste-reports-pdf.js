/**
 * waste-reports-pdf.js — PDF Report Generator for Waste Fee Collection
 * Uses browser window.print() with styled HTML — reliable Thai text support
 */

// ============================================
// THAI HELPERS
// ============================================
var THAI_MONTHS_FULL_PDF = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน',
    'กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];

function formatThaiDatePDF(dateStr) {
    var d = new Date(dateStr);
    return d.getDate() + ' ' + THAI_MONTHS_FULL_PDF[d.getMonth()] + ' พ.ศ.' + (d.getFullYear() + 543);
}

function fmtMoneyPDF(n) {
    return new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0 }).format(n);
}

// ============================================
// SHARED STYLES FOR PDF PRINT
// ============================================
function getOrgNamePDF() {
    try {
        const settings = getWasteData('settings') || {};
        return settings.org_name || 'องค์การบริหารส่วนตำบลเหมืองหม้อ';
    } catch(e) {
        return 'องค์การบริหารส่วนตำบลเหมืองหม้อ';
    }
}

function getPrintStyles() {
    return '<style>' +
        '@import url("https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap");' +
        '* { margin: 0; padding: 0; box-sizing: border-box; }' +
        'body { font-family: "Sarabun", "Prompt", sans-serif; color: #1a1a1a; padding: 20px 24px; font-size: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
        '@media print { body { padding: 0; font-size: 11px; } @page { size: A4 landscape; margin: 8mm; } }' +
        '.report-header { text-align: center; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 2px solid #1a56db; }' +
        '.report-header h1 { font-size: 18px; font-weight: 700; color: #1a56db; margin-bottom: 2px; }' +
        '.report-header p { font-size: 12px; color: #555; margin: 2px 0; }' +
        '.report-header .total-highlight { font-size: 13px; font-weight: 700; color: #059669; }' +
        'table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11.5px; table-layout: auto; }' +
        'thead { display: table-header-group; }' +
        'tr { page-break-inside: avoid; }' +
        'thead th { background: #1a56db; color: #fff; padding: 6px 4px; text-align: center; font-weight: 600; font-size: 11px; border: 1px solid #1a56db; line-height: 1.25; white-space: nowrap; }' +
        'tbody td { padding: 5px 5px; border: 1px solid #d1d5db; vertical-align: middle; line-height: 1.25; }' +
        'tbody tr:nth-child(even) { background: #f8fafc; }' +
        'tbody tr:hover { background: #eff6ff; }' +
        '.text-center { text-align: center; }' +
        '.text-right { text-align: right; }' +
        '.text-left { text-align: left; }' +
        '.nowrap { white-space: nowrap; }' +
        '.fw-bold { font-weight: 700; }' +
        '.summary-row { background: #eef2ff !important; font-weight: 700; font-size: 12px; }' +
        '.summary-row td { border-top: 2px solid #1a56db; padding: 6px 5px; }' +
        '.report-footer { text-align: center; margin-top: 14px; padding-top: 8px; border-top: 1px dashed #ccc; font-size: 10.5px; color: #999; }' +
        '.print-actions { text-align: center; margin: 14px 0; }' +
        '.print-actions button { padding: 8px 24px; margin: 0 6px; border: none; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: "Sarabun", sans-serif; }' +
        '.btn-print { background: #1a56db; color: #fff; }' +
        '.btn-print:hover { background: #1544a8; }' +
        '.btn-close-win { background: #dc2626; color: #fff; }' +
        '.btn-close-win:hover { background: #b91c1c; }' +
        '@media print { .print-actions { display: none; } table { font-size: 10.5px; } thead th { font-size: 10.5px; padding: 5px 3px; } tbody td { padding: 4px 4px; } }' +
        '</style>';
}

// ============================================
// DAILY PDF REPORT
// ============================================
function calculatePaymentCategories(paymentDate, monthsPaid, feePerMonth, totalAmount) {
    if (!monthsPaid || monthsPaid.length === 0 || (monthsPaid.length === 1 && monthsPaid[0] === '-')) {
        return { debt: 0, regular: totalAmount, advance: 0 };
    }

    var dParts = paymentDate.split('-');
    if (dParts.length !== 3) {
        return { debt: 0, regular: totalAmount, advance: 0 };
    }
    var pMonth = parseInt(dParts[1], 10);
    var pYear = parseInt(dParts[0], 10) + 543;
    var paymentFY = (pMonth >= 10) ? (pYear + 1) : pYear;

    var debt = 0, regular = 0, advance = 0;
    var monthNames = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];

    monthsPaid.forEach(function(mStr) {
        var parts = mStr.trim().split(' ');
        var mName = parts[0];
        var mYearStr = parts[parts.length - 1];
        var mYear = parseInt(mYearStr, 10);
        
        if (isNaN(mYear)) {
            regular += feePerMonth;
            return;
        }
        if (mYear < 100) mYear += 2500;

        var mIndex = monthNames.indexOf(mName);
        if (mIndex === -1) {
            regular += feePerMonth;
            return;
        }

        var targetFY = (mIndex >= 9) ? (mYear + 1) : mYear;
        
        if (targetFY < paymentFY) {
            debt += feePerMonth;
        } else if (targetFY > paymentFY) {
            advance += feePerMonth;
        } else {
            regular += feePerMonth;
        }
    });

    var diff = totalAmount - (debt + regular + advance);
    if (diff !== 0) {
        regular += diff;
    }

    return { debt: debt, regular: regular, advance: advance };
}

function formatPaymentMethodPDF(method) {
    if (!method) return '-';
    var m = String(method).trim();
    if (m === 'โอน') return 'เงินโอน';
    return m;
}

function exportDailyPDF(customDate) {
    const orgName = getOrgNamePDF();
    var filterDateEl = document.getElementById('filterDate');
    var filterDate = customDate || (filterDateEl ? filterDateEl.value : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }));
    if (!filterDate) { Swal.fire('กรุณาเลือกวันที่', '', 'warning'); return; }

    var payments = getWastePayments();
    var customers = getWasteCustomers();
    var todayPayments = payments.filter(function(p) { return p.date === filterDate && p.status === 'completed'; });

    var totalAmount = todayPayments.reduce(function(s,p){ return s + parseFloat(p.amount || 0); }, 0);

    // Build table rows
    var rowsHtml = '';
    var sumDebt = 0, sumRegular = 0, sumAdvance = 0, sumTotal = 0;

    if (todayPayments.length === 0) {
        rowsHtml = '<tr><td colspan="12" class="text-center" style="padding:30px;color:#999;">ไม่มีรายการชำระสำหรับวันที่เลือก</td></tr>';
    } else {
        todayPayments.forEach(function(p, idx) {
            var cust = customers.find(function(c){ return c.id === p.customer_id; });
            var houseNo = p.house_no || (cust ? cust.house_no : '-');
            var moo = cust ? cust.moo : '-';
            var monthsPaid = Array.isArray(p.months_paid) ? p.months_paid : [p.months_paid || '-'];
            var feePerMonth = cust ? cust.fee : (monthsPaid.length > 0 ? Math.round(p.amount / monthsPaid.length) : p.amount);

            var rowTotal = p.amount;
            var cats = calculatePaymentCategories(p.date, monthsPaid, feePerMonth, rowTotal);
            var debtAmt = cats.debt;
            var regularAmt = cats.regular;
            var advanceAmt = cats.advance;

            sumDebt += debtAmt;
            sumRegular += regularAmt;
            sumAdvance += advanceAmt;
            sumTotal += rowTotal;

            rowsHtml += '<tr>' +
                '<td class="text-center nowrap">' + (idx + 1) + '</td>' +
                '<td class="nowrap">' + (p.receipt_no || '-') + '</td>' +
                '<td class="nowrap">' + (p.elaas_receipt_no || '-') + '</td>' +
                '<td>' + (p.customer_name || '-') + '</td>' +
                '<td class="text-center nowrap">' + houseNo + '</td>' +
                '<td class="text-center nowrap">' + moo + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(debtAmt) + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(regularAmt) + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(advanceAmt) + '</td>' +
                '<td class="text-center nowrap">' + formatPaymentMethodPDF(p.method) + '</td>' +
                '<td class="text-right fw-bold nowrap">' + fmtMoneyPDF(rowTotal) + '</td>' +
                '<td>' + (p.staff || '-') + '</td>' +
                '</tr>';
        });

        // Summary row
        rowsHtml += '<tr class="summary-row">' +
            '<td colspan="6" class="text-center fw-bold">รวม</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumDebt) + '</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumRegular) + '</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumAdvance) + '</td>' +
            '<td></td>' +
            '<td class="text-right fw-bold nowrap">' + fmtMoneyPDF(sumTotal) + '</td>' +
            '<td></td>' +
            '</tr>';
    }

    var html = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>รายงานค่าขยะรายวัน</title>' +
        getPrintStyles() + '</head><body>' +
        '<div class="report-header">' +
        '<h1>ข้อมูลการชำระค่าขยะรายวัน</h1>' +
        '<p>วันที่ชำระ ' + formatThaiDatePDF(filterDate) + '</p>' +
        '<p class="total-highlight">จำนวนเงินที่ชำระ ' + fmtMoneyPDF(totalAmount) + ' บาท</p>' +
        '</div>' +
        '<div class="print-actions">' +
        '<button class="btn-close-win" onclick="window.close()">ปิดหน้านี้</button>' +
        '<button class="btn-print" onclick="window.print()">พิมพ์อีกครั้ง</button>' +
        '</div>' +
        '<table>' +
        '<thead><tr>' +
        '<th style="width:3.5%;">ลำดับ</th>' +
        '<th style="width:9.5%;">เลขที่ใบเสร็จ</th>' +
        '<th style="width:9.5%;">เลขที่ใบเสร็จ<br>E-Laas</th>' +
        '<th style="width:17%;">ชื่อลูกค้า</th>' +
        '<th style="width:7.5%;">บ้านเลขที่</th>' +
        '<th style="width:4%;">หมู่ที่</th>' +
        '<th style="width:6.5%;">รับชำระ<br>ลูกหนี้</th>' +
        '<th style="width:6.5%;">รับปกติ</th>' +
        '<th style="width:6.5%;">รับล่วงหน้า</th>' +
        '<th style="width:7.5%;">วิธีชำระ</th>' +
        '<th style="width:6.5%;">รวม</th>' +
        '<th style="width:15.5%;">เจ้าหน้าที่รับชำระ</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        `</table>` +
        `<div class="report-footer">เอกสารนี้สร้างโดยระบบ GOOD GOV &mdash; ${orgName}</div>` +
        `</body></html>`;

    var w = window.open('', '_blank', 'width=1100,height=750');
    w.document.write(html);
    w.document.close();
    // Auto-trigger print dialog after fonts load
    w.onload = function() {
        setTimeout(function() { w.print(); }, 600);
    };
}

// ============================================
// MONTHLY PDF REPORT
// ============================================
function exportMonthlyPDF() {
    const orgName = getOrgNamePDF();
    var filterYear = document.getElementById('filterYear').value;
    if (!filterYear) { Swal.fire('กรุณาเลือกปีงบประมาณ', '', 'warning'); return; }

    var msData = typeof getMonthlyStatus === 'function' ? getMonthlyStatus() : {};
    var customers = typeof getWasteCustomers === 'function' ? getWasteCustomers() : [];

    // Build monthly rows
    var rowsHtml = '';
    var totalCount = 0, totalSum = 0;

    WASTE_MONTHS.forEach(function(m, i) {
        var mk = WASTE_MONTH_KEYS[i];
        var monthTotal = 0;
        var monthPayers = 0;

        Object.keys(msData).forEach(function(cid) {
            if (msData[cid][filterYear] && msData[cid][filterYear][mk] === 'paid') {
                var cust = customers.find(function(c){ return c.id === cid; });
                monthTotal += cust ? (Number(cust.fee) || 0) : 0;
                monthPayers++;
            }
        });

        totalCount += monthPayers;
        totalSum += monthTotal;

        var fyNum = parseInt(filterYear);
        var calYear = i < 3 ? fyNum - 1 : fyNum;
        var fullMonthName = THAI_MONTHS_FULL_PDF[i < 3 ? i + 9 : i - 3] + ' ' + calYear;

        rowsHtml += '<tr>' +
            '<td class="text-center">' + (i + 1) + '</td>' +
            '<td>' + fullMonthName + '</td>' +
            '<td class="text-center">' + monthPayers + '</td>' +
            '<td class="text-right fw-bold">' + fmtMoneyPDF(monthTotal) + '</td>' +
            '</tr>';
    });

    // Summary row
    rowsHtml += '<tr class="summary-row">' +
        '<td></td>' +
        '<td class="fw-bold">รวมทั้งปี</td>' +
        '<td class="text-center fw-bold">' + totalCount + '</td>' +
        '<td class="text-right fw-bold">' + fmtMoneyPDF(totalSum) + '</td>' +
        '</tr>';

    var html = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>รายงานค่าขยะรายเดือน</title>' +
        getPrintStyles() +
        '<style>@media print { @page { size: A4 portrait; margin: 15mm; } }</style>' +
        '</head><body>' +
        '<div class="report-header">' +
        '<h1>รายงานสรุปการรับชำระค่าขยะรายเดือน</h1>' +
        '<p>ปีงบประมาณ พ.ศ. ' + filterYear + '</p>' +
        '<p class="total-highlight">ยอดรวมทั้งปี ' + fmtMoneyPDF(totalSum) + ' บาท</p>' +
        '</div>' +
        '<div class="print-actions">' +
        '<button class="btn-close-win" onclick="window.close()">ปิดหน้านี้</button>' +
        '<button class="btn-print" onclick="window.print()">พิมพ์อีกครั้ง</button>' +
        '</div>' +
        '<table>' +
        '<thead><tr>' +
        '<th>ลำดับ</th><th>เดือน</th><th>จำนวนผู้ชำระ</th>' +
        '<th>ยอดรวม (บาท)</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        `</table>` +
        `<div class="report-footer">เอกสารนี้สร้างโดยระบบ GOOD GOV &mdash; ${orgName}</div>` +
        `</body></html>`;

    var w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(html);
    w.document.close();
    w.onload = function() {
        setTimeout(function() { w.print(); }, 600);
    };
}

// ============================================
// ALL REVENUE PDF REPORT
// ============================================
function exportAllPDF() {
    const orgName = getOrgNamePDF();
    var payments = getWastePayments();
    var customers = getWasteCustomers();
    var allPayments = window.currentFilteredAllPayments || payments.filter(function(p) { return p.status === 'completed'; });

    var totalAmount = allPayments.reduce(function(s,p){ return s + p.amount; }, 0);

    // Build table rows
    var rowsHtml = '';
    var sumDebt = 0, sumRegular = 0, sumAdvance = 0, sumTotal = 0;

    if (allPayments.length === 0) {
        rowsHtml = '<tr><td colspan="13" class="text-center" style="padding:30px;color:#999;">ไม่มีรายการชำระในระบบ</td></tr>';
    } else {
        allPayments.forEach(function(p, idx) {
            var cust = customers.find(function(c){ return c.id === p.customer_id; });
            var houseNo = p.house_no || (cust ? cust.house_no : '-');
            var moo = cust ? cust.moo : '-';
            var monthsPaid = Array.isArray(p.months_paid) ? p.months_paid : [p.months_paid || '-'];
            var feePerMonth = cust ? cust.fee : (monthsPaid.length > 0 ? Math.round(p.amount / monthsPaid.length) : p.amount);

            var rowTotal = p.amount;
            var cats = calculatePaymentCategories(p.date, monthsPaid, feePerMonth, rowTotal);
            var debtAmt = cats.debt;
            var regularAmt = cats.regular;
            var advanceAmt = cats.advance;

            sumDebt += debtAmt;
            sumRegular += regularAmt;
            sumAdvance += advanceAmt;
            sumTotal += rowTotal;

            rowsHtml += '<tr>' +
                '<td class="text-center nowrap">' + (idx + 1) + '</td>' +
                '<td class="text-center nowrap">' + (p.date || '-') + '</td>' +
                '<td class="nowrap">' + (p.receipt_no || '-') + '</td>' +
                '<td class="nowrap">' + (p.elaas_receipt_no || '-') + '</td>' +
                '<td>' + (p.customer_name || '-') + '</td>' +
                '<td class="text-center nowrap">' + houseNo + '</td>' +
                '<td class="text-center nowrap">' + moo + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(debtAmt) + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(regularAmt) + '</td>' +
                '<td class="text-right nowrap">' + fmtMoneyPDF(advanceAmt) + '</td>' +
                '<td class="text-center nowrap">' + formatPaymentMethodPDF(p.method) + '</td>' +
                '<td class="text-right fw-bold nowrap">' + fmtMoneyPDF(rowTotal) + '</td>' +
                '<td>' + (p.staff || '-') + '</td>' +
                '</tr>';
        });

        // Summary row
        rowsHtml += '<tr class="summary-row">' +
            '<td colspan="7" class="text-center fw-bold">รวม</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumDebt) + '</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumRegular) + '</td>' +
            '<td class="text-right nowrap">' + fmtMoneyPDF(sumAdvance) + '</td>' +
            '<td></td>' +
            '<td class="text-right fw-bold nowrap">' + fmtMoneyPDF(sumTotal) + '</td>' +
            '<td></td>' +
            '</tr>';
    }

    var html = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>รายงานค่าขยะทั้งหมด</title>' +
        getPrintStyles() + '</head><body>' +
        '<div class="report-header">' +
        '<h1>ข้อมูลการชำระค่าขยะทั้งหมดในระบบ</h1>' +
        '<p class="total-highlight">จำนวนเงินที่ชำระทั้งหมด ' + fmtMoneyPDF(totalAmount) + ' บาท</p>' +
        '</div>' +
        '<div class="print-actions">' +
        '<button class="btn-close-win" onclick="window.close()">ปิดหน้านี้</button>' +
        '<button class="btn-print" onclick="window.print()">พิมพ์อีกครั้ง</button>' +
        '</div>' +
        '<table>' +
        '<thead><tr>' +
        '<th style="width:3.5%;">ลำดับ</th>' +
        '<th style="width:7%;">วันที่</th>' +
        '<th style="width:9%;">เลขที่ใบเสร็จ</th>' +
        '<th style="width:9%;">เลขที่ใบเสร็จ<br>E-Laas</th>' +
        '<th style="width:15.5%;">ชื่อลูกค้า</th>' +
        '<th style="width:7%;">บ้านเลขที่</th>' +
        '<th style="width:3.5%;">หมู่ที่</th>' +
        '<th style="width:6%;">รับชำระ<br>ลูกหนี้</th>' +
        '<th style="width:6%;">รับปกติ</th>' +
        '<th style="width:6%;">รับล่วงหน้า</th>' +
        '<th style="width:7.5%;">วิธีชำระ</th>' +
        '<th style="width:6%;">รวม</th>' +
        '<th style="width:14%;">เจ้าหน้าที่รับชำระ</th>' +
        '</tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        `</table>` +
        `<div class="report-footer">เอกสารนี้สร้างโดยระบบ GOOD GOV &mdash; ${orgName}</div>` +
        `</body></html>`;

    var w = window.open('', '_blank', 'width=1100,height=750');
    w.document.write(html);
    w.document.close();
    w.onload = function() {
        setTimeout(function() { w.print(); }, 600);
    };
}

// ============================================
// SMART EXPORT — detect active tab
// ============================================
function exportCurrentTabPDF() {
    var allTab = document.querySelector('#tabAll');
    var dailyTab = document.querySelector('#tabDaily');
    var monthlyTab = document.querySelector('#tabMonthly');

    if (allTab && allTab.classList.contains('active')) {
        exportAllPDF();
    } else if (dailyTab && dailyTab.classList.contains('active')) {
        exportDailyPDF();
    } else if (monthlyTab && monthlyTab.classList.contains('active')) {
        exportMonthlyPDF();
    } else {
        Swal.fire({
            title: 'เลือกรายงานที่ต้องการ',
            icon: 'question',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'รายงานทั้งหมด',
            denyButtonText: 'รายงานรายเดือน',
            cancelButtonText: 'ยกเลิก',
            confirmButtonColor: '#1a56db',
            denyButtonColor: '#059669'
        }).then(function(result) {
            if (result.isConfirmed) exportAllPDF();
            else if (result.isDenied) exportMonthlyPDF();
        });
    }
}
