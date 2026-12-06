/**
 * Citation payload codec, prompt text, and readable-text helpers.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
      const known = typeof payload.cwd === 'string' && payload.cwd !== ''
        ? payload.cwd
        : sessionCwd(typeof payload.sessionId === 'string' ? payload.sessionId : '')
      const cwd = typeof known === 'string' ? known.replace(/[\\/]+$/, '') : ''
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
