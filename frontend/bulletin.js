// 简报正文的展示规则：只保留段落、强调和换行。
// <aside> 是编辑稿里的审阅批注，只属于原稿，不进已发布简报，也不进交接文件。
const ALLOWED = new Set(['P', 'EM', 'STRONG', 'BR']);

// 这些标签连同内容一起丢弃：批注、脚本和嵌入内容都不应该出现在读者看到的页面里。
const DROPPED = new Set([
  'ASIDE',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'IFRAME',
  'OBJECT',
  'EMBED',
]);

function copyContent(node) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
  if (node.nodeType === Node.COMMENT_NODE) return document.createDocumentFragment();
  if (DROPPED.has(node.nodeName)) return document.createDocumentFragment();

  // 容器节点（template 的 content、文档片段）本身不可见，只搬里面的内容。
  const isContainer = node.nodeType === Node.DOCUMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE;
  if (!isContainer && node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();

  const result = !isContainer && ALLOWED.has(node.nodeName)
    ? document.createElement(node.nodeName.toLowerCase())
    : document.createDocumentFragment();
  for (const child of node.childNodes) result.append(copyContent(child));
  return result;
}

/** 已发布简报区域只渲染可展示的正文，审阅批注不会出现在其中。 */
export function renderBulletin(article, text) {
  const input = document.createElement('template');
  input.innerHTML = text ?? '';
  article.replaceChildren(copyContent(input.content));
}

/**
 * 把编辑稿正文清洗成可展示的 HTML 片段，用于交接文件与交接记录。
 * 未知标签会被拆掉、保留其中的文字；<aside> 批注和脚本类标签则整段丢弃。
 */
export function sanitizeBulletin(text) {
  const input = document.createElement('template');
  input.innerHTML = text ?? '';
  const container = document.createElement('div');
  container.append(copyContent(input.content));
  return container.innerHTML;
}
