/**
 * The two surfaces: composer panel, floating bar, header controls.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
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
