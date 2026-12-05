/**
 * `@your-scope/dsh-sidebar-quote` — browser half.
 *
 * Two entry points share one citation model:
 * - A floating bar beside the selection in the right Sidebar (works for the
 *   shipped document preview AND for tab bodies other plugins draw there, such
 *   as dsh-better-sidebar's editable viewer).
 * - Two controls in the shipped document preview's header, when that preview is
 *   the one rendering the file.
 *
 * Either way the action is the same:
 * - 引用 (Quote): inserts the citation pill into the composer immediately.
 * - 评论 (Comment): opens a small panel for a remark, then inserts the pill plus
 *   that remark as editable text.
 *
 * The pill shows the truncated selected text; clicking it reopens the source at
 * the quoted line.
 *
 * Shipped mechanisms only:
 * - `ctx.slots` seats `sidebar.right.tab.document.actions` and
 *   `conversation.composer.dock` (the session-scoped host of the floating bar).
 * - `ctx.conversation.input` for chip insertion, the quote fallback, the remark,
 *   notices, and focus.
 * - An `ctx.inputTriggers` source with a `codec` for click-through and
 *   submit-time expansion.
 * - Optional `ctx.betterSidebar` (dsh-better-sidebar) for the open file path and
 *   for opening a cited file in that plugin's own editor.
 */

window.__ModuleLoader__.load({
  id: '@your-scope/dsh-sidebar-quote',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement

    /** Locale namespace of the controls and panel copy. */
    const NS = 'sidebar-quote'
    /** Chip owner name: the input-trigger source and the reference `source`. */
    const SOURCE = 'sidebar-quote'
    /** Header seat of the shipped document preview. */
    const HEADER_SLOT = 'sidebar.right.tab.document.actions'
    /** Session-scoped composer dock: where the floating bar lives while idle. */
    const DOCK_SLOT = 'conversation.composer.dock'
    /** Reference scheme this plugin owns. */
    const REF_PREFIX = 'dsh-quote:'
    /** Longest excerpt stored in one reference. */
    const MAX_EXCERPT = 8000
    /** Longest excerpt shown as the pill's label. */
    const MAX_LABEL = 36
    /** Pane width below which the header controls drop their labels. */
    const LABEL_MIN_WIDTH = 440

    const ZH = {
      action: '引用',
      actionTitle: '引用选中的原文，插入输入框',
      actionComment: '评论',
      actionCommentTitle: '引用选中的原文，并写下评论',
      selectFirst: '先在右侧文档中选择要引用的文字',
      popoverTitle: '引用并评论',
      editTitle: '编辑评论',
      save: '保存修改',
      editFailed: '保存失败：输入框内容已经变化，请重新选一次再改。',
      sourceLine: '{path}{range}',
      noSelection: '未选中文本，插入后只引用文件路径。',
      commentLabel: '评论',
      placeholder: '写下你的评论（可选）…',
      insert: '插入到输入框',
      cancel: '取消',
      close: '关闭',
      chip: '引用 · {name}',
      reviewChip: '评论{n}',
      reviewWithText: '评论 {text}',
      reviewPrefix: '评论{n}：',
      insertFailed: '插入失败：当前输入框不可编辑。',
      keyboardHint: 'Ctrl/⌘ + Enter 插入',
      quotedFrom: '引自 {cite}',
      excerptSuffix: '（节选）',
    }

    const EN = {
      action: 'Quote',
      actionTitle: 'Quote the selected text into the composer',
      actionComment: 'Comment',
      actionCommentTitle: 'Quote the selected text and add a comment',
      selectFirst: 'Select text in the document first',
      popoverTitle: 'Quote and comment',
      editTitle: 'Edit comment',
      save: 'Save',
      editFailed: 'Could not save: the draft changed, please select it again.',
      sourceLine: '{path}{range}',
      noSelection: 'No text is selected, so the pill cites the file path alone.',
      commentLabel: 'Comment',
      placeholder: 'Add a comment (optional)…',
      insert: 'Insert into composer',
      cancel: 'Cancel',
      close: 'Close',
      chip: 'Quote · {name}',
      reviewChip: 'Comment {n}',
      reviewWithText: 'Comment {text}',
      reviewPrefix: 'Comment {n}: ',
      insertFailed: 'Could not insert: the composer is not editable right now.',
      keyboardHint: 'Ctrl/⌘ + Enter to insert',
      quotedFrom: 'Quoted from {cite}',
      excerptSuffix: ' (excerpt)',
    }

    const CSS = [
      // The composer pill this plugin inserts: a soft capsule, not a boxed chip.
      // The editor marks its chips with data-composer-chip="<source>", so the
      // shape can follow the citation instead of the default reference chip.
      '[data-composer-chip="sidebar-quote"]{border:0!important;border-radius:999px!important;',
      'background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)!important;',
      'box-shadow:inset 0 0 0 0.5px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);',
      'padding:0 9px!important;font-size:11.5px!important;line-height:20px!important;',
      'color:var(--dsw-alias-label-primary)!important;max-width:min(340px,58vw);overflow:hidden;',
      'text-overflow:ellipsis;white-space:nowrap}',
      '[data-composer-chip="sidebar-quote"] svg{width:12px;height:12px;opacity:0.55}',
      // Header group: one hairline pill in the preview's 24px control row.
      '.sq-root{display:inline-flex;align-items:center;flex:none;align-self:center}',
      '.sq-group{display:inline-flex;align-items:stretch;flex:none;box-sizing:border-box;height:24px;overflow:hidden;',
      'border:0.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-sm,8px)}',
      '.sq-seg{display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border:0;background:none;',
      'color:var(--dsw-alias-label-primary);font-family:inherit;font-size:11px;line-height:16px;white-space:nowrap;cursor:pointer}',
      '.sq-seg + .sq-seg{border-left:0.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2))}',
      '.sq-seg:hover,.sq-seg[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.sq-seg[data-active="true"]{background:var(--dsw-alias-button-ghost-active-fill,var(--dsw-alias-bg-layer-2))}',
      '.sq-seg[aria-disabled="true"]{opacity:0.45;cursor:default}',
      '.sq-seg[aria-disabled="true"]:hover{background:none}',
      '.sq-seg:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.sq-group[data-compact="true"] .sq-seg{padding:3px 4px}',
      '.sq-icon{flex:none;color:var(--dsw-alias-label-secondary)}',
      '.sq-seg[data-active="true"] .sq-icon,.sq-seg:hover .sq-icon{color:var(--dsw-alias-label-primary)}',
      // Floating bar: a compact surface above the selection, host elevation and radii.
      '.sq-float{position:fixed;z-index:1090;display:inline-flex;align-items:stretch;box-sizing:border-box;height:28px;',
      'overflow:hidden;background:var(--dsw-alias-bg-layer-2);border:0.5px solid var(--dsw-alias-border-l2);',
      'border-radius:var(--dsw-radius-sm,8px);box-shadow:var(--dsw-elevation-prominent,0 6px 18px rgba(0,0,0,0.18))}',
      '.sq-float .sq-seg{height:27px;padding:4px 8px;font-size:12px}',
      '.sq-float .sq-seg + .sq-seg{border-left:0.5px solid var(--dsw-alias-border-l2)}',
      // Panel: the host draws floating form surfaces on the raised layer.
      '.sq-popover{position:fixed;z-index:1100;width:340px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);',
      'box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:auto;',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,12px);',
      'box-shadow:var(--dsw-elevation-prominent,0 10px 30px rgba(0,0,0,0.22));font-family:inherit;font-size:12px;line-height:1.5}',
      '.sq-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.sq-title{font-size:13px;font-weight:600}',
      '.sq-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;padding:0;',
      'border:0;border-radius:var(--dsw-radius-sm,8px);background:none;color:var(--dsw-alias-label-secondary);',
      'font-family:inherit;font-size:15px;line-height:1;cursor:pointer}',
      '.sq-close:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}',
      '.sq-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.sq-source{color:var(--dsw-alias-label-secondary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sq-excerpt{margin:0;padding:8px 10px;max-height:132px;overflow:auto;white-space:pre-wrap;word-break:break-word;',
      'background:var(--dsw-alias-bg-layer-1);border-left:2px solid var(--dsw-alias-border-l2);',
      'border-radius:var(--dsw-radius-sm,8px);color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.sq-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.sq-comment{width:100%;box-sizing:border-box;min-height:64px;max-height:180px;resize:vertical;padding:8px 10px;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);',
      'background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);',
      'font-family:inherit;font-size:12px;line-height:1.5}',
      '.sq-comment:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}',
      '.sq-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:11px}',
      '.sq-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.sq-hint{color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.sq-actions{display:flex;align-items:center;gap:8px;margin-left:auto}',
      '.sq-btn{height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l2));',
      'border-radius:var(--dsw-radius-sm,8px);background:none;color:var(--dsw-alias-label-primary);',
      'font-family:inherit;font-size:12px;cursor:pointer}',
      '.sq-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}',
      '.sq-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.sq-btn--primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);',
      'color:var(--dsw-alias-label-primary-foreground)}',
      '.sq-btn--primary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-button-primary-fill))}',
    ].join('')

    /** Plugin-scoped handles resolved inside `apply`. */
    const plugin = {
      ctx: null,
      /** Whether the chip source is registered, so a chip can be expanded at submit. */
      chipReady: false,
      /** Injected remote facade, for the background file read. */
      remote: null,
      /** Build marker: error level, so the desktop Host log records which bundle runs. */
      build: '30',
    }

    // ---- reference payload coding -------------------------------------------------

    /**
     * Encode one citation payload as the reference id.
     * @param {object} payload - citation fields.
     * @returns {string} the `dsh-quote:` reference.
     */
    function encodeRef(payload) {
      return REF_PREFIX + encodeURIComponent(JSON.stringify(payload))
    }

    /**
     * Read a reference id back.
     * @param {unknown} ref - candidate reference.
     * @returns {object | null} the payload, or null when it is not ours.
     */
    function decodeRef(ref) {
      if (typeof ref !== 'string' || !ref.startsWith(REF_PREFIX)) return null
      try {
        const value = JSON.parse(decodeURIComponent(ref.slice(REF_PREFIX.length)))
        return value !== null && typeof value === 'object' ? value : null
      } catch (_error) {
        return null
      }
    }

    /**
     * Format a stored line range.
     * @param {object} payload - citation payload.
     * @returns {string} `:12`, `:12-14`, or an empty string.
     */
    function rangeOf(payload) {
      if (typeof payload.line !== 'number' || !Number.isFinite(payload.line)) return ''
      const end = payload.endLine
      return ':' + String(payload.line) + (typeof end === 'number' && end > payload.line ? '-' + String(end) : '')
    }

    /**
     * Active locale id without assuming a shape beyond `active`.
     * @returns {string} a BCP 47-ish tag, or 'en'.
     */
    function activeLocale() {
      try {
        const snapshot = plugin.ctx?.locale?.getSnapshot?.()
        const id = snapshot?.active
        return typeof id === 'string' ? id : 'en'
      } catch (_error) {
        return 'en'
      }
    }

    /** Whether the active locale is Chinese. */
    function isZh() {
      return activeLocale().toLowerCase().startsWith('zh')
    }

    /**
     * Model-facing form of one citation, or of one numbered review: ONE quoted
     * block whose last lines name the source and — for a review — the remark.
     * The block is what the reader's transcript collapses back into a pill
     * (see {@link createCitationRule}), so nothing spills outside it.
     * @param {object} payload - citation payload.
     * @returns {string} the prompt text this pill stands for.
     */
    function citationText(payload) {
      const dict = isZh() ? ZH : EN
      const cite = citeForPrompt(payload)
      const location = cite.replace(/^@/, '')
      const raw = typeof payload.excerpt === 'string' ? payload.excerpt : ''
      const excerpt = raw.trim() + (payload.truncated === true ? dict.excerptSuffix : '')
      const remark = payload.kind === 'review' && typeof payload.comment === 'string'
        ? payload.comment.trim()
        : ''
      // One self-describing element: the location is the attribute, the quoted span
      // is the body, and a remark follows after `::`. Both may span lines.
      const attribute = /\s/u.test(location) ? '"' + location + '"' : location
      const head = '<@' + attribute + ' ' + excerpt + '/>'
      return remark === '' ? head : head + '::' + remark
    }
    /**
     * Plain form of the same citation, for the composer's quote-block fallback.
     * @param {object} payload - citation payload.
     * @returns {string} excerpt plus a readable source line.
     */
    function citationPlain(payload) {
      const dict = isZh() ? ZH : EN
      const lines = []
      const excerpt = typeof payload.excerpt === 'string' ? payload.excerpt : ''
      if (excerpt !== '') {
        lines.push(excerpt)
        lines.push('')
      }
      lines.push(dict.quotedFrom.replace('{cite}', citeForPrompt(payload))
        + (payload.truncated === true ? dict.excerptSuffix : ''))
      if (payload.kind === 'review') {
        const comment = typeof payload.comment === 'string' ? payload.comment.trim() : ''
        if (comment !== '') {
          lines.push('')
          lines.push(dict.reviewPrefix.replace('{n}', String(payload.n ?? '')) + comment)
        }
      }
      return lines.join('\n')
    }

    /**
     * Readable source of one citation.
     * @param {object} payload - citation payload.
     * @returns {string} `notes.md:12-14`, or `document`.
     */
    function citeOf(payload) {
      const path = typeof payload.path === 'string' && payload.path !== ''
        ? payload.path
        : 'document'
      return path + rangeOf(payload)
    }

    /**
     * Explicit character position of one citation: the columns the selection starts
     * and ends at, so a model can land on the exact characters, not just the lines.
     * @param {object} payload - citation payload.
     * @returns {string} `:char.at(5,7)`, or '' without columns.
     */
    function charAtOf(payload) {
      const start = payload.colStart
      if (typeof start !== 'number' || !Number.isFinite(start)) return ''
      const end = payload.colEnd
      const tail = typeof end === 'number' && Number.isFinite(end) && end !== start ? ',' + String(end) : ''
      return ':char.at(' + String(start) + tail + ')'
    }

    /**
     * The source as the MODEL reads it: an `@` mention plus the exact characters.
     * A bare filename inside a long conversation is ambiguous, while
     * `@path:12-14:char.at(5,7)` pins one file and one range of characters; the
     * path is made workspace-relative whenever the citation knows its root.
     * @param {object} payload - citation payload.
     * @returns {string} `@notes/plan.md:12-14:char.at(5,7)`, or `@document`.
     */
    function citeForPrompt(payload) {
      const path = typeof payload.path === 'string' && payload.path !== '' ? payload.path : ''
      if (path === '') return '@' + citeOf(payload)
      const cwd = typeof payload.cwd === 'string' ? payload.cwd.replace(/[\\/]+$/, '') : ''
      let relative = path
      if (cwd !== '' && path.length > cwd.length) {
        const head = path.slice(0, cwd.length)
        const next = path.charAt(cwd.length)
        const same = head === cwd || head.toLowerCase() === cwd.toLowerCase()
        if (same && (next === '\\' || next === '/')) relative = path.slice(cwd.length + 1)
      }
      return '@' + relative.replace(/\\/g, '/') + rangeOf(payload) + charAtOf(payload)
    }
    /**
     * Build the `dsh-resource://file/...` address of a file, per the workspace-path grammar.
     * @param {string} sessionId - Session that resolves the path.
     * @param {string} path - absolute or workspace-relative path.
     * @returns {string} the file resource address.
     */
    function fileAddress(sessionId, path) {
      const encodeSegment = (segment) => encodeURIComponent(segment).replace(/%3A/gi, ':')
      const normalized = String(path).replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
      return 'dsh-resource://file/session/' + encodeSegment(sessionId)
        + '/' + normalized.split('/').map(encodeSegment).join('/')
    }

    /**
     * Last path segment for compact labels.
     * @param {string} path - any path.
     * @returns {string} the display name.
     */
    function baseName(path) {
      const parts = String(path ?? '').split(/[\\/]/).filter(part => part !== '')
      return parts.length === 0 ? 'document' : parts[parts.length - 1]
    }

    /**
     * The visible label of one review pill: the remark itself, or its number
     * when the reader left the remark empty.
     * @param {{comment?: string, n?: number}} payload - review facts.
     * @returns {string} the pill label.
     */
    function reviewLabelOf(payload) {
      const raw = typeof payload?.comment === 'string' ? payload.comment.replace(/\s+/g, ' ').trim() : ''
      if (raw !== '') {
        const cut = raw.length > 40 ? raw.slice(0, 40).trimEnd() + '…' : raw
        return (isZh() ? '评论 ' : 'Comment ') + cut
      }
      return (isZh() ? '评论' : 'Comment ') + String(payload?.n ?? '')
    }

/**
     * One-line, length-capped excerpt for the pill's visible label.
     * @param {unknown} excerpt - selected text.
     * @returns {string} quoted excerpt, or '' without one.
     */
/**
 * The readable form of a quoted passage: Markdown syntax removed, whitespace
 * collapsed. A heading or a fenced code block should read as its text, not as
 * its markup.
 * @param {string} text - quoted text.
 * @param {number} [limit] - longest result, before an ellipsis.
 * @returns {string} the readable text.
 */
function readableText(text, limit) {
  if (typeof text !== 'string') return ''
  const flat = text
    .replace(/^\s*```[^\n]*/gm, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  const cap = typeof limit === 'number' && limit > 0 ? limit : flat.length
  return flat.length > cap ? flat.slice(0, cap).trimEnd() + '…' : flat
}

    function excerptLabel(excerpt) {
      const flat = readableText(excerpt, MAX_LABEL)
      if (flat === '') return ''
      return '“' + flat + '”'
    }

    /**
     * Strip the plugin\'s own boilerplate out of a selection: the「（引自 …）」
     * line, the「评论N：…」 line, and the「> 」 markers of a quote block. Re-quoting
     * a citation block must give back only the prose, never the citation itself.
     * @param {string} text - raw selected text.
     * @returns {string} the quotable prose.
     */
    function sanitizeExcerpt(text) {
      const lines = text.split('\n')
      const quoted = lines.filter(line => /^\s*>/.test(line)).length * 2 > lines.length
      const kept = []
      for (const raw of lines) {
        const line = quoted ? raw.replace(/^\s*>\s?/, '') : raw
        const trimmed = line.trim()
        if (CITE_LINE.test(trimmed)) continue
        if (REVIEW_LINE.test(trimmed)) continue
        kept.push(line)
      }
      const body = kept.join('\n')
      // A citation marker can also sit mid-line; everything from there on is noise.
      const bare = body.replace(/<\/?ref>/g, '')
      const cut = bare.search(/（引自\s|\(Quoted from\s/)
      return cut < 0 ? bare : bare.slice(0, cut)
    }
    /**
     * Normalize one raw selection into citation facts.
     * @param {string} raw - `Selection.toString()`.
     * @returns {{text: string, truncated: boolean}} the excerpt.
     */
    function excerptOf(raw) {
      const cleaned = sanitizeExcerpt(raw.replace(/\r\n?/g, '\n').replace(/[\t ]+\n/g, '\n'))
      const text = (cleaned.trim() === '' ? raw.replace(/\r\n?/g, '\n') : cleaned).trim()
      if (text === '') return { text: '', truncated: false }
      const truncated = text.length > MAX_EXCERPT
      return { text: truncated ? text.slice(0, MAX_EXCERPT).trimEnd() + '…' : text, truncated }
    }

    // ---- reading the previewed pane ------------------------------------------------

    /**
     * Read the shipped document preview behind one header element.
     * @param {HTMLElement | null} anchor - an element inside the preview header.
     * @returns {object | null} the frame facts, or null outside that preview.
     */
    function previewOf(anchor) {
      const frame = anchor === null || anchor === undefined ? null : anchor.closest('[data-textpreview-url]')
      if (frame === null) return null
      const label = frame.querySelector('[data-textpreview-path]')
      return {
        frame,
        // The header is chrome: selections there are never quoted.
        content: frame.querySelector('[data-textpreview-content]') ?? frame,
        address: frame.getAttribute('data-textpreview-url') ?? undefined,
        path: label === null ? undefined : (label.textContent ?? undefined),
        plainRoot: frame.querySelector('[data-textpreview-plain]'),
        codeRoot: frame.querySelector('[data-code-preview]'),
      }
    }

    /**
     * 1-based source line of one DOM node, for renderers that expose line anchors.
     * Markdown previews carry none, so a Markdown fence never reports a line.
     * @param {Node | null} node - a selection boundary.
     * @param {object} pane - the pane read by {@link previewOf}.
     * @returns {number | undefined} the line number.
     */
    function lineOf(node, pane) {
      const element = node === null || node === undefined
        ? null
        : node.nodeType === 1 ? node : node.parentElement
      if (element === null || typeof element.closest !== 'function') return undefined
      if (pane.plainRoot !== null && pane.plainRoot.contains(element)) {
        const row = element.closest('[data-textpreview-line]')
        if (row === null) return undefined
        const number = Number(row.getAttribute('data-textpreview-line'))
        return Number.isFinite(number) ? number : undefined
      }
      if (pane.codeRoot !== null && pane.codeRoot.contains(element)) {
        const row = element.closest('.line')
        const source = row === null ? null : row.closest('[data-code-block-content]') ?? pane.codeRoot
        if (row === null || source === null) return undefined
        const index = Array.prototype.indexOf.call(source.querySelectorAll('pre .line'), row)
        return index < 0 ? undefined : index + 1
      }
      return undefined
    }

    /**
     * Read the selection inside the shipped preview.
     * @param {HTMLElement | null} anchor - an element inside the preview header.
     * @returns {object} selection text, source, line range, and renderer facts.
     */
    function readSelection(anchor) {
      const pane = previewOf(anchor)
      const result = { address: undefined, path: undefined, text: '', truncated: false }
      if (pane === null) return result
      result.address = pane.address
      result.path = pane.path
      const selection = window.getSelection()
      if (selection === null || selection.rangeCount === 0) return result
      const range = selection.getRangeAt(0)
      const container = range.commonAncestorContainer
      if (container !== pane.content && !pane.content.contains(container)) return result
      const excerpt = excerptOf(selection.toString())
      if (excerpt.text === '') return result
      result.text = excerpt.text
      result.truncated = excerpt.truncated
      const startLine = lineOf(range.startContainer, pane)
      const endLine = lineOf(range.endContainer, pane)
      if (startLine !== undefined) {
        result.line = startLine
        result.endLine = endLine !== undefined && endLine >= startLine ? endLine : startLine
      } else if (endLine !== undefined) {
        result.line = endLine
        result.endLine = endLine
      }
      return result
    }

/**
 * Workspace root of the Sidebar surface that holds one element.
 * @param {Element | null} element - any element inside the surface.
 * @returns {string | undefined} the root, when the surface knows it.
 */
function frameCwd(element) {
  if (element === null || element === undefined || typeof element.closest !== 'function') return undefined
  const tabId = element.closest('[data-sidebar-right-tab]')
  const seat = element.closest('[data-sidebar-right-session]')
  if (seat === null) return undefined
  const sessionId = seat.getAttribute('data-sidebar-right-session') ?? undefined
  const tab = tabFileOf(String(sessionId ?? ''), tabId === null ? undefined : tabId.getAttribute('data-sidebar-right-tab'))
  return tab?.cwd
}

    /**
     * The open file tabs of the Sidebar, cached briefly. Selection events arrive in
     * bursts while dragging, and each one would otherwise rebuild this list.
     * @returns {object[] | undefined} the tab list, when the Sidebar exposes one.
     */
    function openTabs() {
      const now = Date.now()
      if (openTabsCache.tabs !== undefined && now - openTabsCache.at < 250) return openTabsCache.tabs
      const better = plugin.ctx?.get?.('betterSidebar')
      const tabs = typeof better?.nativePathTabs === 'function' ? better.nativePathTabs() : undefined
      openTabsCache = { at: now, tabs: Array.isArray(tabs) ? tabs : undefined }
      return openTabsCache.tabs
    }

    /** Cached tab registry, valid for a few hundred milliseconds. */
    let openTabsCache = { at: 0, tabs: undefined }

    /**
     * Resolve the file a right-Sidebar tab is bound to.
     * @param {string} sessionId - seat Session the tab is drawn in.
     * @param {string | undefined} tabId - `data-sidebar-right-tab` value.
     * @returns {{path: string, cwd?: string} | null} the bound path, when known.
     */
    function tabFileOf(sessionId, tabId) {
      if (typeof tabId !== 'string' || tabId === '') return null
      try {
        const tabs = openTabs()
        if (!Array.isArray(tabs)) return null
        const hit = tabs.find(tab => tab !== null && typeof tab === 'object'
          && tab.id === tabId
          && (tab.sessionId === sessionId || tab.scopeSessionId === sessionId)
          && typeof tab.path === 'string'
          && tab.path !== '')
        if (hit === undefined) return null
        return { path: hit.path, ...(typeof hit.cwd === 'string' && hit.cwd !== '' ? { cwd: hit.cwd } : {}) }
      } catch (error) {
        console.warn('[sidebar-quote] could not resolve the open tab path:', error)
        return null
      }
    }

    /**
     * Source line of one selection boundary inside a CodeMirror editor. The editor
     * (dsh-better-sidebar\'s viewer) paints a line-number gutter, and each gutter
     * cell covers its document line vertically — so the line is read by matching
     * the rendered line\'s vertical band against the gutter, which also survives
     * soft wrapping.
     * @param {Node | null} node - a selection boundary.
     * @returns {number | undefined} the 1-based line number.
     */
    function codeMirrorLineOf(node) {
      const element = node === null || node === undefined
        ? null
        : node.nodeType === 1 ? node : node.parentElement
      if (element === null || typeof element.closest !== 'function') return undefined
      const lineElement = element.closest('.cm-line')
      if (lineElement === null) return undefined
      const editor = lineElement.closest('.cm-editor')
      if (editor === null) return undefined
      const gutters = editor.querySelectorAll('.cm-lineNumbers .cm-gutterElement')
      if (gutters.length === 0) return undefined
      const band = lineElement.getBoundingClientRect()
      for (const gutter of gutters) {
        const rect = gutter.getBoundingClientRect()
        if (rect.height <= 0) continue
        if (rect.bottom <= band.top + 1 || rect.top >= band.bottom - 1) continue
        const value = Number((gutter.textContent ?? '').trim())
        if (Number.isFinite(value)) return value
      }
      return undefined
    }
    /** Source text of files already fetched, so a click can locate a citation
     * synchronously. Reading starts as soon as a selection appears in the Sidebar. */
    const fileTexts = new Map()

    /** Reads already in flight, keyed by path. */
    const fileReads = new Map()

    /**
     * Where one excerpt sits in a file: the exact source position, which the DOM
     * cannot report for a rendered Markdown preview.
     * @param {string} text - the file text.
     * @param {string} excerpt - the quoted text.
     * @returns {{line: number, endLine: number, colStart: number, colEnd: number} | undefined} the position.
     */
    function locateInText(text, excerpt) {
      if (typeof text !== 'string' || typeof excerpt !== 'string') return undefined
      const clean = text.replace(/\r\n?/g, '\n')
      const needle = excerpt.replace(/\r\n?/g, '\n').replace(/[\t ]+\n/g, '\n').trim()
      if (needle === '') return undefined
      let at = clean.indexOf(needle)
      let length = needle.length
      if (at < 0) {
        // A selection made in a RENDERED preview differs from the source (fences,
        // list markers, emphasis), so the whole span rarely matches. Its first
        // substantial line usually does: report where the quote starts.
        for (const line of needle.split('\n')) {
          const probe = line.trim()
          if (probe.length < 6) continue
          const found = clean.indexOf(probe)
          if (found < 0) continue
          at = found
          length = probe.length
          break
        }
      }
      if (at < 0) return undefined
      const poseOf = (index) => {
        const upto = clean.slice(0, Math.max(0, index))
        const lines = upto.split('\n')
        return { line: lines.length, column: lines[lines.length - 1].length + 1 }
      }
      const start = poseOf(at)
      const end = poseOf(at + length - 1)
      return { line: start.line, endLine: end.line, colStart: start.column, colEnd: end.column }
    }

    /**
     * Fetch one file once, for later synchronous lookups.
     * @param {string} sessionId - Session that resolves the workspace.
     * @param {string} path - absolute or workspace-relative path.
     * @param {string | undefined} cwd - workspace root.
     */
    function prefetchFile(sessionId, path, cwd) {
      if (typeof path !== 'string' || path === '' || fileTexts.has(path)) return
      if (fileReads.has(path)) return
      const remote = plugin.remote?.workspaceFiles
      if (remote === undefined || typeof remote.read !== 'function') return
      if (typeof sessionId !== 'string' || sessionId === '') return
      const root = typeof cwd === 'string' && cwd !== '' ? cwd : sessionCwd(sessionId)
      if (typeof root !== 'string' || root === '') return
      const run = (async () => {
        const controller = typeof window.AbortController === 'function' ? new window.AbortController() : undefined
        const timer = window.setTimeout(() => controller?.abort(), 4000)
        try {
          let text = ''
          let offset = 0
          for (let page = 0; page < 60; page += 1) {
            const result = await remote.read(
              { sessionId, workspaceRoot: root },
              path,
              { offset, limit: 4000 },
              controller?.signal,
            )
            if (result === undefined || result === null) break
            text += String(result.text ?? '')
            if (result.eof === true) break
            const next = Number(result.offset) + Number(result.lines)
            if (!Number.isFinite(next) || next <= offset) break
            offset = next
          }
          if (text !== '') {
        // Keep the cache small: a long session should not pin every file read.
        if (fileTexts.size >= 20) {
          const oldest = fileTexts.keys().next()
          if (oldest.done !== true) fileTexts.delete(oldest.value)
        }
        fileTexts.set(path, text)
      }
        } catch (error) {
          console.warn('[sidebar-quote] could not read the cited file:', error)
        } finally {
          window.clearTimeout(timer)
          fileReads.delete(path)
        }
      })()
      fileReads.set(path, run)
    }

    /**
     * The workspace root one Session resolves paths against.
     * @param {string} sessionId - Session identity.
     * @returns {string | undefined} the root.
     */
    function sessionCwd(sessionId) {
      try {
        const sessions = plugin.ctx?.get?.('sessions')
        const summary = sessions?.list?.getSnapshot?.()?.byId?.[sessionId]
        const cwd = summary?.cwd ?? summary?.workspaceRoot
        return typeof cwd === 'string' && cwd !== '' ? cwd : undefined
      } catch (_error) {
        return undefined
      }
    }

    /**
     * Attach the exact source position of one citation, from the cached file text.
     * @param {object} target - selection facts to complete.
     */
    function attachPosition(target) {
      const text = typeof target.path === 'string' ? fileTexts.get(target.path) : undefined
      if (text === undefined) return
      const excerpt = typeof target.text === 'string' ? target.text : ''
      const found = locateInText(text, excerpt)
      if (found === undefined) return
      target.line = found.line
      target.endLine = found.endLine
      target.colStart = found.colStart
      target.colEnd = found.colEnd
    }
    /**
     * 1-based character column of one selection boundary inside its rendered line.
     * The column is counted over the line element itself, so a soft-wrapped line
     * still reports the column the reader sees in the source.
     * @param {Node | null} node - the boundary node.
     * @param {number} offset - offset inside that node.
     * @returns {number | undefined} the column.
     */
    function columnOf(node, offset) {
      if (node === null || node === undefined) return undefined
      const element = node.nodeType === 1 ? node : node.parentElement
      if (element === null || typeof element.closest !== 'function') return undefined
      const line = element.closest('.cm-line') ?? element.closest('[data-textpreview-line]')
      if (line === null) return undefined
      try {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
        let total = 0
        let current = walker.nextNode()
        while (current !== null) {
          if (current === node) {
            const column = total + Number(offset) + 1
            return Number.isFinite(column) && column > 0 ? column : undefined
          }
          total += (current.nodeValue ?? '').length
          current = walker.nextNode()
        }
      } catch (_error) {
        return undefined
      }
      return undefined
    }
/** Cached flat views per surface, valid for one DOM epoch. */
const flatTextCache = new WeakMap()

/** Bumped whenever the document DOM changes. */
let flatEpoch = 0

/** Compiled citation patterns, keyed by their line set. */
const patternCache = new Map()

/** Containers already reported, so the log keeps one line per pane. */
const reportedSurfaces = new Set()

/**
 * Whether any ancestor scrolls, which marks a pane that could hold a document.
 * @param {Element} element - the selection element.
 * @returns {boolean} true when a scrollable ancestor exists.
 */
function scrolls(element) {
  try {
    let current = element
    while (current !== null) {
      const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(current) : undefined
      const overflow = style === undefined || style === null ? undefined : style.overflowY
      if (overflow === 'auto' || overflow === 'scroll') return true
      current = current.parentElement
    }
  } catch (_error) {
    return false
  }
  return false
}

    /**
     * The container that makes a selection a DOCUMENT selection. The right Sidebar
     * marks its seats, and a viewer may also live in a detached window; both
     * CodeMirror and the shipped preview identify themselves, so any of them counts.
     * @param {Element} element - an element inside the selection.
     * @returns {Element | null} the surface container.
     */
    function surfaceOf(element) {
      if (element === null || element === undefined || typeof element.closest !== 'function') return null
      const marked = element.closest('[data-sidebar-right-session]')
        ?? element.closest('[data-sidebar-right-tab]')
        ?? element.closest('[data-textpreview-url]')
        ?? element.closest('.cm-editor')
      if (marked !== null) return marked
      // A viewer can render a document without any sidebar attribute: match the
      // container by class pattern (CSS-module suffixes vary between builds). The
      // conversation renders Markdown too, so a match only counts when it is NOT a
      // chat surface and actually sits in the right column of the window.
      const docish = element.closest('[class*="editorMd"],[class*="arkdown"],[class*="readme"],[class*="review"],[class*="Review"]')
      if (docish === null) return null
      if (docish.closest('[data-conversation],[data-composer],[class*="composer"],[class*="Composer"],[class*="message"],[class*="Message"]') !== null) return null
      const bounds = typeof docish.getBoundingClientRect === 'function' ? docish.getBoundingClientRect() : null
      if (bounds === null || bounds.width < 120) return null
      return bounds.left + bounds.width / 2 > window.innerWidth * 0.5 ? docish : null
    }

    /**
     * One-line description of an element, for a diagnostic log.
     * @param {Element} element - the element.
     * @returns {string} tag, id and class names.
     */
    function describe(element) {
      const tag = String(element.tagName ?? '').toLowerCase()
      const id = element.id === '' ? '' : '#' + element.id
      const classes = typeof element.className === 'string' && element.className !== ''
        ? '.' + element.className.split(/\s+/).slice(0, 4).join('.')
        : ''
      const chain = []
      let current = element.parentElement
      while (current !== null && chain.length < 5) {
        const name = String(current.tagName ?? '').toLowerCase()
        const cls = typeof current.className === 'string' && current.className !== ''
          ? '.' + current.className.split(/\s+/).slice(0, 3).join('.')
          : ''
        chain.push(name + cls)
        current = current.parentElement
      }
      return tag + id + classes + (chain.length === 0 ? '' : ' < ' + chain.join(' < '))
    }

    /**
     * Read the current selection wherever it sits inside the right Sidebar.
     * Works for the shipped preview and for tab bodies other plugins render
     * there (dsh-better-sidebar's editor among them).
     * @param {string | undefined} sessionId - the composer's Session.
     * @returns {{target: object, rect: object} | null} the citation target and its
     *   viewport rectangle, or null when the selection is not quotable.
     */
    function readFloating(sessionId) {
      const selection = window.getSelection()
      if (selection === null || selection.rangeCount === 0 || selection.isCollapsed === true) return null
      const range = selection.getRangeAt(0)
      const container = range.commonAncestorContainer
      const element = container === null || container === undefined
        ? null
        : container.nodeType === 1 ? container : container.parentElement
      if (element === null || typeof element.closest !== 'function') return null
      const seat = surfaceOf(element)
      if (seat === null) {
        // A chat bubble is not a document: never offer a citation there. A
        // scrollable pane we failed to recognise is worth one log line.
        const signature = describe(element)
        if (!reportedSurfaces.has(signature) && scrolls(element)) {
          reportedSurfaces.add(signature)
          console.error('[sidebar-quote] unmatched document pane:', signature)
        }
        return null
      }
      const seatSession = typeof seat.getAttribute === 'function'
        ? seat.getAttribute('data-sidebar-right-session')
        : null
      if (typeof sessionId === 'string' && sessionId !== '' && seatSession !== null && seatSession !== sessionId) return null
      const excerpt = excerptOf(selection.toString())
      if (excerpt.text === '') return null
      const target = { text: excerpt.text, truncated: excerpt.truncated, address: undefined, path: undefined }
      // 1) the shipped preview knows its own address, path, and line anchors
      const frame = element.closest('[data-textpreview-url]')
      if (frame !== null) {
        const pane = previewOf(element)
        if (pane !== null) {
          target.address = pane.address
          target.path = pane.path
          const startLine = lineOf(range.startContainer, pane)
          const endLine = lineOf(range.endContainer, pane)
          if (startLine !== undefined) {
            target.line = startLine
            target.endLine = endLine !== undefined && endLine >= startLine ? endLine : startLine
          }
          const startColumn = columnOf(range.startContainer, range.startOffset)
          const endColumn = columnOf(range.endContainer, range.endOffset)
          if (startColumn !== undefined) {
            target.colStart = startColumn
            target.colEnd = endColumn !== undefined ? endColumn : startColumn
          }
  // A Markdown preview has no source anchors in its DOM; the file text
      // supplies the exact line and column once it has been read (step 4).
        }
      }
      // 2) an editor tab: read the real source line from its line-number gutter
      if (target.line === undefined) {
        const startLine = codeMirrorLineOf(range.startContainer)
        const endLine = codeMirrorLineOf(range.endContainer)
        if (startLine !== undefined) {
          target.line = startLine
          target.endLine = endLine !== undefined && endLine >= startLine ? endLine : startLine
        }
        const startColumn = columnOf(range.startContainer, range.startOffset)
        const endColumn = columnOf(range.endContainer, range.endOffset)
        if (startColumn !== undefined) {
          target.colStart = startColumn
          target.colEnd = endColumn !== undefined ? endColumn : startColumn
        }
      }
      // 3) any other tab body: ask the open tab registry (better-sidebar)
      if (target.path === undefined) {
        const tabId = element.closest('[data-sidebar-right-tab]') ?? (seat === element ? null : seat.closest('[data-sidebar-right-tab]'))
        const file = tabFileOf(seatSession ?? sessionId, tabId === null ? undefined : tabId.getAttribute('data-sidebar-right-tab'))
        if (file !== null) {
          target.path = file.path
          if (file.cwd !== undefined) target.cwd = file.cwd
          if (target.address === undefined && typeof sessionId === 'string' && sessionId !== '') {
            target.address = fileAddress(sessionId, file.path)
          }
        }
      }
      const bounds = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
      if (bounds === null || (bounds.width === 0 && bounds.height === 0)) return null
      // 4) exact source position: the DOM cannot report it for a rendered Markdown
      // preview, so the file text (fetched while the bar was open) supplies it.
      if (typeof target.path === 'string' && target.path !== '') {
        // Never let a lookup failure escape into rendering: a crashed seat loses
        // the whole floating bar.
        try {
          attachPosition(target)
          prefetchFile(String(seatSession ?? sessionId ?? ''), target.path, target.cwd ?? frameCwd(element))
        } catch (error) {
          console.error('[sidebar-quote] position lookup failed:', error)
        }
      }
      return {
        target,
        rect: { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right },
      }
    }

    // ---- insertion into the composer ----------------------------------------------

    /**
     * Resolve the Session input facade other plugins may reach (`ctx.conversation.input`).
     * @param {unknown} sessionId - standard Session prop.
     * @returns {object | undefined} the per-Session input facade.
     */
    function resolveInput(sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return undefined
      try {
        const sessions = plugin.ctx?.get?.('sessions')
        const scope = sessions !== undefined && typeof sessions.scope === 'function'
          ? sessions.scope(sessionId)
          : undefined
        if (scope === undefined || scope === null) return undefined
        const conversation = scope.get('conversation')
        const input = conversation?.input?.for?.(scope)
        return input === undefined || input === null ? undefined : input
      } catch (error) {
        console.error('[sidebar-quote] composer input unavailable:', error)
        return undefined
      }
    }

    /**
     * Capture one insertion span from the slot's input actions.
     * @param {object} actions - the `inputActions` standard prop.
     * @returns {object | undefined} the span.
     */
    function capture(actions) {
      try {
        return actions?.captureInsertion?.()
      } catch (_error) {
        return undefined
      }
    }

    /**
     * Current draft text, when the facade publishes it.
     * @param {object} input - facade.
     * @returns {string} the draft.
     */
    function draftOf(input) {
      try {
        const draft = input?.state?.getSnapshot?.()?.draft
        return typeof draft === 'string' ? draft : ''
      } catch (_error) {
        return ''
      }
    }

    /**
     * Surface a failure on the composer itself.
     * @param {object} props - slot component props.
     * @param {string} text - message.
     */
    function notify(props, text) {
      try {
        const input = resolveInput(props.sessionId)
        if (input !== undefined && typeof input.notify === 'function') input.notify('error', text)
      } catch (_error) {
        /* A notice must never mask the failed operation. */
      }
    }

    // ---- draft-derived numbering and wash marks -----------------------------------

    /** Marks kept per visible text (the coat cap of one cited passage). */
    const MARKS_WEIGHT_CAP = 4
    /** Occurrences marked per quoted text, and rectangles per occurrence. */
    const MARKS_OCCURRENCES = 3
    const MARKS_RECTS = 12
    /** Longest excerpt text one coat is matched on (whole lines only). */
    const MARKS_MATCH_LIMIT = 1200

    /** Listeners notified whenever the wash should be recomputed. */
    const markListeners = new Set()

    /**
     * Subscribe to wash repaint requests.
     * @param {() => void} listener - called after every change.
     * @returns {() => void} the disposer.
     */
    function subscribeMarks(listener) {
      markListeners.add(listener)
      return () => { markListeners.delete(listener) }
    }

    /** Ask the painter for a fresh pass. */
    function emitMarks() {
      for (const listener of [...markListeners]) {
        try {
          listener()
        } catch (error) {
          console.error('[sidebar-quote] mark listener failed:', error)
        }
      }
    }

    /**
     * The lines a coat is matched on: the whole quoted range, line by line, trimmed
     * at the ends but keeping internal spacing. No line is dropped for being short —
     * a fragment like「这一句」 would otherwise start the wash late.
     * @param {unknown} excerpt - selected text.
     * @returns {string[]} the lines to match, or [] when nothing is matchable.
     */
    function markLines(excerpt) {
      if (typeof excerpt !== 'string') return []
      const lines = []
      let used = 0
      for (const raw of excerpt.split('\n')) {
        const line = raw.trim()
        if (line === '') continue
        if (lines.length > 0 && used + line.length > MARKS_MATCH_LIMIT) break
        lines.push(line)
        used += line.length
      }
      return lines
    }

    /**
     * One pattern matching the whole cited range: its lines joined by any run of
     * whitespace, so soft wraps and source line breaks inside the DOM still match.
     * @param {string[]} lines - the cited lines.
     * @returns {RegExp} a global matcher.
     */
    function citationPattern(lines) {
      const key = lines.join('\u0000')
      const cached = patternCache.get(key)
      if (cached !== undefined) {
        cached.lastIndex = 0
        return cached
      }
      const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const pattern = new RegExp(lines.map(escape).join('\\s*'), 'gu')
      // A long conversation should not accumulate patterns without bound.
      if (patternCache.size > 200) patternCache.clear()
      patternCache.set(key, pattern)
      return pattern
    }
    /**
     * Every citation currently in one Session draft, as the lines it marks. The
     * wash follows the DRAFT: deleting a pill drops its coat, and receiving the
     * message clears the marks with the draft.
     * @param {string} sessionId - Session identity.
     * @returns {string[][]} one line list per citation.
     */
    function draftCitations(sessionId) {
      if (sessionId === '') return []
      let occurrences = []
      try {
        const input = resolveInput(sessionId)
        occurrences = input?.state?.getSnapshot?.()?.occurrences ?? []
      } catch (_error) {
        return []
      }
      const citations = []
      for (const occurrence of occurrences) {
        if (occurrence === null || typeof occurrence !== 'object') continue
        if (occurrence.source !== SOURCE) continue
        const payload = decodeRef(occurrence.ref)
        if (payload === null) continue
        const lines = markLines(payload.excerpt)
        if (lines.length === 0) continue
        citations.push(lines)
      }
      return citations
    }
    /**
     * The Session input facade of one visible Sidebar surface, for draft reads.
     * @param {string} sessionId - Session identity.
     * @returns {object | undefined} the facade.
     */
    function sessionInput(sessionId) {
      return resolveInput(sessionId)
    }

    /**
     * Visible right-Sidebar surfaces, with their Session identity.
     * @returns {{sessionId: string, root: Element}[]} the surfaces to paint.
     */
    function visibleSurfaces() {
      const surfaces = []
      for (const element of document.querySelectorAll('[data-sidebar-right-session]')) {
        const sessionId = element.getAttribute('data-sidebar-right-session')
        if (sessionId === null || sessionId === '') continue
        if (element.hidden === true) continue
        const rect = element.getBoundingClientRect()
        if (rect.width < 40 || rect.height < 40) continue
        surfaces.push({ sessionId, root: element })
      }
      return surfaces
    }

    /**
     * Read one surface as flat text plus the node offsets needed to build Ranges.
     * @param {Element} root - the surface element.
     * @returns {{text: string, nodes: {node: Text, start: number}[]}} the flat view.
     */
    function flatText(root) {
      const cached = flatTextCache.get(root)
      if (cached !== undefined && cached.epoch === flatEpoch) return cached
      // Excluded subtrees are found once; a document pane usually has none, which
      // keeps the per-node path free of DOM queries.
      const blocked = typeof root.querySelectorAll === 'function'
        ? Array.prototype.slice.call(root.querySelectorAll('script,style,textarea'))
        : []
      const nodes = []
      let text = ''
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode (node) {
          const parent = node.parentElement
          if (parent === null) return NodeFilter.FILTER_REJECT
          if (node.nodeValue === null || node.nodeValue.trim() === '') return NodeFilter.FILTER_REJECT
          if (blocked.length > 0) {
            for (const element of blocked) {
              if (typeof element.contains === 'function' && element.contains(node)) return NodeFilter.FILTER_REJECT
            }
          }
          return NodeFilter.FILTER_ACCEPT
        },
      })
      let current = walker.nextNode()
      while (current !== null) {
        nodes.push({ node: current, start: text.length })
        text += current.nodeValue ?? ''
        current = walker.nextNode()
      }
      const result = { text, nodes, epoch: flatEpoch }
      flatTextCache.set(root, result)
      return result
    }

    /**
     * Forget every cached flat view: one DOM change invalidates all of them.
     */
    function invalidateFlatText() {
      flatEpoch += 1
    }
    /**
     * Map one flat-text index onto a DOM point.
     * @param {{node: Text, start: number}[]} nodes - the flat view's nodes.
     * @param {number} index - flat index.
     * @returns {{node: Text, offset: number} | null} the point.
     */
    function pointAt(nodes, index) {
      for (let at = nodes.length - 1; at >= 0; at -= 1) {
        const entry = nodes[at]
        if (index < entry.start) continue
        const length = entry.node.nodeValue?.length ?? 0
        const offset = index - entry.start
        if (offset > length) continue
        return { node: entry.node, offset }
      }
      return null
    }

    /**
     * Rects for every citation mark on the current Sidebar content.
     * @returns {{top: number, left: number, width: number, height: number, deep?: boolean}[]} viewport rects.
     */
    function markRanges() {
      const items = []
      const limit = 400
      for (const surface of visibleSurfaces()) {
        const citations = draftCitations(surface.sessionId)
        if (citations.length === 0) continue
        const view = flatText(surface.root)
        if (view.text === '' || view.nodes.length === 0) continue
        // Every citation contributes the spans of its own lines; overlapping spans
        // deepen each other, so two partial citations of one passage still stack.
        const spans = []
        for (const lines of citations) {
          const pattern = citationPattern(lines)
          let found = 0
          let match = pattern.exec(view.text)
          while (match !== null && found < MARKS_OCCURRENCES && spans.length < 200) {
            spans.push({ from: match.index, to: match.index + match[0].length })
            found += 1
            match = pattern.exec(view.text)
          }
        }
        if (spans.length === 0) continue
        const points = []
        for (const span of spans) points.push(span.from, span.to)
        points.sort((left, right) => left - right)
        for (let index = 0; index + 1 < points.length && items.length < limit; index += 1) {
          const from = points[index]
          const to = points[index + 1]
          if (to <= from) continue
          let count = 0
          for (const span of spans) {
            if (span.from <= from && span.to >= to) count += 1
          }
          if (count === 0) continue
          const start = pointAt(view.nodes, from)
          const end = pointAt(view.nodes, to)
          if (start === null || end === null) continue
          const range = document.createRange()
          range.setStart(start.node, start.offset)
          range.setEnd(end.node, end.offset)
          items.push({ range, depth: Math.min(MARKS_WEIGHT_CAP, count) })
        }
      }
      return items
    }
    /**
     * Whether two rect lists describe the same wash layer.
     * @param {object[]} left - previous list.
     * @param {object[]} right - next list.
     * @returns {boolean} whether they are interchangeable.
     */
    function sameRects(left, right) {
      if (left.length !== right.length) return false
      for (let index = 0; index < left.length; index += 1) {
        const a = left[index]
        const b = right[index]
        if (Math.abs(a.top - b.top) > 0.5 || Math.abs(a.left - b.left) > 0.5
          || Math.abs(a.width - b.width) > 0.5 || Math.abs(a.height - b.height) > 0.5) return false
      }
      return true
    }

    /** Coats: the Highlight API paints behind the glyphs, so text stays readable. */
    const MARK_CSS = [
      '::highlight(sidebar-quote-1){background-color:rgba(255,208,40,0.22)}',
      '::highlight(sidebar-quote-2){background-color:rgba(255,196,10,0.38)}',
      '::highlight(sidebar-quote-3){background-color:rgba(255,170,0,0.52);color:#1a1205}',
      '::highlight(sidebar-quote-4){background-color:rgba(255,140,0,0.68);color:#1a1205}',
      '.sq-mark{position:fixed;z-index:1;pointer-events:none;border-radius:2px;background:rgba(255,205,40,0.3)}',
      '.sq-mark--deep{position:fixed;z-index:1;pointer-events:none;border-radius:2px;background:rgba(255,150,0,0.16)}',
    ].join('')

    /** One registry name per coat depth, deepest last. */
    const HIGHLIGHT_NAMES = ['sidebar-quote-1', 'sidebar-quote-2', 'sidebar-quote-3', 'sidebar-quote-4']

    /**
     * The CSS Custom Highlight registry, when this browser has one.
     * @returns {object | undefined} the registry, or undefined without the API.
     */
    function highlightRegistry() {
      try {
        const api = window.CSS
        if (api === undefined || api === null || api.highlights === undefined) return undefined
        if (typeof window.Highlight !== 'function') return undefined
        return api.highlights
      } catch (_error) {
        return undefined
      }
    }

    /**
     * Paint every coat through the Highlight API. Because a highlight paints under
     * the text, a deep coat can never hide what it marks.
     * @param {{range: Range, depth: number}[]} items - ranges by coat depth.
     * @returns {boolean} whether the API took them (false = fall back to rectangles).
     */
    function paintHighlights(items) {
      const registry = highlightRegistry()
      if (registry === undefined) return false
      try {
        for (let level = 0; level < HIGHLIGHT_NAMES.length; level += 1) {
          // One strength per overlap count. Asking the browser to composite four
          // translucent highlight passes is not something to depend on, so each
          // segment carries the strength its own overlap count earned.
          const ranges = items.filter(item => item.depth === level + 1).map(item => item.range)
          if (ranges.length === 0) registry.delete(HIGHLIGHT_NAMES[level])
          else registry.set(HIGHLIGHT_NAMES[level], new window.Highlight(...ranges))
        }
        return true
      } catch (error) {
        console.error('[sidebar-quote] highlight paint failed:', error)
        return false
      }
    }

    /** Remove every coat this plugin owns. */
    function clearHighlights() {
      const registry = highlightRegistry()
      if (registry === undefined) return
      for (const name of HIGHLIGHT_NAMES) {
        try {
          registry.delete(name)
        } catch (_error) {
          /* Nothing to clear. */
        }
      }
    }

    /** Viewport rectangles for the fallback painter (no Highlight API). */
    function rectsOf(items) {
      const rects = []
      const limit = 400
      for (const item of items) {
        const clientRects = item.range.getClientRects()
        for (let pass = 0; pass < item.depth && rects.length < limit; pass += 1) {
          for (let index = 0; index < clientRects.length && index < MARKS_RECTS; index += 1) {
            const box = clientRects[index]
            if (box.width < 2 || box.height < 2) continue
            if (rects.length >= limit) break
            rects.push({
              top: box.top,
              left: box.left,
              width: box.width,
              height: box.height,
              ...(pass === 0 ? {} : { deep: true }),
            })
          }
        }
      }
      return rects
    }
    /**
     * The wash layer: keeps every cited passage tinted inside the Sidebar, and
     * deepens the tint where the draft cites the same text again.
     * @returns {object | null} the fixed rectangles, or null without citations.
     */
    function MarkPainter() {
      const [rects, setRects] = React.useState([])

      React.useEffect(() => {
        let live = true
        let frame = 0
        const subscriptions = new Map()
        const paint = () => {
          frame = 0
          if (!live) return
          syncSessions()
          const items = markRanges()
          const painted = paintHighlights(items)
          const next = painted ? [] : rectsOf(items)
          setRects((previous) => (sameRects(previous, next) ? previous : next))
        }
        const schedule = () => {
          if (frame !== 0) return
          frame = window.requestAnimationFrame(paint)
        }
        // One draft subscription per visible Session: deleting a pill or clearing
        // the draft must repaint the wash immediately.
        const syncSessions = () => {
          const seen = new Set()
          for (const surface of visibleSurfaces()) {
            const id = surface.sessionId
            seen.add(id)
            if (subscriptions.has(id)) continue
            try {
              const input = sessionInput(id)
              const off = input?.state?.subscribe?.(schedule)
              if (typeof off === 'function') subscriptions.set(id, off)
            } catch (error) {
              console.error('[sidebar-quote] draft subscription failed:', error)
            }
          }
          for (const [id, off] of [...subscriptions]) {
            if (seen.has(id)) continue
            subscriptions.delete(id)
            try {
              off()
            } catch (_error) {
              /* A dead store cannot be unsubscribed. */
            }
          }
        }
        const onMutation = (records) => {
          for (const record of records) {
            const target = record.target
            const element = target === null || target === undefined
              ? null
              : target.nodeType === 1 ? target : target.parentElement
            if (element !== null && typeof element.closest === 'function'
              && element.closest('[data-sidebar-right-session]') !== null) {
              invalidateFlatText()
              schedule()
              return
            }
          }
        }
        const unsubscribe = subscribeMarks(schedule)
        document.addEventListener('selectionchange', schedule)
        document.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        const observer = typeof MutationObserver === 'function'
          ? new MutationObserver(onMutation)
          : undefined
        observer?.observe(document.body, { childList: true, subtree: true, characterData: true })
        schedule()
        return () => {
          live = false
          unsubscribe()
          document.removeEventListener('selectionchange', schedule)
          document.removeEventListener('scroll', schedule, true)
          window.removeEventListener('resize', schedule)
          observer?.disconnect()
          for (const off of subscriptions.values()) {
            try {
              off()
            } catch (_error) {
              /* Ignore a store that already went away. */
            }
          }
          subscriptions.clear()
          clearHighlights()
          if (frame !== 0) window.cancelAnimationFrame(frame)
        }
      }, [])

      if (rects.length === 0) return h('style', null, MARK_CSS)
      return h(React.Fragment, null,
        h('style', null, MARK_CSS),
        ...rects.map((rect, index) => h('div', {
          key: String(index),
          className: rect.deep === true ? 'sq-mark sq-mark--deep' : 'sq-mark',
          style: {
            top: String(rect.top) + 'px',
            left: String(rect.left) + 'px',
            width: String(rect.width) + 'px',
            height: String(rect.height) + 'px',
          },
        })),
      )
    }


    /**
     * The number the next review pill carries: one past the highest review
     * already in the draft, or 1 for a fresh draft. Purely draft-derived, so it
     * never jumps, never repeats, and reuses a freed number once pills are gone.
     * @param {object | undefined} input - Session input facade.
     * @returns {number} the number the new pill carries.
     */
    function nextReviewNumber(input) {
      let highest = 0
      try {
        const occurrences = input?.state?.getSnapshot?.()?.occurrences ?? []
        for (const occurrence of occurrences) {
          if (occurrence === null || typeof occurrence !== 'object') continue
          if (occurrence.source !== SOURCE) continue
          const payload = decodeRef(occurrence.ref)
          if (payload === null || payload.kind !== 'review') continue
          if (typeof payload.n === 'number' && payload.n > highest) highest = payload.n
        }
      } catch (_error) {
        /* A missing draft projection numbers this pill as the first one. */
      }
      return highest + 1
    }

    /**
     * Insert one pill.
     * - 引用: a citation pill whose visible label is the quoted text.
     * - 评论: a pill labelled with the remark that carries the quoted text AND the
     *   evaluation inside its reference, so the composer stays one short pill.
     * @param {object} props - slot component props.
     * @param {object} target - selection facts.
     * @param {{review?: boolean, comment?: string}} [options] - review variant.
     * @returns {{applied: boolean, fallback: boolean}} the outcome.
     */
    function insertQuote(props, target, options) {
      const outcome = { applied: false, fallback: false }
      const review = options !== undefined && options !== null && options.review === true
      const comment = review && typeof options.comment === 'string' ? options.comment.trim() : ''
      const actions = props.inputActions
      const input = resolveInput(props.sessionId)
      const path = target.path ?? props.absolutePath ?? ''
      const address = target.address
        ?? (props.sessionId === undefined || path === '' ? undefined : fileAddress(props.sessionId, path))
      const n = review ? nextReviewNumber(input) : undefined
      const payload = {
        v: 1,
        kind: review ? 'review' : 'quote',
        ...(n === undefined ? {} : { n }),
        ...(address === undefined ? {} : { address }),
        ...(props.sessionId === undefined ? {} : { sessionId: props.sessionId }),
        ...(target.cwd === undefined ? {} : { cwd: target.cwd }),
        path,
        ...(target.line === undefined ? {} : { line: target.line }),
        ...(target.endLine === undefined ? {} : { endLine: target.endLine }),
        ...(target.colStart === undefined ? {} : { colStart: target.colStart }),
        ...(target.colEnd === undefined ? {} : { colEnd: target.colEnd }),
        ...(target.text === '' ? {} : { excerpt: target.text }),
        ...(target.truncated === true ? { truncated: true } : {}),
        ...(comment === '' ? {} : { comment }),
      }
      const range = rangeOf(payload)
      // 评论 shows the remark; 引用 shows the quoted text itself. Both are
      // built from plain parts, so a missing locale string can never surface.
      const label = review
        ? reviewLabelOf(payload)
        : (excerptLabel(payload.excerpt) || (baseName(path) + range))
      const summary = {
        label,
        title: path === '' ? 'document' : path,
        detail: range === '' ? undefined : range.slice(1),
        body: review ? (comment !== '' ? comment : (payload.excerpt ?? path)) : (payload.excerpt ?? path),
      }

      if (input !== undefined && plugin.chipReady) {
        try {
          // A pill welded to existing text reads as one word; start on its own line.
          const draft = draftOf(input)
          if (draft.trim() !== '' && !/\n\s*$/.test(draft)) {
            const lead = capture(actions)
            if (lead !== undefined) input.insertText('\n', lead)
          }
          const span = capture(actions)
          if (span !== undefined) {
            outcome.applied = input.insertReference({
              source: SOURCE,
              ref: encodeRef(payload),
              label,
              appearance: 'file',
              clipboardText: label,
            }, span) === true
          }
        } catch (error) {
          console.error('[sidebar-quote] pill insertion failed:', error)
          outcome.applied = false
        }
      }

      if (!outcome.applied) {
        // The composer refused a pill: keep the quote (and the evaluation) as a
        // quote block, with the source inside the text so it cannot be lost.
        const quoteText = citationPlain(payload)
        try {
          if (input !== undefined) outcome.applied = input.insertQuote(quoteText, summary) === true
          if (!outcome.applied && typeof actions?.insertQuote === 'function') {
            outcome.applied = actions.insertQuote(quoteText, summary) === true
          }
        } catch (error) {
          console.error('[sidebar-quote] quote fallback failed:', error)
          outcome.applied = false
        }
        outcome.fallback = outcome.applied
      }

      if (outcome.applied && input !== undefined) {
        try {
          input.focus()
        } catch (error) {
          console.error('[sidebar-quote] composer focus failed:', error)
        }
      }
      if (outcome.applied) {
        // The wash is derived from the draft; ask the painter for a fresh pass.
        emitMarks()
      }
      return outcome
    }

    // ---- input-trigger source: pill click + model serialization -------------------

    /**
     * Open one cited file in whichever viewer owns the Sidebar.
     * @param {string} sessionId - Session the citation belongs to.
     * @param {string} path - the cited file.
     * @param {number | undefined} line - 1-based line to reveal.
     * @param {number | undefined} endLine - last line of the cited span.
     * @param {string | undefined} cwd - workspace root the path resolves against.
     * @returns {boolean} whether a viewer accepted it.
     */
    function openCited(sessionId, path, line, endLine, cwd) {
      if (typeof sessionId !== 'string' || sessionId === '' || typeof path !== 'string' || path === '') return false
      const better = plugin.ctx?.get?.('betterSidebar')
      if (better !== undefined && typeof better.openFile === 'function') {
        try {
          better.openFile(
            { sessionId, ...(typeof cwd === 'string' && cwd !== '' ? { cwd } : {}) },
            path,
            undefined,
            typeof line === 'number'
              ? { line, ...(typeof endLine === 'number' && endLine > line ? { lineEnd: endLine } : {}) }
              : undefined,
          )
          return true
        } catch (error) {
          console.warn('[sidebar-quote] better-sidebar open failed:', error)
        }
      }
      const sidebar = plugin.ctx?.get?.('sidebarRight')
      if (sidebar === undefined || typeof sidebar.openResource !== 'function') return false
      try {
        const address = fileAddress(sessionId, path)
        if (typeof line === 'number') sidebar.openResource(address, { params: { line } })
        else sidebar.openResource(address)
        return true
      } catch (error) {
        console.error('[sidebar-quote] could not open the cited document:', error)
        return false
      }
    }

    /**
     * Open the cited file where the reader actually reads it.
     * @param {object} _session - session projection (unused).
     * @param {object} reference - chip reference (`ref` and `appearance`).
     * @returns {boolean} whether a preview was opened.
     */
    function openReference(_session, reference) {
      const payload = decodeRef(reference?.ref)
      if (payload === null) return false
      // A review pill is its own editor: clicking it reopens the panel instead of
      // the file. Without a mounted panel the click keeps its old meaning.
      if (payload.kind === 'review' && editBus.listeners.size > 0) {
        requestEdit(reference.ref, payload)
        return true
      }
      const path = typeof payload.path === 'string' && payload.path !== '' ? payload.path : ''
      const address = typeof payload.address === 'string' && payload.address !== '' ? payload.address : undefined
      if (path === '' && address !== undefined) {
        const sidebar = plugin.ctx?.get?.('sidebarRight')
        if (sidebar === undefined || typeof sidebar.openResource !== 'function') return false
        try {
          if (typeof payload.line === 'number') sidebar.openResource(address, { params: { line: payload.line } })
          else sidebar.openResource(address)
          return true
        } catch (error) {
          console.error('[sidebar-quote] could not open the cited document:', error)
          return false
        }
      }
      return openCited(
        typeof payload.sessionId === 'string' ? payload.sessionId : '',
        path,
        typeof payload.line === 'number' ? payload.line : undefined,
        typeof payload.endLine === 'number' ? payload.endLine : undefined,
        typeof payload.cwd === 'string' ? payload.cwd : undefined,
      )
    }

    /**
     * Model-facing serialization of one pill at submit time.
     * @param {string} ref - the reference id.
     * @returns {Promise<string>} prompt text.
     */
    function serialize(ref) {
      const payload = decodeRef(ref)
      if (payload === null) return Promise.reject(new Error('sidebar-quote: unreadable reference'))
      return Promise.resolve(citationText(payload))
    }

    /**
     * The trigger source: no candidates (it never opens a menu), a codec for
     * submit-time expansion, and an open handler for the pill's click.
     * @returns {object} one InputTriggerSource.
     */
    function createSource() {
      return {
        trigger: '@',
        name: SOURCE,
        order: 0,
        showGroupTitle: false,
        candidates: () => Promise.resolve([]),
        onPick: () => undefined,
        openReference,
        codec: { serialize },
      }
    }

    // ---- review editing: reopen the panel for an existing comment pill ------------

    /** Requests to edit one pill that is already in the draft. */
    const editBus = { listeners: new Set() }

    /**
     * Subscribe to "edit this review pill" requests.
     * @param {(ref: string, payload: object) => void} listener - the mounted panel.
     * @returns {() => void} the disposer.
     */
    function subscribeEdit(listener) {
      editBus.listeners.add(listener)
      return () => { editBus.listeners.delete(listener) }
    }

    /**
     * Ask the mounted panel to edit one review pill.
     * @param {string} ref - the chip's current reference.
     * @param {object} payload - its decoded facts.
     */
    function requestEdit(ref, payload) {
      for (const listener of [...editBus.listeners]) {
        try {
          listener(ref, payload)
        } catch (error) {
          console.error('[sidebar-quote] edit request failed:', error)
        }
      }
    }

    /**
     * Viewport box of one composer chip carrying a given label.
     * @param {string} label - the chip's visible text.
     * @returns {{top: number, bottom: number, left: number, right: number}} the box.
     */
    function chipRectOf(label) {
      try {
        for (const chip of document.querySelectorAll('[data-composer-chip="sidebar-quote"]')) {
          if ((chip.textContent ?? '').trim() !== label) continue
          const rect = chip.getBoundingClientRect()
          if (rect.width > 0 || rect.height > 0) {
            return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
          }
        }
      } catch (_error) {
        /* A missing composer chip only costs us the anchor position. */
      }
      const bottom = Math.max(80, window.innerHeight - 180)
      return { top: bottom, bottom, left: 80, right: 80 }
    }

    /**
     * Replace one review pill already in the draft, leaving every other chip and
     * every composer quote untouched: the draft is rewritten through the Session
     * input's semantic setter, which restores chips and quotes from the snapshot.
     * @param {object} props - slot component props.
     * @param {string} originalRef - the reference of the pill being edited.
     * @param {object} payload - the edited review facts.
     * @returns {boolean} whether the draft accepted the rewrite.
     */
    function applyReviewEdit(props, originalRef, payload) {
      const input = resolveInput(props.sessionId)
      if (input === undefined || typeof input.setDraft !== 'function') return false
      let snapshot
      try {
        snapshot = input.state?.getSnapshot?.()
      } catch (_error) {
        snapshot = undefined
      }
      if (snapshot === undefined || snapshot === null) return false
      const occurrences = Array.isArray(snapshot.occurrences) ? snapshot.occurrences : []
      const index = occurrences.findIndex(occurrence => occurrence?.ref === originalRef
        && occurrence.source === SOURCE)
      if (index < 0) return false
      const edited = occurrences[index]
      const start = Number(edited.offset) || 0
      const length = Math.max(0, Number(edited.length) || 0)
      // The label now carries the remark, so its WIDTH changes with an edit: the
      // draft text is rebuilt around the new label and everything after it shifts.
      const nextLabel = reviewLabelOf(payload)
      const nextRef = encodeRef(payload)
      const draftText = String(snapshot.draft ?? '')
      const delta = nextLabel.length - length
      const nextText = draftText.slice(0, start) + nextLabel + draftText.slice(start + length)
      const references = occurrences.map((occurrence, at) => {
        if (at === index) {
          return {
            source: occurrence.source,
            ref: nextRef,
            offset: start,
            length: nextLabel.length,
            label: nextLabel,
            clipboardText: nextLabel,
            ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
            ...(occurrence.invalid === true ? { invalid: true } : {}),
          }
        }
        const offset = Number(occurrence.offset) || 0
        return {
          source: occurrence.source,
          ref: occurrence.ref,
          offset: offset > start ? offset + delta : offset,
          length: occurrence.length,
          label: occurrence.label,
          clipboardText: occurrence.clipboardText,
          ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
          ...(occurrence.invalid === true ? { invalid: true } : {}),
        }
      })
      const quotes = Array.isArray(snapshot.quotes)
        ? snapshot.quotes.map((quote) => {
          const offset = Number(quote.offset) || 0
          return {
            offset: offset > start ? offset + delta : offset,
            length: quote.length,
            text: quote.text,
            ...(quote.summary === undefined ? {} : { summary: quote.summary }),
          }
        })
        : []
      try {
        input.setDraft({ text: nextText, references, quotes })
        if (typeof input.focus === 'function') input.focus()
        emitMarks()
        return true
      } catch (error) {
        console.error('[sidebar-quote] review rewrite failed:', error)
        return false
      }
    }

    // ---- sent-message pill: collapse one citation block back into a pill ----------

    /** UserText id of one serialized citation block. */
    const CITATION_TEXT_ID = 'sidebar-quote-citation'

    /** One source line inside a quoted block. */
    const CITE_LINE = /^(?:（引自\s*(.+?)）|\(Quoted from\s*(.+?)\)|引自\s+(.+?)|Quoted from\s+(.+?))(?:\s.*)?$/

    /** One numbered review line inside a quoted block. */
    const REVIEW_LINE = /^(?:(?:评论|评价)\s*(\d+)[:：]\s*|(?:Comment|Review)\s*(\d+):\s*)(.+)$/

    /**
     * Read `path:12-14` back into parts; a Windows drive letter stays intact.
     * @param {string} cite - citation tail.
     * @returns {{path: string, line?: number, endLine?: number}} the parts.
     */
    function parseCite(cite) {
      const plain = String(cite ?? '').replace(/:char\.at\([^)]*\)$/u, '')
  const match = /^(.*?)(?::(\d+)(?:-(\d+))?)?$/u.exec(plain)
      if (match === null || match[1] === undefined || match[1] === '') return { path: String(cite ?? '') }
      const line = match[2] === undefined ? undefined : Number(match[2])
      const endLine = match[3] === undefined ? undefined : Number(match[3])
      return {
        path: match[1],
        ...(line === undefined ? {} : { line }),
        ...(endLine === undefined ? {} : { endLine }),
      }
    }

    /**
     * Claim one quoted citation block and read its facts back out of the text.
     * @param {string} text - complete message text.
     * @param {number} from - first offset to consider.
     * @returns {object | undefined} the user-text node, or undefined.
     */
    function citationBlockAt(text, from) {
      let cursor = from
      while (cursor < text.length) {
        const lineEnd = text.indexOf('\n', cursor)
        const line = text.slice(cursor, lineEnd < 0 ? text.length : lineEnd)
        if (line.startsWith('>')) break
        if (lineEnd < 0) return undefined
        cursor = lineEnd + 1
      }
      if (cursor >= text.length) return undefined
      const start = cursor
      // Read the whole quoted run, then claim only its FIRST block: two citations
      // typed back to back must stay two pills, not one.
      const run = []
      while (cursor < text.length) {
        const lineEnd = text.indexOf('\n', cursor)
        const line = text.slice(cursor, lineEnd < 0 ? text.length : lineEnd)
        if (!line.startsWith('>')) break
        run.push({ body: line.replace(/^>\s?/, ''), end: lineEnd < 0 ? text.length : lineEnd })
        cursor = lineEnd < 0 ? text.length : lineEnd + 1
      }
      if (run.length < 2) return undefined
      const citeIndex = run.findIndex(entry => CITE_LINE.test(entry.body))
      if (citeIndex < 0) return undefined
      const citeMatch = CITE_LINE.exec(run[citeIndex].body)
      const cite = String(citeMatch?.[1] ?? citeMatch?.[2] ?? citeMatch?.[3] ?? citeMatch?.[4] ?? '')
        .trim()
        .replace(/^@/, '')
        .replace(/^"|"$/g, '')
      if (cite === '') return undefined
      const excerpt = run.slice(0, citeIndex).map(entry => entry.body).join('\n').replace(/\s+$/u, '')
      let last = citeIndex
      let comment = ''
      let n
      for (let at = citeIndex + 1; at < run.length; at += 1) {
        const line = run[at].body
        if (line.trim() === '') continue
        const match = REVIEW_LINE.exec(line)
        if (match === null) break
        n = Number(match[1] ?? match[2])
        comment = String(match[3] ?? '').trim()
        last = at
        break
      }
      const reviewed = typeof n === 'number' && Number.isFinite(n)
      return {
        id: CITATION_TEXT_ID,
        start,
        end: run[last].end,
        data: {
          kind: reviewed ? 'review' : 'quote',
          ...(reviewed ? { n } : {}),
          cite,
          excerpt,
          ...(comment === '' ? {} : { comment }),
        },
      }
    }
    /**
     * Claim one citation element: `<@location quoted text/>::remark`. The quoted text
     * and the remark may both span lines; the remark runs to the next element or the
     * end of the message.
     * @param {string} text - complete message text.
     * @param {number} from - first offset to consider.
     * @returns {object | undefined} the user-text node, or undefined.
     */
    function citationTagAt(text, from) {
      let cursor = from
      while (cursor < text.length && /\s/u.test(text.charAt(cursor))) cursor += 1
      if (text.slice(cursor, cursor + 2) !== '<@') return undefined
      const close = text.indexOf('/>', cursor + 2)
      if (close < 0) return undefined
      const inner = text.slice(cursor + 2, close)
      let location = ''
      let body = ''
      if (inner.startsWith('"')) {
        const endQuote = inner.indexOf('"', 1)
        if (endQuote < 0) return undefined
        location = inner.slice(1, endQuote)
        body = inner.slice(endQuote + 1)
      } else {
        const space = inner.search(/\s/u)
        if (space < 0) return undefined
        location = inner.slice(0, space)
        body = inner.slice(space + 1)
      }
      location = location.trim()
      const excerpt = body.replace(/^\s+/u, '').trim()
      if (location === '' || excerpt === '') return undefined
      let end = close + 2
      let remark = ''
      if (text.slice(end, end + 2) === '::') {
        const nextStart = text.indexOf('<@', end + 2)
        const stop = nextStart < 0 ? text.length : nextStart
        remark = text.slice(end + 2, stop).trim()
        end = stop
      }
      return {
        id: CITATION_TEXT_ID,
        start: cursor,
        end,
        data: {
          kind: remark === '' ? 'quote' : 'review',
          cite: location,
          excerpt,
          ...(remark === '' ? {} : { comment: remark }),
        },
      }
    }
    /**
     * Claim one citation line: `@path:12-20:char.at(3,58) 「quoted text」the remark`.
     * The remark sits outside the quotes, exactly as the reader wrote it.
     * @param {string} text - complete message text.
     * @param {number} from - first offset to consider.
     * @returns {object | undefined} the user-text node, or undefined.
     */
    function citationMentionAt(text, from) {
      let cursor = from
      while (cursor < text.length && /\s/u.test(text.charAt(cursor))) cursor += 1
      if (text.charAt(cursor) !== '@') return undefined
      // Claim only the citation itself. Anything the reader typed after the closing
      // bracket stays their own text: the pill renders, their words follow it.
      const match = /^(@[^「」]*?)\s*「([\s\S]*?)」/u.exec(text.slice(cursor))
      if (match === null) return undefined
      const cite = String(match[1] ?? '').replace(/^@/, '').trim()
      const excerpt = String(match[2] ?? '').trim()
      if (cite === '' || excerpt === '') return undefined
      const afterQuote = cursor + match[0].length
      const lineEnd = nextLineEnd(text, afterQuote)
      const restOfLine = text.slice(afterQuote, lineEnd).trim()
      // A remark is the marker line directly under a citation-only line.
      const remarkMatch = restOfLine === '' ? /^> (.+)$/u.exec(text.slice(lineEnd + 1, nextLineEnd(text, lineEnd + 1)).trimEnd()) : null
      const remark = remarkMatch === null ? '' : String(remarkMatch[1] ?? '').trim()
      const stop = remarkMatch === null ? afterQuote : nextLineEnd(text, lineEnd + 1)
      return {
        id: CITATION_TEXT_ID,
        start: cursor,
        end: stop,
        data: {
          kind: remark === '' ? 'quote' : 'review',
          cite,
          excerpt,
          ...(remark === '' ? {} : { comment: remark }),
        },
      }
    }
    /**
     * Offset just past the line that starts at one index.
 * @param {string} text - the message text.
 * @param {number} at - the line start.
 * @returns {number} the end offset (exclusive).
 */
function nextLineEnd(text, at) {
  const lineEnd = text.indexOf('\n', at)
  return lineEnd < 0 ? text.length : lineEnd
}

    /**
     * Claim one inline citation: `<ref>quote</ref> remark（引自 @path:12-14:char.at(5,7)）`.
     * The remark stays outside the reference, exactly as the reader wrote it.
     * @param {string} text - complete message text.
     * @param {number} from - first offset to consider.
     * @returns {object | undefined} the user-text node, or undefined.
     */
    function citationInlineAt(text, from) {
      const opening = '<ref>'
      let cursor = from
      while (cursor < text.length && /\s/u.test(text.charAt(cursor))) cursor += 1
      if (text.slice(cursor, cursor + opening.length) !== opening) return undefined
      const close = text.indexOf('</ref>', cursor + opening.length)
      if (close < 0) return undefined
      const lineEnd = text.indexOf('\n', close)
      const end = lineEnd < 0 ? text.length : lineEnd
      const line = text.slice(close + '</ref>'.length, end)
      const source = /(?:（引自\s*([^）]*)）|\(Quoted from\s*([^)]*)\))\s*$/u.exec(line)
      const cite = String(source?.[1] ?? source?.[2] ?? '')
        .trim()
        .replace(/^@/, '')
        .replace(/^"|"$/g, '')
      const excerpt = text.slice(cursor + opening.length, close).trim()
      if (excerpt === '' || cite === '') return undefined
      const remark = (source === null ? line : line.slice(0, source.index)).trim()
      return {
        id: CITATION_TEXT_ID,
        start: cursor,
        end,
        data: {
          kind: remark === '' ? 'quote' : 'review',
          cite,
          excerpt,
          ...(remark === '' ? {} : { comment: remark }),
        },
      }
    }
    /**
     * The UserText rule that turns a sent citation block back into one pill.
     * @returns {object} one UserTextRule.
     */
    function createCitationRule() {
      return {
        id: CITATION_TEXT_ID,
        order: -1,
        match (text, from) {
          if (typeof text !== 'string' || text === '') return undefined
          return citationTagAt(text, from) ?? citationMentionAt(text, from) ?? citationInlineAt(text, from) ?? citationBlockAt(text, from)
        },
      }
    }

    /** Transcript pill styling: the same hairline chip as the composer's. */
    const CITATION_CSS = [
      '.sq-cite{position:relative;display:inline-flex;align-items:center;gap:4px;max-width:340px;vertical-align:baseline;',
      'padding:0 9px;border:0;border-radius:999px;',
      'background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);color:var(--dsw-alias-label-primary);',
      'box-shadow:inset 0 0 0 0.5px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);',
      'font-size:11.5px;line-height:20px;cursor:pointer;user-select:none}',
      '.sq-cite:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}',
      '.sq-cite:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.sq-cite-icon{flex:none;color:var(--dsw-alias-label-secondary)}',
      '.sq-cite-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sq-cite-card{display:none;position:absolute;left:0;bottom:calc(100% + 6px);width:min(420px,72vw);max-height:280px;',
      'overflow:auto;padding:8px 10px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);',
      'background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,0.18));',
      'color:var(--dsw-alias-label-primary);font-size:12px;white-space:pre-wrap;cursor:default;z-index:40}',
      '.sq-cite:hover .sq-cite-card,.sq-cite:focus-visible .sq-cite-card{display:block}',
      '.sq-cite-source{display:block;margin-top:6px;color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.sq-cite-comment{display:block;margin-top:6px}',
    ].join('')

    /**
     * One sent citation rendered as a pill: the quoted text, its source, and a
     * review's remark stay inside the hover card instead of sprawling in the message.
     * @param {object} props - `node` (parsed facts) plus the injected opener.
     * @returns {object} the pill and its card.
     */
    function CitationNode(props) {
      const data = props.node?.data ?? {}
      const excerpt = typeof data.excerpt === 'string' ? data.excerpt : ''
      const flat = excerpt.replace(/\s+/g, ' ').trim()
      const short = readableText(flat, 42)
      const label = data.kind === 'review'
        ? reviewLabelOf(data)
        : (short === '' ? String(data.cite ?? '') : '“' + short + '”')
      const cite = String(data.cite ?? '')
      const open = () => { props.openCitation?.(cite) }

      return h(React.Fragment, null,
        h('style', null, CITATION_CSS),
        h('span', {
          className: 'sq-cite',
          role: 'button',
          tabIndex: 0,
          title: cite,
          onMouseDown: (event) => { event.preventDefault() },
          onClick: open,
          onKeyDown: (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            open()
          },
        },
          h(QuoteGlyph, null),
          h('span', { className: 'sq-cite-label' }, label),
          h('span', { className: 'sq-cite-card', 'aria-hidden': 'true' },
            excerpt,
            h('span', { className: 'sq-cite-source' }, cite),
            data.comment === undefined ? null : h('span', { className: 'sq-cite-comment' }, String(data.comment)),
          ),
        ),
      )
    }

    // ---- shared bits ---------------------------------------------------------------

    /** 14px glyphs for the two actions. */
    function QuoteGlyph() {
      return h('svg', {
        'aria-hidden': true, width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', className: 'sq-icon',
      },
        h('rect', {
          x: 2.4, y: 3.2, width: 11.2, height: 9.6, rx: 2.2,
          stroke: 'currentColor', strokeWidth: 1.2,
        }),
        h('path', {
          d: 'M6.05 6.55c0-.85.54-1.45 1.45-1.66v.77c-.38.15-.59.38-.59.67h.54v1.84H6.05V6.55Zm2.44 0c0-.85.54-1.45 1.45-1.66v.77c-.38.15-.59.38-.59.67h.54v1.84H8.49V6.55Z',
          fill: 'currentColor',
        }),
      )
    }

    function CommentGlyph() {
      return h('svg', {
        'aria-hidden': true, width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', className: 'sq-icon',
      },
        h('path', {
          d: 'M3.4 3.4h9.2c.66 0 1.2.54 1.2 1.2v5.2c0 .66-.54 1.2-1.2 1.2H7.3L4.4 13.3v-2.3H3.4c-.66 0-1.2-.54-1.2-1.2V4.6c0-.66.54-1.2 1.2-1.2Z',
          stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round',
        }),
        h('circle', { cx: 5.6, cy: 7.2, r: 0.85, fill: 'currentColor' }),
        h('circle', { cx: 8, cy: 7.2, r: 0.85, fill: 'currentColor' }),
        h('circle', { cx: 10.4, cy: 7.2, r: 0.85, fill: 'currentColor' }),
      )
    }

    /**
     * Panel position for one trigger and one measured panel.
     * @param {object | null} anchor - trigger rect snapshot.
     * @param {object | null} box - measured panel size.
     * @returns {{top: number, left: number} | null} viewport coordinates.
     */
    function place(anchor, box) {
      if (anchor === null) return null
      const margin = 12
      const width = box?.width ?? 340
      const height = box?.height ?? 300
      const left = Math.max(margin, Math.min(anchor.right - width, window.innerWidth - width - margin))
      const below = anchor.bottom + 8
      const above = anchor.top - height - 8
      const top = below + height <= window.innerHeight - margin
        ? below
        : Math.max(margin, Math.min(above, window.innerHeight - height - margin))
      return { top, left }
    }

    /**
     * The comment panel: state, insertion, dismissal, and its portal.
     * @param {object} props - slot component props.
     * @param {() => void} restoreFocus - focus target for a cancelled panel.
     * @param {object} ignoreRef - trigger element that must not count as "outside".
     * @returns {{open: Function, close: Function, node: object, active: boolean}} the panel handle.
     */
    function useQuotePanel(props, restoreFocus, ignoreRef) {
      const panelRef = React.useRef(null)
      const inputRef = React.useRef(null)
      const [target, setTarget] = React.useState(null)
      const [anchor, setAnchor] = React.useState(null)
      const [box, setBox] = React.useState(null)
      const [comment, setComment] = React.useState('')
      const [error, setError] = React.useState('')
      const [editing, setEditing] = React.useState(null)
      const t = props.t
      const restore = React.useRef(restoreFocus)
      restore.current = restoreFocus

      const close = React.useCallback((withFocus) => {
        setTarget(null)
        setAnchor(null)
        setBox(null)
        setComment('')
        setError('')
        setEditing(null)
        if (withFocus === false) return
        const focus = restore.current
        if (typeof focus === 'function') focus()
      }, [])

      const open = React.useCallback((next, rect) => {
        if (next === null || rect === null) return
        setAnchor({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right })
        setBox(null)
        setTarget(next)
        setComment('')
        setError('')
        setEditing(null)
      }, [])

      /**
       * Reopen the panel over one review pill already in the draft.
       * @param {string} ref - the pill's current reference.
       * @param {object} payload - its decoded facts.
       */
      const openEdit = React.useCallback((ref, payload) => {
        const rect = chipRectOf(reviewLabelOf(payload))
        setAnchor({ ...rect })
        setBox(null)
        setTarget({
          text: typeof payload?.excerpt === 'string' ? payload.excerpt : '',
          path: payload?.path,
          line: payload?.line,
          endLine: payload?.endLine,
          address: payload?.address,
          cwd: payload?.cwd,
          truncated: payload?.truncated === true,
        })
        setComment(typeof payload?.comment === 'string' ? payload.comment : '')
        setError('')
        setEditing({ ref, payload })
      }, [])

      const insert = React.useCallback(() => {
        if (target === null) return
        if (editing !== null) {
          const updated = {
            ...editing.payload,
            ...(comment.trim() === '' ? {} : { comment: comment.trim() }),
          }
          if (comment.trim() === '') delete updated.comment
          if (applyReviewEdit(props, editing.ref, updated)) {
            close(false)
            return
          }
          setError(t('editFailed'))
          return
        }
        // The evaluation rides INSIDE the pill, so the composer gains one
        // numbered chip and nothing else.
        const outcome = insertQuote(props, target, { review: true, comment })
        if (!outcome.applied) {
          setError(t('insertFailed'))
          return
        }
        // insertQuote already moved focus into the composer; keep it there.
        close(false)
      }, [props, target, comment, editing, close, t])

      // Measure the rendered panel so an overflowing footer flips above the trigger.
      React.useLayoutEffect(() => {
        if (target === null) return
        const element = panelRef.current
        if (element === null || element === undefined) return
        const width = element.offsetWidth
        const height = element.offsetHeight
        setBox(previous => previous !== null && previous.width === width && previous.height === height
          ? previous
          : { width, height })
      }, [target, comment, error])

      React.useEffect(() => {
        if (target === null) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return
          event.preventDefault()
          event.stopPropagation()
          close(true)
        }
        document.addEventListener('keydown', onKeyDown, true)
        const frame = window.requestAnimationFrame(() => { inputRef.current?.focus?.() })
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          window.cancelAnimationFrame(frame)
        }
      }, [target, close])

      React.useEffect(() => {
        if (target === null) return undefined
        const onPointerDown = (event) => {
          const node = event.target
          if (!(node instanceof Node)) return
          if (panelRef.current?.contains(node) === true) return
          if (ignoreRef?.current?.contains(node) === true) return
          // The page itself stays interactive: this is a popover, not a modal.
          close(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        return () => { document.removeEventListener('pointerdown', onPointerDown, true) }
      }, [target, close, ignoreRef])

      const position = place(anchor, box)
      const range = target === null ? '' : rangeOf(target)
      const sourcePath = target === null ? '' : (target.path ?? '')
      const sourceText = sourcePath === '' ? '' : t('sourceLine', { path: sourcePath, range })

      const node = target === null || position === null ? null : createPortal(
        h('div', {
          ref: panelRef,
          className: 'sq-popover',
          role: 'dialog',
          'aria-label': editing === null ? t('popoverTitle') : t('editTitle'),
          style: { top: String(position.top) + 'px', left: String(position.left) + 'px' },
        },
          h('div', { className: 'sq-head' },
            h('span', { className: 'sq-title' }, editing === null ? t('popoverTitle') : t('editTitle')),
            h('button', {
              type: 'button',
              className: 'sq-close',
              title: t('close'),
              'aria-label': t('close'),
              onClick: () => { close(true) },
            }, '×'),
          ),
          sourceText === '' ? null : h('div', { className: 'sq-source', title: sourceText }, sourceText),
          target.text !== ''
            ? h('blockquote', { className: 'sq-excerpt' }, target.text)
            : h('p', { className: 'sq-note' }, t('noSelection')),
          h('textarea', {
            ref: inputRef,
            className: 'sq-comment',
            rows: 3,
            value: comment,
            placeholder: t('placeholder'),
            'aria-label': t('commentLabel'),
            onChange: (event) => { setComment(event.target.value) },
            onKeyDown: (event) => {
              if (event.isComposing || event.keyCode === 229) return
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                insert()
              }
            },
          }),
          error === '' ? null : h('p', { className: 'sq-error', role: 'alert' }, error),
          h('div', { className: 'sq-foot' },
            h('span', { className: 'sq-hint' }, t('keyboardHint')),
            h('div', { className: 'sq-actions' },
              h('button', {
                type: 'button',
                className: 'sq-btn',
                onClick: () => { close(true) },
              }, t('cancel')),
              h('button', {
                type: 'button',
                className: 'sq-btn sq-btn--primary',
                onClick: insert,
              }, editing === null ? t('insert') : t('save')),
            ),
          ),
        ),
        document.body,
      )

      return { open, openEdit, close, node, active: target !== null }
    }

    /**
     * Track the width of the pane holding one header element.
     * @param {object} ref - React ref of the element.
     * @returns {number | undefined} content width, or undefined before measurement.
     */
    function usePaneWidth(ref) {
      const [width, setWidth] = React.useState(undefined)
      React.useEffect(() => {
        const element = ref.current
        if (element === null || element === undefined) return undefined
        const pane = element.closest('[data-textpreview-url]') ?? element.parentElement
        if (pane === null) return undefined
        setWidth(pane.getBoundingClientRect().width)
        if (typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver((entries) => {
          const entry = entries[0]
          if (entry !== undefined) setWidth(entry.contentRect.width)
        })
        observer.observe(pane)
        return () => { observer.disconnect() }
      }, [ref])
      return width
    }

    /**
     * Track the live selection inside the shipped preview.
     * @param {object} ref - React ref of an element inside the preview header.
     * @returns {object | null} the current selection facts.
     */
    function usePreviewSelection(ref) {
      const [selection, setSelection] = React.useState(null)
      React.useEffect(() => {
        const element = ref.current
        if (element === null || element === undefined) return undefined
        let live = true
        const update = () => {
          if (!live) return
          const current = ref.current
          if (current === null || current === undefined) return
          const read = readSelection(current)
          const next = read.text === '' ? null : read
          setSelection((previous) => (sameTarget(previous, next) ? previous : next))
        }
        update()
        document.addEventListener('selectionchange', update)
        return () => {
          live = false
          document.removeEventListener('selectionchange', update)
        }
      }, [ref])
      return selection
    }

    /**
     * Whether two selection snapshots describe the same place.
     * @param {object | null} left - previous snapshot.
     * @param {object | null} right - next snapshot.
     * @returns {boolean} whether they are interchangeable.
     */
    function sameTarget(left, right) {
      if (left === null || right === null) return left === right
      return left.text === right.text
        && left.line === right.line
        && left.endLine === right.endLine
        && left.path === right.path
        && left.address === right.address
    }

    // ---- header controls (shipped document preview only) --------------------------

    /**
     * Header controls: quote at once, or quote with a comment.
     * @param {object} props - owner props (`absolutePath`), standard props, and `t`.
     * @returns {object} the controls and their panel.
     */
    function HeaderActions(props) {
      const rootRef = React.useRef(null)
      const t = props.t
      const paneWidth = usePaneWidth(rootRef)
      const iconOnly = paneWidth !== undefined && paneWidth < LABEL_MIN_WIDTH
      const selection = usePreviewSelection(rootRef)
      const ready = selection !== null
      const restoreFocus = React.useCallback(() => {
        const root = rootRef.current
        const first = root === null || root === undefined ? null : root.querySelector('.sq-seg')
        if (first !== null && typeof first.focus === 'function') first.focus()
      }, [])
      const panel = useQuotePanel(props, restoreFocus)

      const quoteNow = React.useCallback(() => {
        if (selection === null) return
        const outcome = insertQuote(props, selection)
        if (!outcome.applied) notify(props, t('insertFailed'))
      }, [props, selection, t])

      const quoteWithComment = React.useCallback((event) => {
        if (panel.active) {
          panel.close(true)
          return
        }
        if (selection === null) return
        panel.open(selection, event.currentTarget.getBoundingClientRect())
      }, [panel, selection])

      const control = (options) => h('button', {
        type: 'button',
        className: 'sq-seg',
        title: ready ? options.titleWhenReady : t('selectFirst'),
        'aria-label': options.titleWhenReady,
        'aria-disabled': ready ? 'false' : 'true',
        ...(ready ? { 'data-active': 'true' } : {}),
        ...(options.expanded === undefined ? {} : { 'aria-expanded': options.expanded ? 'true' : 'false' }),
        onMouseDown: (event) => { event.preventDefault() },
        onClick: (event) => {
          if (!ready) return
          options.onClick(event)
        },
      },
        h(options.icon, null),
        iconOnly ? null : h('span', null, options.label),
      )

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('span', { ref: rootRef, className: 'sq-root' },
          h('span', { className: 'sq-group', ...(iconOnly ? { 'data-compact': 'true' } : {}) },
            control({
              icon: QuoteGlyph,
              label: t('action'),
              titleWhenReady: t('actionTitle'),
              onClick: quoteNow,
            }),
            control({
              icon: CommentGlyph,
              label: t('actionComment'),
              titleWhenReady: t('actionCommentTitle'),
              expanded: panel.active,
              onClick: quoteWithComment,
            }),
          ),
        ),
        panel.node,
      )
    }

    // ---- floating bar over a Sidebar selection ------------------------------------

    /**
     * Floating bar beside the current right-Sidebar selection: the entry point
     * that also works when another plugin's tab type renders the file.
     * @param {object} props - standard Session props and `t`.
     * @returns {object | null} the bar and its panel, or null without a selection.
     */
    function SelectionBar(props) {
      const rootRef = React.useRef(null)
      const [state, setState] = React.useState(null)
      const t = props.t
      const sessionId = props.sessionId

      React.useEffect(() => {
        let live = true
        const update = () => {
          if (!live) return
          const next = readFloating(sessionId)
          setState((previous) => (sameFloating(previous, next) ? previous : next))
        }
        update()
        document.addEventListener('selectionchange', update)
        document.addEventListener('scroll', update, true)
        window.addEventListener('resize', update)
        return () => {
          live = false
          document.removeEventListener('selectionchange', update)
          document.removeEventListener('scroll', update, true)
          window.removeEventListener('resize', update)
        }
      }, [sessionId])

      const panel = useQuotePanel(props, () => {
        const node = rootRef.current
        const first = node === null || node === undefined ? null : node.querySelector('.sq-seg')
        if (first !== null && typeof first.focus === 'function') first.focus()
      }, rootRef)

      // Clicking a comment pill in the composer reopens this panel over it.
      React.useEffect(() => subscribeEdit((ref, payload) => {
        panel.openEdit(ref, payload)
      }), [panel.openEdit])

      const content = () => {
        if (state === null) return null
        const bar = placeBar(state.rect)
        const target = state.target
        const quoteNow = () => {
          const outcome = insertQuote(props, target)
          if (!outcome.applied) notify(props, t('insertFailed'))
          // The composer takes the caret; keeping the bar would freeze it at a
          // stale place over a selection that no longer exists.
          else setState(null)
        }
        const quoteWithComment = (event) => {
          if (panel.active) {
            panel.close(true)
            return
          }
          panel.open(target, event.currentTarget.getBoundingClientRect())
        }
        return createPortal(
          h('span', {
            ref: rootRef,
            className: 'sq-float',
            role: 'toolbar',
            'aria-label': t('popoverTitle'),
            style: { top: String(bar.top) + 'px', left: String(bar.left) + 'px' },
          },
            h('button', {
              type: 'button',
              className: 'sq-seg',
              title: t('actionTitle'),
              'aria-label': t('actionTitle'),
              onMouseDown: (event) => { event.preventDefault() },
              onClick: quoteNow,
            }, h(QuoteGlyph, null), h('span', null, t('action'))),
            h('button', {
              type: 'button',
              className: 'sq-seg',
              title: t('actionCommentTitle'),
              'aria-label': t('actionCommentTitle'),
              'aria-expanded': panel.active ? 'true' : 'false',
              onMouseDown: (event) => { event.preventDefault() },
              onClick: quoteWithComment,
            }, h(CommentGlyph, null), h('span', null, t('actionComment'))),
          ),
          document.body,
        )
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        content(),
        panel.node,
      )
    }

    /**
     * Whether two floating-bar states describe the same selection and place.
     * @param {object | null} left - previous state.
     * @param {object | null} right - next state.
     * @returns {boolean} whether they are interchangeable.
     */
    function sameFloating(left, right) {
      if (left === null || right === null) return left === right
      return sameTarget(left.target, right.target)
        && Math.abs(left.rect.top - right.rect.top) < 2
        && Math.abs(left.rect.left - right.rect.left) < 2
    }

    /**
     * Viewport position of the floating bar for one selection rectangle.
     * dsh-better-sidebar anchors its own "add to conversation" button ABOVE the
     * selection, so this bar goes below it and the two never stack.
     * @param {object} rect - selection bounds.
     * @returns {{top: number, left: number}} clamped coordinates.
     */
    function placeBar(rect) {
      const margin = 8
      const height = 28
      const width = 168
      const below = rect.bottom + margin
      const top = below + height <= window.innerHeight - margin
        ? below
        : Math.max(margin, rect.top - height - margin)
      const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))
      return { top, left }
    }

    /** Services that must exist before any registration is attempted. */
    const inject = ['locale', 'sessions', 'slots']

    /**
     * Client plugin body: dictionaries, the chip source, the floating bar, and the
     * header controls.
     * @param {object} ctx - client root context.
     */
    function apply(ctx) {
      plugin.ctx = ctx
      // Temporary probe: the desktop Host mirrors renderer errors into its log.
      console.error('[sidebar-quote] build ' + plugin.build + ' active')
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'sidebar-quote: dictionaries')
      ctx.inject(['inputTriggers', 'remote', 'remote.workspaceFiles'], (scope) => {
        // Kept for the background file read: reading ctx.remote without this
        // injection throws, which used to take the whole bar down.
        plugin.remote = scope.remote
        scope.effect(() => {
          plugin.chipReady = true
          const dispose = scope.inputTriggers.registerSource(createSource())
          return () => {
            plugin.chipReady = false
            dispose()
          }
        }, 'sidebar-quote: citation reference source')
      })
      // The floating bar rides the resident composer: that is the always-mounted
      // session-scoped seat, and it hands over the Session input actions.
      ctx.slots.inject(DOCK_SLOT, () => ctx.slots.register({
        name: DOCK_SLOT,
        id: 'sidebar-quote.bar',
        order: 50,
        locale: NS,
      }, SelectionBar))
      // The wash layer keeps every cited passage tinted in the document.
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'sidebar-quote.marks',
        order: 10,
      }, MarkPainter))
      // A sent citation collapses back into one pill in the transcript.
      ctx.inject(['uiConversation'], (scope) => {
        scope.effect(
          () => scope.uiConversation.userText.register(createCitationRule()),
          'sidebar-quote: sent citation rule',
        )
      })
      ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
        name: 'conversation.user.text.node',
        key: CITATION_TEXT_ID,
        priority: 100,
        inject: (sessionId) => ({
          openCitation: (cite) => {
            const parts = parseCite(cite)
            if (parts.path === '') return
            openCited(sessionId, parts.path, parts.line, parts.endLine, undefined)
          },
        }),
      }, CitationNode))
      ctx.slots.inject(HEADER_SLOT, () => ctx.slots.register({
        name: HEADER_SLOT,
        id: 'sidebar-quote',
        order: -10,
        locale: NS,
      }, HeaderActions))
      ctx.effect(() => () => {
        plugin.chipReady = false
      }, 'sidebar-quote: reference readiness')
    }

    return { inject, apply }
  },
})
