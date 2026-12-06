/**
 * Reading a selection: preview pane facts, tab registry, source position, surface detection.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
          const root = target.cwd ?? frameCwd(element)
            ?? sessionCwd(String(seatSession ?? sessionId ?? ''))
          if (root !== undefined) target.cwd = root
          prefetchFile(String(seatSession ?? sessionId ?? ''), target.path, root)
        } catch (error) {
          console.error('[sidebar-quote] position lookup failed:', error)
        }
      }
      return {
        target,
        rect: { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right },
      }
    }
