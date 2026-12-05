/**
 * Host half of `@lozin-lilis/dsh-sidebar-quote`.
 *
 * The bundle exists for its browser half: `./client` registers a Quote action in
 * the document preview's header and inserts the citation pill into the composer.
 * No Host service, tool, prompt section, or session event belongs to it, so this
 * entry only has to exist for the Loader row to activate.
 */
export function apply() {}
