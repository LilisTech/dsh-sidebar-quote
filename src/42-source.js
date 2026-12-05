/**
 * The input-trigger source: click-through and submit-time expansion.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
