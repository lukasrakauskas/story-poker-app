# Changelog

Notable changes to Story Poker are recorded here. The dates for untagged milestones come from the repository’s merge history.

## Unreleased

### Added

- Retrospective groups have one vote and one comment thread for the whole group.
- Press Cmd+Enter or Ctrl+Enter to submit a retrospective note, comment, or action item.
- Search gifs.so and attach a GIF to a retrospective note from the icon next to the add button. This replaces the GIPHY link field; GIFs already attached still play.

### Changed

- Retrospective groups show all their messages together, separated by `---`, on the board and in exports.
- The retrospective board and sidebar fill the window on larger screens and scroll independently. The room header is smaller, and voting uses the same columns as writing.
- Retrospective rooms show fewer messages about browser storage. The history choice is one line.

### Fixed

- A malformed retrospective link no longer opens a connection to the server.

## 1.1.0 - 2026-11-30

### Added

- A changelog in the app and the repository.
- Story Poker has new browser and home-screen icons and an animated avatar.
- Shared links to planning and retrospective rooms show a scannable QR code in their social previews.
- Participants can attach a GIF to retrospective notes and comment on individual notes during discussion. Moderators can create action items linked to a note or stack, or turn a comment into an action item. Retrospective history and exports preserve comments and action sources.
- Moderators can run synchronized timers for planning poker voting and results discussion, and for any active retrospective phase.
- Retrospective participants can see how many notes the room has submitted during Write and who has voted during Vote. Everyone can see the readiness count during Write and Vote.

### Changed

- Planning poker uses color-coded voting badges. Voting progress counts connected participants, and a returning participant’s vote counts again before reveal.
- Room controls stay in view on larger screens, with independently scrollable participant lists. Planning moderators can open the room’s invitation QR code from a button next to the invite link.

## 2026-09-22

### Changed

- Retrospective notes can be stacked with live drag indicators.
- The app restores mobile WebSocket sessions more reliably and keeps retrospective sessions active when participants navigate between pages.

## 2026-09-16

### Added

- Retrospective rooms support writing, grouping, voting, discussion, and action items.
- Participants can resume an interrupted session and choose how much retrospective history to keep on their device.
- Moderators can export retrospective results.

## 2026-09-13

### Added

- Planning rooms show vote distribution in a pie chart.
- Participants can claim moderator controls when the moderator is unavailable.

### Changed

- Larger invitation QR codes make planning rooms easier to join.

## 2024-09-11

### Added

- A support link now appears in the app.

## 2023-09-14

### Added

- Planning rooms support custom card sets.

## 2023-06-04

### Added

- Dark mode and individual estimates after vote reveal.

## 2023-05-23

### Added

- Planning poker rooms, avatars, and live participant status.
