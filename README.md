# herdr-mods

Herdr mods, one folder each. A mod is a panel for the Herdr app: JavaScript that draws with
gpui-kit and reads the app through the `herdr` module.

| Mod | What it does |
|---|---|
| [`session`](mods/session/) | A panel that reads the pi session in the tab beside it: the discussion as written, with pi's tool calls and thinking folded to one line each, and a filter bar that hides them. |
| [`sheet-side-groups`](mods/sheet-side-groups/) | Herdr's Sheet sidebar with named space groups (collapsible headers over the spaces in each machine, made by dragging a space onto a header) and a choice of pane names or session titles for the Agents rows. |

## Install a mod

Herdr reads `~/.config/herdr-app`. Copy the mod's folder there, then check it:

```sh
cp -R mods/session ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/session
```

The first time Herdr sees the folder it docks the panel where its `mod.json` says (`right`, 380 px).
To put it beside a terminal by hand instead:

```sh
herdr-app do pane.split --direction right --mod session
```

Each mod's `RECIPE.md` says what it draws, how it behaves, and what it needs.

`sheet-side-groups` is a clone of Herdr's shipped sidebar and replaces the Spaces and Agents blocks
of a layout, so its `RECIPE.md` also says how to point a layout at it.
