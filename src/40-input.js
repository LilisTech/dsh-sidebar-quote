/**
 * Session input facade helpers shared by insertion and editing.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
