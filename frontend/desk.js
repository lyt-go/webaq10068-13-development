// 现场简报编辑台：本机保存草稿、发布，并导出可供接收人离线打开的交接文件。
// 本模块不依赖 Vue 应用，只在编辑台页面（desk.html）里跑。
import { renderBulletin, sanitizeBulletin } from './bulletin.js';

// 旧版只存一段正文字符串；这里升级成「简报列表 + 交接记录」，读到时做一次兼容迁移。
const STORAGE_KEY = 'field-bulletin';
const DEFAULT_BODY = '<p>北岭步道开放</p>';

const briefList = document.querySelector('#brief-items');
const handoffList = document.querySelector('#handoff-items');
const titleInput = document.querySelector('#title');
const draft = document.querySelector('#draft');
const article = document.querySelector('#published');
const status = document.querySelector('#status');
const receiptInput = document.querySelector('#receipt-file');
const receiptMessage = document.querySelector('#receipt-message');

const params = new URLSearchParams(location.search);
let state = readState();
let currentId = params.get('id') && findBrief(params.get('id')) ? params.get('id') : latestBrief()?.id ?? newBriefId();
if (!findBrief(currentId)) {
  state.briefs.push({ id: currentId, title: '现场简报', body: DEFAULT_BODY, updatedAt: Date.now() });
  writeState();
}

titleInput.value = currentBrief().title;
draft.value = currentBrief().body;
render();

function newBriefId() {
  return `brief-${Date.now()}`;
}

function findBrief(id) {
  return state.briefs.find((brief) => brief.id === id);
}

function latestBrief() {
  return [...state.briefs].sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

function currentBrief() {
  return findBrief(currentId);
}

function readState() {
  const empty = { version: 1, briefs: [], handoffs: [] };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return empty;
    // 旧版存的是裸正文，不是合法 JSON：整串正文就是一版简报。
    const migrated = () => ({
      version: 1,
      briefs: [{ id: 'brief-legacy', title: '现场简报', body: raw, updatedAt: Date.now() }],
      handoffs: [],
    });
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return migrated();
      const briefs = Array.isArray(parsed.briefs) ? parsed.briefs : [];
      const handoffs = Array.isArray(parsed.handoffs) ? parsed.handoffs : [];
      if (!briefs.length) {
        briefs.push({ id: 'brief-legacy', title: '现场简报', body: DEFAULT_BODY, updatedAt: Date.now() });
      }
      return {
        version: 1,
        briefs: briefs.map((brief) => ({
          id: String(brief.id),
          title: String(brief.title ?? '现场简报'),
          body: String(brief.body ?? ''),
          updatedAt: Number(brief.updatedAt) || Date.now(),
        })),
        handoffs: handoffs.map((record) => ({
          id: String(record.id),
          briefId: String(record.briefId ?? ''),
          title: String(record.title ?? '现场简报'),
          body: String(record.body ?? ''),
          createdAt: Number(record.createdAt) || Date.now(),
          signed: Array.isArray(record.signed)
            ? record.signed.map((receipt) => ({
                reader: String(receipt.reader ?? ''),
                signed_at: String(receipt.signed_at ?? ''),
                importedAt: Number(receipt.importedAt) || Date.now(),
              }))
            : [],
        })),
      };
    } catch {
      return migrated();
    }
}

function writeState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function note(target, text, ok = false) {
  target.textContent = text;
  target.classList.toggle('ok', ok);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function heading(text) {
  const match = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(text);
  if (!match) return '';
  return match[1].replace(/<[^>]+>/g, '').trim();
}

function displayTitle(brief) {
  return brief.title.trim() || heading(brief.body) || '现场简报';
}

function briefLabel(brief) {
  const peeks = sanitizeBulletin(brief.body).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return peeks.length > 36 ? `${peeks.slice(0, 36)}…` : peeks || '（空正文）';
}

function when(value) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

// 交接文件是一份完全自包含的 HTML：正文清洗后直接写进去，接收人无需登录也能离线打开。
function buildHandoff(title, record) {
  const body = record.body;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>${escapeHtml(title)} · 简报交接</title>
<style>
  body { margin: 0; background: #f6f8fb; color: #1f2937; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; }
  main { max-width: 720px; margin: 40px auto; background: #fff; border: 1px solid #d8dee6; border-radius: 12px; padding: 28px 32px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .meta { color: #64748b; font-size: 13px; margin-bottom: 20px; }
  article { line-height: 1.8; font-size: 15px; }
  .receipt { margin-top: 28px; padding-top: 20px; border-top: 1px solid #e2e8f0; }
  .receipt h2 { font-size: 16px; margin: 0 0 12px; }
  .receipt label { display: block; margin-bottom: 10px; font-size: 13px; color: #64748b; }
  .receipt input { display: block; width: 100%; box-sizing: border-box; margin-top: 4px; border: 1px solid #d8dee6; border-radius: 6px; padding: 8px; font: inherit; }
  .receipt button { border: 1px solid #1f6feb; background: #1f6feb; color: #fff; border-radius: 6px; padding: 8px 16px; font: inherit; cursor: pointer; }
  #receipt-result { font-size: 13px; color: #15803d; margin-top: 10px; }
  #receipt-result[hidden] { display: none; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(title)}</h1>
  <p class="meta">现场简报交接文件 · 交接编号 ${escapeHtml(record.id)} · 导出时间 ${escapeHtml(when(record.createdAt))}</p>
  <article aria-label="简报正文">${body}</article>
  <section class="receipt" aria-label="签阅回执">
    <h2>签阅回执</h2>
    <form id="receipt-form">
      <input type="hidden" name="handoff" value="${escapeHtml(record.id)}">
      <label>接收人<input name="reader" required autocomplete="name"></label>
      <label>签阅时间<input name="signed_at" type="datetime-local" required></label>
      <button type="submit">签阅</button>
    </form>
    <p id="receipt-result" hidden></p>
  </section>
</main>
<script>
  (function () {
    var form = document.querySelector('#receipt-form');
    var result = document.querySelector('#receipt-result');
    // 钉住交接编号：接收人改了表单字段或直接改 URL，回执也只认这个文件自己的编号。
    var handoffId = ${JSON.stringify(record.id)};
    form.elements.handoff.value = handoffId;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var reader = form.elements.reader.value.trim();
      if (!reader) return;
      var receipt = {
        type: 'bulletin-read-receipt',
        handoff: handoffId,
        reader: reader,
        signed_at: form.elements.signed_at.value || new Date().toISOString(),
      };
      var data = JSON.stringify(receipt, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'receipt-' + handoffId + '.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      result.hidden = false;
      result.textContent = '已签阅，回执文件已下载，请带回编辑台录入。';
    });
  })();
</script>
</body>
</html>`;
}

function slug(value) {
  return String(value).replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function render() {
  renderBulletin(article, currentBrief().body);
  renderBriefs();
  renderHandoffs();
}

function renderBriefs() {
  briefList.replaceChildren();
  const briefs = [...state.briefs].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const brief of briefs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `brief-item${brief.id === currentId ? ' active' : ''}`;
    button.dataset.testid = `brief-${brief.id}`;
    button.innerHTML = `<span>${escapeHtml(displayTitle(brief))}</span><small>${escapeHtml(briefLabel(brief))}</small>`;
    button.addEventListener('click', () => {
      currentId = brief.id;
      titleInput.value = brief.title;
      draft.value = brief.body;
      render();
    });
    briefList.append(button);
  }
}

// 同一份简报可以导出多次交接：每次单独记一条，签阅也只记在对应的那条上。
function renderHandoffs() {
  handoffList.replaceChildren();
  const records = [...state.handoffs].sort((a, b) => b.createdAt - a.createdAt);
  if (!records.length) {
    const empty = document.createElement('p');
    empty.className = 'status';
    empty.textContent = '还没有交接记录。';
    handoffList.append(empty);
    return;
  }
  for (const record of records) {
    const row = document.createElement('div');
    row.className = 'handoff-row';
    row.dataset.testid = `handoff-${record.id}`;
    const receipt = record.signed[0];
    row.innerHTML = `
      <span>${escapeHtml(record.title)}</span>
      <span class="status">${escapeHtml(briefLabel(record))}</span>
      <span class="status">${escapeHtml(record.id)} · 交接于 ${escapeHtml(when(record.createdAt))}</span>
      ${receipt
        ? `<span class="badge signed" data-testid="signed-${record.id}">已签阅</span>
           <span class="status">${escapeHtml(receipt.reader)} · ${escapeHtml(receipt.signed_at)}</span>`
        : `<span class="badge pending">待签阅</span>`}
    `;
    handoffList.append(row);
  }
}

titleInput.addEventListener('input', () => {
  currentBrief().title = titleInput.value;
});
draft.addEventListener('input', () => {
  currentBrief().body = draft.value;
  renderBulletin(article, draft.value);
});

document.querySelector('#save').addEventListener('click', () => {
  const brief = currentBrief();
  brief.title = titleInput.value;
  brief.body = draft.value;
  brief.updatedAt = Date.now();
  writeState();
  render();
  note(status, '简报已保存。', true);
});

document.querySelector('#export-handoff').addEventListener('click', () => {
  const brief = currentBrief();
  brief.title = titleInput.value;
  brief.body = draft.value;
  // 导出那一刻的正文就是交接正文：之后编辑台再改，也不会影响已经导出的文件。
  // 交接正文与文件保持一致，先清洗掉审阅批注等不进读者视图的内容。
  const record = {
    id: `handoff-${Date.now()}`,
    briefId: brief.id,
    title: displayTitle(brief),
    body: sanitizeBulletin(brief.body),
    createdAt: Date.now(),
    signed: [],
  };
  state.handoffs.push(record);
  writeState();
  download(`brief-${slug(record.title)}-${slug(record.id)}.html`, buildHandoff(record.title, record), 'text/html;charset=utf-8');
  render();
  note(status, '交接文件已导出，可离线打开。', true);
});

document.querySelector('#new-brief').addEventListener('click', () => {
  currentId = newBriefId();
  state.briefs.push({ id: currentId, title: '现场简报', body: DEFAULT_BODY, updatedAt: Date.now() });
  writeState();
  titleInput.value = '现场简报';
  draft.value = DEFAULT_BODY;
  render();
  note(status, '已新建简报。', true);
});

// 录入回执：只认本机交接记录里的编号；同一份回执重复录入不会多出一笔签阅。
receiptInput.addEventListener('change', async () => {
  receiptMessage.classList.remove('ok');
  const file = receiptInput.files?.[0];
  if (!file) return;
  try {
    const receipt = JSON.parse(await file.text());
    if (!receipt || receipt.type !== 'bulletin-read-receipt') {
      throw new Error('不是有效的签阅回执文件');
    }
    const record = state.handoffs.find((item) => item.id === String(receipt.handoff));
    if (!record) throw new Error('没有找到这份交接文件');
    const dup = record.signed.some(
      (item) => item.reader === String(receipt.reader) && item.signed_at === String(receipt.signed_at),
    );
    if (dup) {
      note(receiptMessage, '这份回执已经录入过了，没有新增签阅。', true);
      return;
    }
    record.signed.push({
      reader: String(receipt.reader ?? ''),
      signed_at: String(receipt.signed_at ?? ''),
      importedAt: Date.now(),
    });
    writeState();
    render();
    note(receiptMessage, '回执已录入，交接记录已更新。', true);
  } catch (error) {
    note(receiptMessage, error instanceof Error ? error.message : '回执录入失败');
  } finally {
    receiptInput.value = '';
  }
});
