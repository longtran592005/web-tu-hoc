/**
 * Sinh tệp PDF mẫu cho trình xem tài liệu (mốc 2).
 *
 * Vì môi trường demo chạy offline, PDF mẫu được tạo ngay trong repo thay vì tải
 * từ CDN. Tệp này là PDF 1.4 hợp lệ (đủ để react-pdf/pdf.js render 26 trang),
 * nội dung là các trang bài giảng ASCII đơn giản.
 *
 * Chạy: node scripts/generate-sample-pdf.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(here, '../public/sample/tai-lieu-mau.pdf');

const PAGE_COUNT = 26;

/** Escape chuỗi theo cú pháp literal string của PDF */
function escapeText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** Nội dung từng trang: tiêu đề + các dòng văn bản */
function pageLines(pageNumber) {
  const heading = `Sample course handout - AI Learning Hub (page ${pageNumber}/${PAGE_COUNT})`;
  const lines = [
    { text: heading, font: 'F1', size: 16, gap: 26 },
    { text: 'Faculty of Engineering and Technology - Thai Binh University', font: 'F1', size: 11, gap: 24 },
    { text: `Section ${Math.ceil(pageNumber / 4)} - Lesson notes`, font: 'F1', size: 13, gap: 24 },
  ];

  const body = [
    'Objective: understand the data structure, its operations and complexity.',
    'Key idea: every operation is analysed by worst-case time complexity.',
    'Example: inserting at the head of a linked list runs in O(1) time.',
    'Warning: always keep a temporary pointer before freeing memory.',
    'Tip: draw the pointers on paper before writing the code.',
  ];
  body.forEach((text) => lines.push({ text, font: 'F1', size: 12, gap: 20 }));

  lines.push({ text: 'Code listing (C):', font: 'F1', size: 12, gap: 22 });
  [
    '#include <stdio.h>',
    '#include <stdlib.h>',
    '',
    'typedef struct Node {',
    '    int data;',
    '    struct Node *next;',
    '} Node;',
    '',
    'Node *push_front(Node *head, int value) {',
    '    Node *node = malloc(sizeof(Node));',
    '    if (node == NULL) return head;',
    '    node->data = value;',
    '    node->next = head;',
    '    return node;',
    '}',
  ].forEach((text) => lines.push({ text: text === '' ? ' ' : text, font: 'F2', size: 10, gap: 14 }));

  return lines;
}

function contentStream(pageNumber) {
  let y = 760;
  let out = '';
  pageLines(pageNumber).forEach((line) => {
    out += `BT /${line.font} ${line.size} Tf 64 ${y} Td (${escapeText(line.text)}) Tj ET\n`;
    y -= line.gap;
  });
  return out;
}

/* ---------------------------- Dựng cấu trúc PDF ---------------------------- */

const objects = [];
function addObject(body) {
  objects.push(body);
  return objects.length; // số thứ tự object (1-based)
}

const catalogId = addObject('<< /Type /Catalog /Pages 2 0 R >>');
// object 2 (Pages) được chèn sau khi biết id các trang → giữ chỗ
objects.push(''); // placeholder index 1 → id 2

const fontHelveticaId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
const fontCourierId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');

const pageIds = [];
for (let page = 1; page <= PAGE_COUNT; page += 1) {
  const content = contentStream(page);
  const contentId = addObject(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
  const pageId = addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
      `/Resources << /Font << /F1 ${fontHelveticaId} 0 R /F2 ${fontCourierId} 0 R >> >> ` +
      `/Contents ${contentId} 0 R >>`,
  );
  pageIds.push(pageId);
}

objects[1] =
  `<< /Type /Pages /Count ${PAGE_COUNT} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Parent ${catalogId} 0 R >>`;

/* ------------------------------- Ghi tệp PDF ------------------------------- */

const chunks = [];
let offset = 0;
function push(text) {
  const buffer = Buffer.from(text, 'latin1');
  chunks.push(buffer);
  offset += buffer.length;
}

let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
push(pdf);
pdf = '';

const xrefOffsets = [];
objects.forEach((body, index) => {
  xrefOffsets.push(offset);
  push(`${index + 1} 0 obj\n${body}\nendobj\n`);
});

const xrefStart = offset;
let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
xrefOffsets.forEach((value) => {
  xref += `${String(value).padStart(10, '0')} 00000 n \n`;
});
xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
push(xref);

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, Buffer.concat(chunks));
console.log(`Đã tạo ${outputPath} (${PAGE_COUNT} trang, ${Buffer.concat(chunks).length} bytes)`);
