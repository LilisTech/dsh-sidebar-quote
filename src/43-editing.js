/**
 * Reopening a comment pill and rewriting its payload in the draft.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
