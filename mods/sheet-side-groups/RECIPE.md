# Space groups and agent titles

Herdr's Sheet sidebar with two additions. The Spaces list can be split into named groups that the
person opens and closes: a group is a fold of the list, not a container, so closing one hides its
spaces without closing them, and switching to a space inside a closed group does not open it. The
Agents list can label each row by its pane's name instead of the session's own title, with a button
beside the sort control to switch between the two.

This mod is a clone of the shipped `sheet-side` mod (`cloned_from` in `mod.json` says which
version). Everything the sidebar already did is unchanged; the added parts are listed below.

## What you see

- **A group header:** 28 px high, a 1 px `border` hairline along its top and 4 px above it, 7 px
  radius, 4 px left inset, 6 px between items, 11 px text in `dim` (`foreground` while the pointer is
  on it). An 11 px `chevron-down` when the group is open, `chevron-right` when closed, then the group's
  name, cut with an ellipsis. On the right, always, the number of spaces inside at 10.5 px `dim`;
  while the group is closed, a 5 px `accent` dot when the shown space is inside and the group's most
  urgent agent status as `●` at 10 px in the status colour (`blocked`, `done`, `working`, `idle`).
- **Its spaces** follow, 8 px further in than a loose space so a group reads as a block, and
  otherwise drawn as before: colour mark, name, repo, branch, ahead/behind arrows and uncommitted
  marker. Nothing else marks a space as grouped beyond the header over it.
- **A closed group** shows only its header; its spaces keep running and are simply not drawn.
- **The handler:** the Spaces heading's right side has a `layers` button beside the `+`. It opens a
  250 px popup: the words `New group`, a text field with the placeholder `Group name`, and `Cancel`
  and `Create` buttons on the right, 30 px field and 24 px buttons on `popover`.
- **The group picker,** inside a space's right-click menu under a `Group` row: `No group`, then each
  group on that space's machine, the current one marked with a check, then `New group…` with a `+`.
  Rows are 26 px, inset 26 px, 12.2 px text.
- **The group menu,** from a right-click on a group header: `Open group` or `Close group`,
  `Rename group…`, `New group…`, then `Delete group` under a rule. The rename popup is the same one
  as create, titled `Rename group` with `Rename` as its confirm.
- **The rail** (sidebar narrower than 160 px): a group header is a 32 px wide, 22 px high cell with
  just its chevron, its name on hover, and the same drop behaviour.

Colours are `theme()` names, so light and dark both work.

## How it behaves

- **Clicking a header** toggles the group open or closed and nothing else. It is remembered in shared
  state, so it survives a restart and every window agrees. A closed group stays closed when one of
  its spaces is selected or when an agent inside it needs attention: the header carries the status
  mark instead, exactly so the person keeps the list as they arranged it.
- **Dragging a space onto a header** puts that space in the group and moves it beside the group's
  last member. A space dropped onto another space keeps the existing reorder and also takes that
  space's group, so dropping onto a loose space takes it out of a group. A space can only join a
  group on its own machine; a drop from another machine is ignored (the header does not highlight).
- **The menu** offers the same move for a single space, and `Remove from group` when it is already
  in one, which is the way out when a machine has no loose space left to drop onto.
- **Order:** a group's spaces sit together at the top of its machine's block, groups one after the
  other in the order each group's first space appears, then the loose spaces. Worktrees still nest
  under their checkout inside whichever block they belong to. The order is written back with
  `space.move`, the same way the shipped sidebar nests worktrees, so the app's own lists agree with
  what is drawn.
- **Empty groups** still get a header, so a space can be dropped into one, and they are listed after
  the groups that have spaces.
- **Deleting a group** removes the group and its membership only: its spaces stay open, ungrouped.
  Closing every space in a group leaves the group in place, empty.
- **A closed space leaves its group:** membership for a space id that no longer exists is pruned the
  next time every machine's layout is readable, like the per-space colours.
- **Create and rename** take a name, trimmed; an empty name creates nothing and just closes the
  popup. Enter in the field submits, Escape closes the popup.
- **The Agents heading** carries two 26 px buttons on its right: a `square-pen` and the existing
  sort control. The pen opens a 230 px popup with `Pane name` and `Session context`, the current
  one checked. The pen's tooltip names the current choice.
- **Version drift.** This copy is tied to the Herdr version it was cloned from, `BUILT_FOR` in
  `spaces.js`. On every load the running `updates().app.version` is compared with it. When they
  differ, a toast appears once per new version and the `layers` button keeps a 5 px `blocked` dot,
  both saying Herdr's sidebar may have changed and the group parts need re-applying. Nothing is
  changed automatically: bumping `BUILT_FOR` after a re-apply is what clears the mark.
- **Agent titles.** In `pane` mode (the default) a row is called by its pane's name when one was
  given with `pane.rename`; unnamed panes keep the shipped rules, which fall back to a named tab,
  then to the terminal's own title (for pi, the sentence `herdr-context-title.ts` puts there), then
  to the program's name. In `context` mode pane names are ignored entirely and the shipped rules
  apply to every row. The choice lives in shared state as `agents.titles` (`pane` or `context`), so
  every window agrees, and it is read on every render, so the list changes as soon as it is picked.

## Built from

Six files in `mods/sheet-side-groups/`, a copy of the shipped `sheet-side` mod:

- `spaces.js` — the list, and all of the group work: `groupsState` / `saveGroups` / `groupOf` /
  `makeGroupId` / `mostUrgent`, the group-aware `ordered` (blocks per machine, worktree nesting via
  `nestWorktrees`), `section` (a machine's children, with group headers), `groupHead`, `setFolded`,
  `dropOnGroup`, `groupMenu`, and the space-menu drop that adopts the target's group.
- `agents.js` — the Agents list, with `titlesMode()` (`agents.titles`) and the pane-name line in
  `labelsFor`. Everything else is the shipped list.
- `menus.js` — the sidebar's own menus: the `name-group` popup (create and rename), the `group` menu,
  the group picker inside the space menu, the `titles` menu, and `space.groups` / `agents.titles`
  writes.
- `main.js` — the New group button in the Spaces heading, its overlay name, the drift dot, and the
  titles button in the Agents heading.
- `agents.js`, `sidebar.js`, `mod.json` — carried over unchanged from the clone.

State: `space.groups` in shared state, `{ groups: [{ id, name, machine, folded }], of: { spaceId:
groupId } }`. `machine` is `null` for this computer or the remote machine's name; `folded` is the
open/closed flag. Nothing is written to disk directly.

From `herdr`: `spaces`, `machines`, `panes`, `run` (`space.move`, `space.select`, `space.new`,
`space.close`, `space.rename`, `app.settings`), `openOverlay`, `closeOverlay`, `props`, `shared`,
`setShared`, `hc`, `exec`, `theme`, `watchFolder`, `window`, `checking`, `layoutOptions`, `updates`,
`notify`, `agents`, `keys`, `layout`. From `gpui-kit` / `gpui-base`: `View`, `div`, `svg`, `h_flex`,
`v_flex`, `ScrollHandle`, `InputState`, `Input`.

## Install

The mod never appears by itself: point the layout blocks that should use it at it, the Spaces block
and, for the agent titles button, the Agents block.

```sh
cp -R mods/sheet-side-groups ~/.config/herdr-app/mods/
herdr-app do mod.clone '{"name":"main","as":"main-groups"}'   # once, if there is no clone yet
```

Then, in `~/.config/herdr-app/layouts/main-groups.json`, the block with `"id": "spaces"` gets
`"mod": "sheet-side-groups"` (props stay `{"part": "spaces"}`), and the block with `"id":
"agents"` gets `"mod": "sheet-side-groups"` too (props stay `{"part": "agents"}`). Leave the
`sidebar-top` and `sidebar-footer` blocks on the shipped `sheet-side` unless they are changed here.
Then `herdr-app do layout.switch '{"name":"main-groups"}'`. Edit the clone of a layout, not a
shipped one: Herdr moves an edited shipped file aside on the next start. `herdr-app check
~/.config/herdr-app/mods/sheet-side-groups` proves the mod loads.

## Watch out

- **A clone drifts.** Herdr updates `sheet-side` with the app; this copy does not follow. The load
  check above says when a new version has arrived, but it cannot tell whether the sidebar actually
  changed: read Herdr's copy, then diff `mods/sheet-side` against this folder and re-apply the group
  parts listed above, and set `BUILT_FOR` to the new version in the same change. `mod.json`
  retargets the mod's own overlays to `sheet-side-groups`, which `mod.clone` did; keep that when
  re-cloning.
- **Groups are per machine**, stored with the machine name. A group whose machine is gone is kept in
  shared state but not drawn, so its spaces come back with the machine.
- **Membership is by space id.** A closed space's entry is pruned, so recreating a space never
  inherits a group.
- **Group order follows space order**, not the order groups were made. Making a group moves its
  spaces together in the app's own space order, which other lists (the picker) show too.
- **The name popup needs the keyboard.** It focuses its input when it opens; if the field does not
  take keys, the window lost focus to the terminal, not the mod.
- **Only one picker/menu copy per popup:** the popup is this same mod opened as an overlay, so the
  sidebar and the menu must agree on the `space.groups` shape; changing one without the other breaks
  both.
- **Only the blocks the layout points here change.** The Spaces and Agents blocks must both use
  `sheet-side-groups`; a block still on `sheet-side` draws the shipped list, with no group
  headers and no titles button. The top bar and footer can stay on the shipped mod.
- The rail's group headers carry no name; hovering is the only way to tell them apart at that width.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/sheet-side-groups` passes.
- The Spaces heading shows a `layers` button; clicking it, typing a name and pressing Enter adds a
  header to the list at the top of this computer's block.
- Dragging a space onto a header puts it under that header and moves the row with it; dragging it
  onto a loose space takes it back out.
- Clicking a header closes the group (chevron turns right, spaces disappear, the count shows); the
  app still lists those spaces with `herdr-app ls` and `space.select` on one does not open the group.
- Right-clicking a header opens Open/Close, Rename, New group and Delete; renaming changes the header
  and the menus at once, and Delete leaves the spaces open but loose.
- The same groups, open/closed states and order are there after quitting and reopening Herdr.
- With two machines connected, a remote machine's spaces get their own group headers and a space
  cannot be dragged into another machine's group.
- Set `BUILT_FOR` in `spaces.js` to an older version and reload: the warning toast appears once and
  the `layers` button shows a red dot. Set it back to the running version: both go away, and the
  toast does not come back for that version.
- Name a pane with `herdr-app do pane.rename '{"name":"inbox"}'`: with `Pane name` chosen, its row
  in Agents shows `inbox` as its detail (or as its title when grouped by space). Choose `Session
  context` in the popup and the row returns to the terminal's own title without the pane being
  renamed back.
