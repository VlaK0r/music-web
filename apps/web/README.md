# Music Web Player (planned)

This directory is reserved for the separate browser music client. It will share
`@music/api-client` and the workspace tooling with `apps/admin`, but it must
keep independent navigation and user-facing behavior.

Planned MVP: responsive library browsing, search, track/release details,
artwork, browser playback, queue, seeking, and server playlists. Do not put
administrative routes or destructive server controls in the music player.
