import PDFDocument from 'pdfkit';

export function sanitizePdfFilename(code, fallback = 'Faculty') {
  const raw = typeof code === 'string' && code.trim() ? code.trim() : fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${cleaned || 'Faculty'}-Timetable.pdf`;
}

export function toPdfSafeText(value) {
  if (value === null || value === undefined) return '';
  let text = String(value)
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ');

  // Built-in PDFKit Helvetica only supports WinAnsi/Latin-1 cleanly; strip unsupported glyphs (e.g. Tamil)
  text = text.replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
  // Clean up leftover leading/duplicate slashes or pipes when a Tamil prefix was stripped
  text = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s/|:-]+/, '')
    .replace(/[\s/|:-]+$/, '')
    .trim();
  return text;
}

export async function generateFacultyTimetablePdf(pdfData) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 32,
      info: {
        Title: toPdfSafeText(`${pdfData?.collegeTitle || 'Faculty Timetable'} - ${pdfData?.facultyCode || ''}`),
        Author: 'TimeTableGenerater',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => {
      const buffer = Buffer.concat(chunks);
      resolve({
        filename: sanitizePdfFilename(pdfData?.facultyCode),
        buffer,
        base64: buffer.toString('base64'),
      });
    });

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const marginX = 32;
    const contentWidth = pageWidth - marginX * 2;
    const startY = 30;

    // 1. Indigo Header Banner
    const headerHeight = 58;
    doc.roundedRect(marginX, startY, contentWidth, headerHeight, 8).fill('#4f46e5');
    doc
      .fillColor('#c7d2fe')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('FACULTY TIMETABLE', marginX + 18, startY + 13, {
        width: contentWidth - 36,
        lineBreak: false,
      });
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(toPdfSafeText(pdfData?.collegeTitle || 'College Timetable'), marginX + 18, startY + 27, {
        width: contentWidth - 36,
        lineBreak: false,
        ellipsis: true,
      });

    // 2. Faculty Metadata Bar
    const metaY = startY + headerHeight + 12;
    const metaHeight = 36;
    doc
      .roundedRect(marginX, metaY, contentWidth, metaHeight, 6)
      .fillAndStroke('#f8fafc', '#cbd5e1');

    const facultyLabel = `${toPdfSafeText(pdfData?.facultyName)} (${toPdfSafeText(pdfData?.facultyCode)})`;
    const deptLabel = toPdfSafeText(pdfData?.department || '-');
    const totalPeriods = String(pdfData?.totalPeriods ?? 0);

    doc.fillColor('#475569').font('Helvetica-Bold').fontSize(8.5);
    doc.text('FACULTY', marginX + 14, metaY + 7);
    doc.text('DEPARTMENT', marginX + 275, metaY + 7);
    doc.text('TOTAL PERIODS / WEEK', marginX + contentWidth - 155, metaY + 7, {
      width: 140,
      align: 'right',
    });

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
    doc.text(facultyLabel, marginX + 14, metaY + 19, {
      width: 245,
      lineBreak: false,
      ellipsis: true,
    });
    doc.text(deptLabel, marginX + 275, metaY + 19, {
      width: contentWidth - 445,
      lineBreak: false,
      ellipsis: true,
    });
    doc.fillColor('#4338ca').text(totalPeriods, marginX + contentWidth - 155, metaY + 19, {
      width: 140,
      align: 'right',
      lineBreak: false,
    });

    // 3. Timetable Grid
    const columns = Array.isArray(pdfData?.columns) ? pdfData.columns : [];
    const rows = Array.isArray(pdfData?.rows) ? pdfData.rows : [];
    const tableY = metaY + metaHeight + 14;
    const headerRowH = 34;
    const footerReserve = 30;
    const availableTableH = Math.max(180, pageHeight - tableY - 32 - footerReserve);
    const bodyRowH = Math.min(72, Math.max(46, Math.floor((availableTableH - headerRowH) / Math.max(1, rows.length))));

    const dayColW = 54;
    const breakColW = 24;
    const periodCount = columns.filter((c) => c.kind === 'period').length || 1;
    const breakCount = columns.filter((c) => c.kind === 'break').length;
    const periodColW = (contentWidth - dayColW - breakCount * breakColW) / periodCount;

    const colX = [];
    const colW = [];
    let curX = marginX + dayColW;
    for (const col of columns) {
      const w = col.kind === 'break' ? breakColW : periodColW;
      colX.push(curX);
      colW.push(w);
      curX += w;
    }

    // Table Header: Day column
    doc.rect(marginX, tableY, dayColW, headerRowH).fillAndStroke('#e2e8f0', '#94a3b8');
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('DAY', marginX, tableY + 12, { width: dayColW, align: 'center', lineBreak: false });

    // Table Header: Period & Break columns
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      const x = colX[i];
      const w = colW[i];
      if (col.kind === 'break') {
        doc.rect(x, tableY, w, headerRowH).fillAndStroke('#e2e8f0', '#94a3b8');
        doc
          .fillColor('#475569')
          .font('Helvetica-Bold')
          .fontSize(6.5)
          .text(toPdfSafeText(col.label).toUpperCase().slice(0, 5), x, tableY + 13, {
            width: w,
            align: 'center',
            lineBreak: false,
          });
      } else {
        doc.rect(x, tableY, w, headerRowH).fillAndStroke('#f1f5f9', '#94a3b8');
        doc
          .fillColor('#0f172a')
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(toPdfSafeText(col.label), x + 2, tableY + 7, {
            width: w - 4,
            align: 'center',
            lineBreak: false,
          });
        doc
          .fillColor('#64748b')
          .font('Helvetica')
          .fontSize(6.8)
          .text(`${toPdfSafeText(col.startTime)}-${toPdfSafeText(col.endTime)}`, x + 1, tableY + 19, {
            width: w - 2,
            align: 'center',
            lineBreak: false,
          });
      }
    }

    // Draw Break vertical merged columns once
    const bodyTopY = tableY + headerRowH;
    const totalBodyH = rows.length * bodyRowH;
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (col.kind !== 'break') continue;
      const x = colX[i];
      const w = colW[i];
      doc.rect(x, bodyTopY, w, totalBodyH).fillAndStroke('#f8fafc', '#94a3b8');
      doc.save();
      doc.translate(x + w / 2 + 3, bodyTopY + totalBodyH / 2);
      doc.rotate(-90);
      doc
        .fillColor('#64748b')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(toPdfSafeText(col.label).toUpperCase(), -totalBodyH / 2, -5, {
          width: totalBodyH,
          align: 'center',
          lineBreak: false,
        });
      doc.restore();
    }

    // Body rows
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const y = bodyTopY + rIdx * bodyRowH;

      // Day cell
      doc.rect(marginX, y, dayColW, bodyRowH).fillAndStroke('#f1f5f9', '#94a3b8');
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(toPdfSafeText(row?.day).toUpperCase(), marginX, y + bodyRowH / 2 - 5, {
          width: dayColW,
          align: 'center',
          lineBreak: false,
        });

      const cells = Array.isArray(row?.cells) ? row.cells : [];
      for (let cIdx = 0; cIdx < columns.length; cIdx++) {
        const col = columns[cIdx];
        if (col.kind === 'break') continue;
        const cell = cells[cIdx];
        if (!cell || cell.kind === 'skip') continue;

        const x = colX[cIdx];
        const span = Math.max(1, Number(cell.colSpan) || 1);
        let mergedW = 0;
        for (let s = 0; s < span && cIdx + s < colW.length; s++) {
          mergedW += colW[cIdx + s];
        }

        if (cell.kind === 'empty') {
          doc.rect(x, y, mergedW, bodyRowH).fillAndStroke('#ffffff', '#cbd5e1');
          doc
            .fillColor('#94a3b8')
            .font('Helvetica')
            .fontSize(10)
            .text('-', x, y + bodyRowH / 2 - 5, {
              width: mergedW,
              align: 'center',
              lineBreak: false,
            });
          continue;
        }

        if (cell.kind === 'class') {
          const isMerged = span > 1;
          doc
            .rect(x, y, mergedW, bodyRowH)
            .fillAndStroke(isMerged ? '#e0e7ff' : '#eef2ff', '#a5b4fc');

          const padX = 4;
          const innerW = Math.max(10, mergedW - padX * 2);
          const subName = toPdfSafeText(cell.subjectName) || toPdfSafeText(cell.subjectCode);
          const codeLine = cell.spanBadge
            ? `${toPdfSafeText(cell.subjectCode)} | ${toPdfSafeText(cell.spanBadge)}`
            : toPdfSafeText(cell.subjectCode);
          const secLine = toPdfSafeText(cell.sectionLabel);
          const roomLine = `Room: ${toPdfSafeText(cell.roomLabel)}`;

          let textY = y + 5;
          doc.fillColor('#1e1b4b').font('Helvetica-Bold').fontSize(isMerged ? 8 : 7.2);
          doc.text(subName, x + padX, textY, {
            width: innerW,
            height: 20,
            ellipsis: true,
          });
          textY += isMerged ? 16 : 18;

          doc.fillColor('#4338ca').font('Helvetica-Bold').fontSize(6.6);
          doc.text(codeLine, x + padX, textY, {
            width: innerW,
            lineBreak: false,
            ellipsis: true,
          });
          textY += 10;

          if (secLine) {
            doc.fillColor('#334155').font('Helvetica-Bold').fontSize(6.3);
            doc.text(secLine, x + padX, textY, {
              width: innerW,
              lineBreak: false,
              ellipsis: true,
            });
            textY += 9;
          }

          doc.fillColor('#475569').font('Helvetica').fontSize(6.3);
          doc.text(roomLine, x + padX, Math.min(textY, y + bodyRowH - 11), {
            width: innerW,
            lineBreak: false,
            ellipsis: true,
          });
          continue;
        }

        if (cell.kind === 'multi') {
          doc.rect(x, y, mergedW, bodyRowH).fillAndStroke('#fef2f2', '#f87171');
          const items = Array.isArray(cell.items) ? cell.items : [];
          let textY = y + 4;
          for (const item of items.slice(0, 3)) {
            doc.fillColor('#991b1b').font('Helvetica-Bold').fontSize(6.2);
            doc.text(
              `${toPdfSafeText(item.subjectCode)} - ${toPdfSafeText(item.roomLabel)}`,
              x + 3,
              textY,
              { width: mergedW - 6, lineBreak: false, ellipsis: true }
            );
            textY += 9;
          }
        }
      }
    }

    // 4. Footer
    const footerY = Math.min(pageHeight - 28, bodyTopY + totalBodyH + 14);
    doc
      .fillColor('#64748b')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Generated by TimeTableGenerater - College Timetable Generator',
        marginX,
        footerY,
        { width: contentWidth, align: 'center', lineBreak: false }
      );

    doc.end();
  });
}
