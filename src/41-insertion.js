/**
 * Inserting a pill into the composer, with the quote-block fallback.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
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
