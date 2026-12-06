/**
 * Requires, constants, locale dictionaries, UI styles, plugin state.
 *
 * Layer rule: later files may call earlier ones, never the other way round.
 * The build concatenates this file inside the module factory, so it shares one
 * closure with the other layers.
 */
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement

    /** Locale namespace of the controls and panel copy. */
    const NS = 'sidebar-quote'
    /** Chip owner name: the input-trigger source and the reference `source`. */
    const SOURCE = 'sidebar-quote'
    /** Header seat of the shipped document preview. */
    const HEADER_SLOT = 'sidebar.right.tab.document.actions'
    /** Session-scoped composer dock: where the floating bar lives while idle. */
    const DOCK_SLOT = 'conversation.composer.dock'
    /** Reference scheme this plugin owns. */
    const REF_PREFIX = 'dsh-quote:'
    /** Longest excerpt stored in one reference. */
    const MAX_EXCERPT = 8000
    /** Longest excerpt shown as the pill's label. */
    const MAX_LABEL = 36
    /** Pane width below which the header controls drop their labels. */
    const LABEL_MIN_WIDTH = 440

    const ZH = {
      action: '引用',
      actionTitle: '引用选中的原文，插入输入框',
      actionComment: '评论',
      actionCommentTitle: '引用选中的原文，并写下评论',
      selectFirst: '先在右侧文档中选择要引用的文字',
      popoverTitle: '引用并评论',
      editTitle: '编辑评论',
      save: '保存修改',
      editFailed: '保存失败：输入框内容已经变化，请重新选一次再改。',
      sourceLine: '{path}{range}',
      noSelection: '未选中文本，插入后只引用文件路径。',
      commentLabel: '评论',
      placeholder: '写下你的评论（可选）…',
      insert: '插入到输入框',
      cancel: '取消',
      close: '关闭',
      chip: '引用 · {name}',
      reviewChip: '评论{n}',
      reviewWithText: '评论 {text}',
      reviewPrefix: '评论{n}：',
      insertFailed: '插入失败：当前输入框不可编辑。',
      keyboardHint: 'Ctrl/⌘ + Enter 插入',
      quotedFrom: '引自 {cite}',
      excerptSuffix: '（节选）',
    }

    const EN = {
      action: 'Quote',
      actionTitle: 'Quote the selected text into the composer',
      actionComment: 'Comment',
      actionCommentTitle: 'Quote the selected text and add a comment',
      selectFirst: 'Select text in the document first',
      popoverTitle: 'Quote and comment',
      editTitle: 'Edit comment',
      save: 'Save',
      editFailed: 'Could not save: the draft changed, please select it again.',
      sourceLine: '{path}{range}',
      noSelection: 'No text is selected, so the pill cites the file path alone.',
      commentLabel: 'Comment',
      placeholder: 'Add a comment (optional)…',
      insert: 'Insert into composer',
      cancel: 'Cancel',
      close: 'Close',
      chip: 'Quote · {name}',
      reviewChip: 'Comment {n}',
      reviewWithText: 'Comment {text}',
      reviewPrefix: 'Comment {n}: ',
      insertFailed: 'Could not insert: the composer is not editable right now.',
      keyboardHint: 'Ctrl/⌘ + Enter to insert',
      quotedFrom: 'Quoted from {cite}',
      excerptSuffix: ' (excerpt)',
    }

    const CSS = [
      // The composer pill this plugin inserts: a soft capsule, not a boxed chip.
      // The editor marks its chips with data-composer-chip="<source>", so the
      // shape can follow the citation instead of the default reference chip.
      '[data-composer-chip="sidebar-quote"]{border:0!important;border-radius:999px!important;',
      'background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)!important;',
      'box-shadow:inset 0 0 0 0.5px color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);',
      'padding:0 9px!important;font-size:11.5px!important;line-height:20px!important;',
      'color:var(--dsw-alias-label-primary)!important;max-width:min(340px,58vw);overflow:hidden;',
      'text-overflow:ellipsis;white-space:nowrap}',
      '[data-composer-chip="sidebar-quote"] svg{width:12px;height:12px;opacity:0.55}',
      // Header group: one hairline pill in the preview's 24px control row.
      '.sq-root{display:inline-flex;align-items:center;flex:none;align-self:center}',
      '.sq-group{display:inline-flex;align-items:stretch;flex:none;box-sizing:border-box;height:24px;overflow:hidden;',
      'border:0.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2));border-radius:var(--dsw-radius-sm,8px)}',
      '.sq-seg{display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border:0;background:none;',
      'color:var(--dsw-alias-label-primary);font-family:inherit;font-size:11px;line-height:16px;white-space:nowrap;cursor:pointer}',
      '.sq-seg + .sq-seg{border-left:0.5px solid var(--dsw-alias-border-l4,var(--dsw-alias-border-l2))}',
      '.sq-seg:hover,.sq-seg[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}',
      '.sq-seg[data-active="true"]{background:var(--dsw-alias-button-ghost-active-fill,var(--dsw-alias-bg-layer-2))}',
      '.sq-seg[aria-disabled="true"]{opacity:0.45;cursor:default}',
      '.sq-seg[aria-disabled="true"]:hover{background:none}',
      '.sq-seg:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.sq-group[data-compact="true"] .sq-seg{padding:3px 4px}',
      '.sq-icon{flex:none;color:var(--dsw-alias-label-secondary)}',
      '.sq-seg[data-active="true"] .sq-icon,.sq-seg:hover .sq-icon{color:var(--dsw-alias-label-primary)}',
      // Floating bar: a compact surface above the selection, host elevation and radii.
      '.sq-float{position:fixed;z-index:1090;display:inline-flex;align-items:stretch;box-sizing:border-box;height:28px;',
      'overflow:hidden;background:var(--dsw-alias-bg-layer-2);border:0.5px solid var(--dsw-alias-border-l2);',
      'border-radius:var(--dsw-radius-sm,8px);box-shadow:var(--dsw-elevation-prominent,0 6px 18px rgba(0,0,0,0.18))}',
      '.sq-float .sq-seg{height:27px;padding:4px 8px;font-size:12px}',
      '.sq-float .sq-seg + .sq-seg{border-left:0.5px solid var(--dsw-alias-border-l2)}',
      // Panel: the host draws floating form surfaces on the raised layer.
      '.sq-popover{position:fixed;z-index:1100;width:340px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);',
      'box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:auto;',
      'background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);',
      'border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md,12px);',
      'box-shadow:var(--dsw-elevation-prominent,0 10px 30px rgba(0,0,0,0.22));font-family:inherit;font-size:12px;line-height:1.5}',
      '.sq-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.sq-title{font-size:13px;font-weight:600}',
      '.sq-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:24px;padding:0;',
      'border:0;border-radius:var(--dsw-radius-sm,8px);background:none;color:var(--dsw-alias-label-secondary);',
      'font-family:inherit;font-size:15px;line-height:1;cursor:pointer}',
      '.sq-close:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}',
      '.sq-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.sq-source{color:var(--dsw-alias-label-secondary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sq-excerpt{margin:0;padding:8px 10px;max-height:132px;overflow:auto;white-space:pre-wrap;word-break:break-word;',
      'background:var(--dsw-alias-bg-layer-1);border-left:2px solid var(--dsw-alias-border-l2);',
      'border-radius:var(--dsw-radius-sm,8px);color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.sq-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.sq-comment{width:100%;box-sizing:border-box;min-height:64px;max-height:180px;resize:vertical;padding:8px 10px;',
      'border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm,8px);',
      'background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);',
      'font-family:inherit;font-size:12px;line-height:1.5}',
      '.sq-comment:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}',
      '.sq-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:11px}',
      '.sq-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.sq-hint{color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.sq-actions{display:flex;align-items:center;gap:8px;margin-left:auto}',
      '.sq-btn{height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l2));',
      'border-radius:var(--dsw-radius-sm,8px);background:none;color:var(--dsw-alias-label-primary);',
      'font-family:inherit;font-size:12px;cursor:pointer}',
      '.sq-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-1))}',
      '.sq-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.sq-btn--primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);',
      'color:var(--dsw-alias-label-primary-foreground)}',
      '.sq-btn--primary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-button-primary-fill))}',
    ].join('')

    /** Plugin-scoped handles resolved inside `apply`. */
    const plugin = {
      ctx: null,
      /** Whether the chip source is registered, so a chip can be expanded at submit. */
      chipReady: false,
      /** Injected remote facade, for the background file read. */
      remote: null,
      /** Build marker: error level, so the desktop Host log records which bundle runs. */
      build: '37',
    }
