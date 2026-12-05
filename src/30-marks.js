/**
 * The wash: which passages are cited, and how they are painted.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
