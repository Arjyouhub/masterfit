/**
 * Generates a high-resolution Official Fee Receipt JPG image on an offscreen HTML5 Canvas
 * and provides helpers to share (Web Share API with file) or download as .jpg.
 */

const formatMonthLabel = (ym) => {
  if (!ym || typeof ym !== 'string') return ym || '';
  const match = ym.match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = parseInt(match[2], 10) - 1;
  return idx >= 0 && idx < 12 ? `${months[idx]} ${match[1]}` : ym;
};

const drawRoundedRect = (ctx, x, y, w, h, r) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

export async function generateReceiptJpgBlob(receipt, options = {}) {
  if (!receipt) throw new Error('Receipt data is required');

  const formatFeeMonth = options.formatFeeMonth || formatMonthLabel;
  const batchName = options.batchName || receipt.batchName || receipt.batch || '';

  const breakdown = Array.isArray(receipt.breakdown) && receipt.breakdown.length > 0
    ? receipt.breakdown
    : [{
        feeMonth: receipt.feeMonth || '',
        feeType: receipt.feeType || 'monthly',
        amount: receipt.amountPaid ?? receipt.totalAmount ?? 0,
        description: receipt.feeType === 'admission'
          ? 'Admission Fee'
          : (receipt.feeMonth ? `${formatFeeMonth(receipt.feeMonth)} Fee` : 'Monthly Fee')
      }];

  const feeMonths = Array.from(
    new Set(breakdown.filter((b) => b.feeMonth).map((b) => formatFeeMonth(b.feeMonth)))
  );
  const feeMonthDisplay = feeMonths.length > 0
    ? feeMonths.join(', ')
    : (receipt.feeMonth ? formatFeeMonth(receipt.feeMonth) : '');

  const infoRows = [
    { label: 'Student Name', value: receipt.studentName || 'Student', bold: true },
    ...(feeMonthDisplay ? [{ label: 'Fee Month', value: feeMonthDisplay, color: '#0369a1', bold: true }] : []),
    { label: 'Branch', value: receipt.branch || 'Main Dojo' },
    ...(batchName ? [{ label: 'Batch', value: batchName }] : []),
    { label: 'Payment Date', value: receipt.paymentDate || new Date().toISOString().slice(0, 10) },
    { label: 'Payment Mode', value: receipt.paymentMethod || 'Cash' },
    ...(receipt.transactionRef ? [{ label: 'Txn Ref / UTR', value: receipt.transactionRef }] : [])
  ];

  // Dynamic height calculation
  const width = 760;
  const headerH = 132;
  const metaCardH = 74;
  const infoH = infoRows.length * 38 + 24;
  const breakdownH = breakdown.length * 36 + 56;
  const totalBoxH = receipt.balance > 0 ? 116 : 84;
  const footerH = 74;
  const padding = 32;
  const height = headerH + metaCardH + infoH + breakdownH + totalBoxH + footerH + padding * 2 + 24;

  const scale = 2; // 2x crisp retina export
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Outer crisp white background (JPG has no alpha)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Main Receipt Card
  const cardX = 24;
  const cardY = 24;
  const cardW = width - 48;
  const cardH = height - 48;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Header Banner (Dark Obsidian + Masterfit Red accent)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, headerH, 16);
  ctx.clip();
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, '#0b0f19');
  headerGrad.addColorStop(1, '#1a202c');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Red accent bar at bottom of header
  ctx.fillStyle = '#e50914';
  ctx.fillRect(cardX, cardY + headerH - 5, cardW, 5);
  ctx.restore();

  // Header Typography
  ctx.fillStyle = '#e50914';
  ctx.font = '900 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('MASTERFIT', cardX + 28, cardY + 52);

  const mfWidth = ctx.measureText('MASTERFIT').width;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(' MARTIAL ARTS ACADEMY', cardX + 28 + mfWidth, cardY + 52);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('OFFICIAL FEE PAYMENT RECEIPT', cardX + 28, cardY + 80);

  // PAID Badge in Header
  const badgeW = 92;
  const badgeH = 32;
  const badgeX = cardX + cardW - badgeW - 28;
  const badgeY = cardY + 34;
  ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 16);
  ctx.fill();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#4ade80';
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAID ✓', badgeX + badgeW / 2, badgeY + 21);
  ctx.textAlign = 'left';

  // Receipt Number & Date Strip
  let curY = cardY + headerH + 20;
  ctx.fillStyle = '#f1f5f9';
  drawRoundedRect(ctx, cardX + 24, curY, cardW - 48, metaCardH, 10);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('RECEIPT NUMBER', cardX + 42, curY + 26);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px Consolas, "Courier New", monospace';
  ctx.fillText(String(receipt.receiptNumber || 'N/A'), cardX + 42, curY + 52);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('PAYMENT DATE', cardX + cardW - 42, curY + 26);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(receipt.paymentDate || ''), cardX + cardW - 42, curY + 52);
  ctx.textAlign = 'left';

  curY += metaCardH + 22;

  // Student & Payment Info Rows
  infoRows.forEach((row, idx) => {
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(row.label, cardX + 28, curY + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.color || '#0f172a';
    ctx.font = `${row.bold ? '800' : 'bold'} 16px "Segoe UI", Arial, sans-serif`;
    ctx.fillText(String(row.value || ''), cardX + cardW - 28, curY + 22);
    ctx.textAlign = 'left';

    if (idx < infoRows.length - 1) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cardX + 28, curY + 34);
      ctx.lineTo(cardX + cardW - 28, curY + 34);
      ctx.stroke();
    }
    curY += 38;
  });

  curY += 14;

  // Fee Breakdown Box
  ctx.fillStyle = '#f8fafc';
  drawRoundedRect(ctx, cardX + 24, curY, cardW - 48, breakdownH, 10);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#e50914';
  ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText('FEE BREAKDOWN', cardX + 40, curY + 26);

  let bY = curY + 46;
  breakdown.forEach((item, idx) => {
    const desc = item.description || (item.feeType === 'admission'
      ? 'Admission Fee'
      : (item.feeMonth ? `${formatFeeMonth(item.feeMonth)} Fee` : 'Monthly Fee'));
    const amt = `₹${Number(item.amount || 0).toLocaleString('en-IN')}`;

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(desc, cardX + 40, bY + 14);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#15803d';
    ctx.font = '800 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText(amt, cardX + cardW - 40, bY + 14);
    ctx.textAlign = 'left';

    if (idx < breakdown.length - 1) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(cardX + 40, bY + 24);
      ctx.lineTo(cardX + cardW - 40, bY + 24);
      ctx.stroke();
    }
    bY += 36;
  });

  curY += breakdownH + 18;

  // Total Paid Summary Box
  ctx.fillStyle = '#f0fdf4';
  drawRoundedRect(ctx, cardX + 24, curY, cardW - 48, totalBoxH, 12);
  ctx.fill();
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#166534';
  ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Total Amount Paid', cardX + 42, curY + 48);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#15803d';
  ctx.font = '900 27px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`₹${Number(receipt.amountPaid || 0).toLocaleString('en-IN')}`, cardX + cardW - 42, curY + 51);

  if (receipt.balance > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Remaining Balance', cardX + 42, curY + 88);

    ctx.textAlign = 'right';
    ctx.font = '800 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`₹${Number(receipt.balance || 0).toLocaleString('en-IN')}`, cardX + cardW - 42, curY + 88);
  }
  ctx.textAlign = 'left';

  curY += totalBoxH + 20;

  // Dashed Footer Divider & Issued By
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(cardX + 24, curY);
  ctx.lineTo(cardX + cardW - 24, curY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Issued By: ${receipt.collectedBy || 'Academy Admin'}`, cardX + 28, curY + 28);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Thank you for training with Masterfit!', cardX + cardW - 28, curY + 28);
  ctx.textAlign = 'left';

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to generate receipt JPG image'));
      },
      'image/jpeg',
      0.95
    );
  });
}

export async function downloadReceiptJpg(receipt, options = {}) {
  const blob = await generateReceiptJpgBlob(receipt, options);
  const safeNum = String(receipt?.receiptNumber || 'Official').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Masterfit_Receipt_${safeNum}.jpg`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}

export async function shareReceiptJpg(receipt, options = {}) {
  const blob = await generateReceiptJpgBlob(receipt, options);
  const safeNum = String(receipt?.receiptNumber || 'Official').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Masterfit_Receipt_${safeNum}.jpg`;
  const file = new File([blob], fileName, { type: 'image/jpeg' });

  // Use native Web Share API with JPG file if supported (works on mobile WhatsApp / Share Sheet)
  if (typeof navigator !== 'undefined' && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    try {
      await navigator.share({
        files: [file],
        title: `Masterfit Fee Receipt #${receipt?.receiptNumber || ''}`,
        text: `Official Fee Receipt for ${receipt?.studentName || 'Student'} - ₹${Number(receipt?.amountPaid || 0).toLocaleString('en-IN')}`
      });
      return { shared: true, downloaded: false, fileName };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { shared: false, cancelled: true, fileName };
      }
      // Fall through to JPG download on share failure
    }
  }

  // Fallback for desktop browsers: download the JPG directly
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { shared: false, downloaded: true, fileName };
}
