/**
 * The sent message: claiming a citation element and rendering one pill.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
      // The renderer asks for the NEXT node at or after `from`; any prose in
      // between belongs to the message. A citation element always starts a line,
      // so search for the next line-starting `<@` instead of requiring one exactly
      // at `from` — otherwise a pill typed after a remark never renders.
      let start
      let cursor = from
      for (;;) {
        const at = text.indexOf('<@', cursor)
        if (at < 0) return undefined
        if (at === 0 || text.charAt(at - 1) === '\n') {
          start = at
          break
        }
        cursor = at + 2
      }
      const close = text.indexOf('/>', start + 2)
      if (close < 0) return undefined
      const inner = text.slice(start + 2, close)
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
        // The remark runs to the next citation element (or the end of the
        // message), but the whitespace before it stays outside this node so the
        // message keeps its line breaks.
        const nextStart = text.indexOf('\n<@', end + 2)
        const stop = nextStart < 0 ? text.length : nextStart
        const raw = text.slice(end + 2, stop)
        remark = raw.trim()
        end = end + 2 + raw.trimEnd().length
      }
      return {
        id: CITATION_TEXT_ID,
        start,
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
      '.sq-cite-card{position:fixed;z-index:60;box-sizing:border-box;max-width:calc(100vw - 24px);',
      'overflow-x:hidden;overflow-y:auto;padding:8px 12px 8px 10px;line-height:1.5;',
      'overflow-wrap:anywhere;word-break:break-word;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);',
      'background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,0.18));',
      'color:var(--dsw-alias-label-primary);font-size:11.5px;white-space:pre-wrap;cursor:default;pointer-events:none}',
      '.sq-cite-source{display:block;margin-top:6px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.sq-cite-comment{display:block;margin-top:6px}',
      '.sq-cite-source{display:block;margin-top:6px;color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.sq-cite-comment{display:block;margin-top:6px}',
    ].join('')

    /**
     * One sent citation rendered as a pill: the quoted text, its source, and a
     * review's remark stay inside the hover card instead of sprawling in the message.
     * @param {object} props - `node` (parsed facts) plus the injected opener.
     * @returns {object} the pill and its card.
     */
    /**
     * The composer box the reader types in, measured from its editor element.
     * @returns {{left: number, width: number} | null} its box, when found.
     */
    function composerBox() {
      if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return null
      try {
        const editor = document.querySelector('[data-lexical-editor="true"], [contenteditable="true"]')
        if (editor === null || editor === undefined || typeof editor.getBoundingClientRect !== 'function') return null
        let node = editor
        for (let guard = 0; node !== null && guard < 8; guard += 1) {
          const bounds = node.getBoundingClientRect()
          if (bounds.width >= 320) return { left: bounds.left, width: bounds.width }
          node = node.parentElement ?? null
        }
        return null
      } catch (_error) {
        return null
      }
    }

    function CitationNode(props) {
      const data = props.node?.data ?? {}
      // The card is portalled to the window and positioned from the pill on hover,
      // so a transcript that clips its children can never cut it and it always keeps
      // a margin from every window edge.
      const [card, setCard] = React.useState(null)
      const excerpt = typeof data.excerpt === 'string' ? data.excerpt : ''
      const flat = excerpt.replace(/\s+/g, ' ').trim()
      const short = readableText(flat, 42)
      const label = data.kind === 'review'
    ? reviewLabelOf(data)
    : (short === '' ? String(data.cite ?? '') : '“' + short + '”')
      const cite = String(data.cite ?? '')
      const open = () => { props.openCitation?.(cite) }

      const showCard = (element) => {
        if (typeof element.getBoundingClientRect !== 'function') return
        const rect = element.getBoundingClientRect()
        const margin = 12
        const gutter = 16
        // Match the composer: the card reads best at the width of the input box it
        // points at, so measure that box and fall back to the transcript column.
        const composer = composerBox()
        let box = { left: 0, right: window.innerWidth }
        try {
          let node = element.parentElement ?? null
          for (let guard = 0; node !== null && guard < 40; guard += 1) {
            const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(node) : undefined
            const scrolls = style !== undefined && style !== null
              && (/auto|scroll/u.test(String(style.overflowY ?? '')) || /auto|scroll/u.test(String(style.overflowX ?? '')))
            if (scrolls) {
              const bounds = node.getBoundingClientRect()
              box = { left: bounds.left, right: bounds.right }
              break
            }
            node = node.parentElement ?? null
          }
        } catch (_error) {
          /* A missing layout API keeps the window bounds. */
        }
        const room = Math.max(200, box.right - box.left - margin - gutter)
        const width = composer === null
          ? Math.min(300, room, window.innerWidth - margin - gutter)
          : Math.min(composer.width, room, window.innerWidth - margin - gutter)
        const wanted = composer === null ? rect.left : composer.left
        const rightLimit = Math.max(box.left + margin, box.right - width - gutter)
        const left = Math.min(Math.max(box.left + margin, wanted), rightLimit)
        const bottom = Math.max(margin, window.innerHeight - rect.top + 8)
        const maxHeight = Math.min(220, Math.max(96, rect.top - 24))
        setCard({ left, bottom, width, maxHeight })
      }
      const hideCard = () => { setCard(null) }

      return h(React.Fragment, null,
    h('style', null, CITATION_CSS),
    h('span', {
      className: 'sq-cite',
      role: 'button',
      tabIndex: 0,
      title: cite,
      onMouseEnter: (event) => { showCard(event.currentTarget) },
      onMouseLeave: hideCard,
      onFocus: (event) => { showCard(event.currentTarget) },
      onBlur: hideCard,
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
    ),
    card === null ? null : createPortal(
      h('span', {
        className: 'sq-cite-card',
        role: 'tooltip',
        style: {
          left: String(card.left) + 'px',
          bottom: String(card.bottom) + 'px',
          width: String(card.width) + 'px',
          maxHeight: String(card.maxHeight) + 'px',
        },
      },
        excerpt,
        h('span', { className: 'sq-cite-source' }, cite),
        data.comment === undefined ? null : h('span', { className: 'sq-cite-comment' }, String(data.comment)),
      ),
      document.body,
    ),
      )
    }
