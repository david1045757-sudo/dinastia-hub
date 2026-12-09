<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

Home occupancy and availability rules live in a presentation-only helper with unit tests; keep it independent of polling and API transport so visual changes do not alter requests.

Profile and rank reads must be scoped to owners and authorized workflows; registration uses a boolean-only username availability function so anonymous checks never expose profile records.

Regulation categories and staff application scaffolding use local content definitions; do not enable staff submissions without an authenticated persistence and review flow, because the current form is intentionally closed.
Regulation content is persisted in public.regulations; reuse the existing news.manage permission for administrative writes and draft reads, and expose only published rules publicly so content management follows existing authorization.

Ticket reply authorization is enforced by database policies and locking triggers; use the scoped access RPCs for the UI and collaborator management so clients cannot bypass claims or retain grants after release.

Use the shared BrandLogo component for uploaded logo placements, with CDN pointers and a static reduced-motion alternative; keep branding changes independent of API identifiers and transport.

Scope player-presence reads to staff.shift or staff.activity permissions in database policies, matching the existing activity screen without changing MTA transport.

Keep the audio controller in the shared root layout and playback preferences in audio-config; load the permanent music library through scoped database/storage policies and start cycles only from a user action to preserve audio across navigation without autoplay violations.
Prepare a single shuffled queue on client arrival and reuse it across playback and navigation; never refill an exhausted queue or reset it on audio errors, to prevent repeats in a visit.
Use five unique bounded music slots to enforce the library limit under concurrent uploads; reserve before uploading, publish after storage validation, and remove the file before deleting its row to prevent orphaned audio.
Music management checks exact authorized rank slugs through an authenticated database helper; visitors cannot read storage directly. Public music lists expose only identifiers, names and same-origin audio URLs, never file paths or storage tokens.
Public audio delivery streams files through a no-store route that checks current publication by track identifier on every request, including ranges; never issue signed storage URLs that survive withdrawal. Preserve file-first deletion and avoid buffering whole audio files on the server.
Ticket status changes require tickets.close except an open-to-in-progress self-claim; database triggers derive closure metadata to prevent reply-only agents from closing or reopening tickets.
Rank managers cannot change their own staff flag or grant staff status unless already staff; exact owner ranks retain management authority.

Password resets use an authenticated POST server function that verifies the caller's exact owner rank through their scoped client before using the admin Auth API; audit only actor, target and outcome, never credentials, and keep email settings unchanged.
