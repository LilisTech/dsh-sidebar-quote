/**
 * Registration: services, source, slots, and the UserText rule.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
