const ALLOWED_TAGS = new Set([
    'BR', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
    'P', 'B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'IMG',
]);

export function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function isSafeImageSrc(src) {
    const s = String(src || '').trim();
    return s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/storage/');
}

function sanitizeNode(node, outDoc) {
    if (node.nodeType === Node.TEXT_NODE) {
        return outDoc.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
    }

    const tag = node.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
        return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
        const frag = outDoc.createDocumentFragment();
        for (const child of Array.from(node.childNodes)) {
            const clean = sanitizeNode(child, outDoc);
            if (clean) frag.appendChild(clean);
        }
        return frag;
    }

    const el = outDoc.createElement(tag.toLowerCase());
    if (tag === 'IMG') {
        const src = node.getAttribute('src') || '';
        if (!isSafeImageSrc(src)) return null;
        el.setAttribute('src', src.trim());
        el.setAttribute('alt', node.getAttribute('alt') || 'Gambar soal');
        el.setAttribute('class', 'td-q-img');
        el.setAttribute('loading', 'lazy');
        return el;
    }

    if (tag === 'TH' || tag === 'TD') {
        const colspan = parseInt(node.getAttribute('colspan') || '', 10);
        const rowspan = parseInt(node.getAttribute('rowspan') || '', 10);
        if (colspan > 1 && colspan <= 20) el.setAttribute('colspan', String(colspan));
        if (rowspan > 1 && rowspan <= 20) el.setAttribute('rowspan', String(rowspan));
    }

    for (const child of Array.from(node.childNodes)) {
        const clean = sanitizeNode(child, outDoc);
        if (clean) el.appendChild(clean);
    }

    if (tag === 'TABLE') {
        const wrap = outDoc.createElement('div');
        wrap.className = 'td-table-wrap td-q-table-wrap';
        el.className = 'td-q-table';
        wrap.appendChild(el);
        return wrap;
    }

    return el;
}

/**
 * Safely renders rich question/explanation text supporting allowlisted HTML tags (tables, lists, br, img)
 * while converting plain-text newlines into line breaks and stripping any executable script or unsafe attributes.
 */
export function renderSafeRichText(raw) {
    const str = String(raw ?? '');
    if (!str) return '';

    const looksLikeHtml = /<(table|br|p|b|strong|i|em|ul|ol|li|img)\b/i.test(str);
    if (!looksLikeHtml) {
        return escapeHtml(str).replace(/\r?\n/g, '<br>');
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${str}</div>`, 'text/html');
    const outDoc = document.implementation.createHTMLDocument('');
    const container = outDoc.createElement('div');
    const sourceRoot = doc.body.firstElementChild;
    if (!sourceRoot) {
        return escapeHtml(str).replace(/\r?\n/g, '<br>');
    }

    for (const child of Array.from(sourceRoot.childNodes)) {
        const clean = sanitizeNode(child, outDoc);
        if (clean) container.appendChild(clean);
    }
    return container.innerHTML;
}
