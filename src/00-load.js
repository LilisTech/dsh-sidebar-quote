/**
 * `@lozin-lilis/dsh-sidebar-quote` — browser half.
 *
 * Two entry points share one citation model:
 * - A floating bar beside the selection in the right Sidebar (works for the
 *   shipped document preview AND for tab bodies other plugins draw there, such
 *   as dsh-better-sidebar's editable viewer).
 * - Two controls in the shipped document preview's header, when that preview is
 *   the one rendering the file.
 *
 * Either way the action is the same:
 * - 引用 (Quote): inserts the citation pill into the composer immediately.
 * - 评论 (Comment): opens a small panel for a remark, then inserts the pill plus
 *   that remark as editable text.
 *
 * The pill shows the truncated selected text; clicking it reopens the source at
 * the quoted line.
 *
 * Shipped mechanisms only:
 * - `ctx.slots` seats `sidebar.right.tab.document.actions` and
 *   `conversation.composer.dock` (the session-scoped host of the floating bar).
 * - `ctx.conversation.input` for chip insertion, the quote fallback, the remark,
 *   notices, and focus.
 * - An `ctx.inputTriggers` source with a `codec` for click-through and
 *   submit-time expansion.
 * - Optional `ctx.betterSidebar` (dsh-better-sidebar) for the open file path and
 *   for opening a cited file in that plugin's own editor.
 */

window.__ModuleLoader__.load({
  id: '@lozin-lilis/dsh-sidebar-quote',
  factory(require) {
