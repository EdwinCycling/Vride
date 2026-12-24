/**
 * EMPTY SOURCE PLUG-IN — intentionally not implemented or approved.
 * See docs/owner-original-source-interface.md and Gemini-vRide-owner-original-handover.md.
 *
 * A future reviewed owner-original adapter (not an API-derived source) returns
 * the same immutable object: {id,kind:'owner-supplied-original',
 * approvedForDurableOwnerImport:true,readPage}.
 * readPage({owner,year:2026,afterCursor:null|string,limit:25,signal}) ->
 * Promise<{entries:Array<{owner,kind:'owner-supplied-original',activity}>,
 * nextCursor:null|string,complete:boolean}>.
 * Entries must carry independently authorized owner-original provenance accepted
 * by the existing archive, exact immutable original IDs, ISO UTC timestamps,
 * explicit calendar timezone, meters/seconds and supported optional metrics.
 * The stable non-secret resume cursor advances only after confirmed writes.
 * No API-derived durable data, credentials, actual activity payloads or secrets
 * belong in this file/repository. Rate limiting is signalled by
 * OwnerOriginalSourceError('pause',{code:'rate-limited',retryAfterMs}) from the job module.
 * Binding/approving a concrete source is a separate user-reviewed task.
 */
export function approvedOwnerOriginalSource(){return null;}

