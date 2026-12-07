import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, InputState, Input } from "gpui-base";
import { closeOverlay, exec, keys, machines, openOverlay, panes, props, run, setShared, shared, spaces, window } from "herdr";
import { coreMachines, DEFAULT_COLOR, PALETTE, markFill, place, groupsState, saveGroups, groupOf, makeGroupId } from "./spaces.js";

export function formatShortcut(keys, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

export function icon(name, size) {
  return svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none();
}

export class SidebarMenu {
  constructor(options, cx) {
    this.options = options;
    this.at = 0;
    this.colors = false;
    this.groupPick = false;
    this.focus = cx.focus_handle();
    this.focus.focus();
    if (options.menu === "name-group") {
      // Naming a group: a new one, or renaming an existing one.
      this.group = options.group ?? null;
      this.machine = options.machine ?? null;
      this.space = options.space ?? null;
      const existing = this.group ? groupsState().groups.find(g => g.id === this.group) : null;
      this.input = InputState.new({ placeholder: "Group name", value: existing?.name ?? "" });
      this.input.on("submit", (event, cx) => { event?.stop_propagation?.(); this.nameGroup(); });
      this.input.focus();
      cx.timer.after(500, () => this.input.focus());
      return;
    }
    if (options.menu === "group") return;
    if (options.menu === "titles") return;
    if (options.menu === "machines") {
      this.scroll = ScrollHandle.new();
      cx.spawn(async cx => {
        try { this.coreMachines = await coreMachines(); cx.notify(); } catch {}
      });
      return;
    }
    const space = spaces().find(s => s.id === options.space);
    const cwd = space && place(space, panes());
    if (!cwd) return;
    cx.spawn(async cx => {
      try {
        const on = space.machine;
        const [top, common] = await Promise.all([
          exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
          exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
        ]);
        if (top.code === 0 && common.code === 0) {
          this.git = common.stdout.replace(/\n$/, "") === `${top.stdout.replace(/\n$/, "")}/.git` ? "main" : "linked";
          cx.notify();
        }
      } catch {}
    });
  }

  // Groups: the person's own fold of the list, per machine, kept in shared state.
  spaceMachine() {
    return spaces().find(s => s.id === this.options.space)?.machine ?? null;
  }

  setGroup(gid) {
    const id = this.options.space;
    if (!spaces().some(s => s.id === id)) return closeOverlay(props().overlay);
    const st = groupsState();
    if (gid) st.of[id] = gid;
    else delete st.of[id];
    saveGroups(st);
    closeOverlay(props().overlay);
  }

  openNameGroup({ group = null, space = null, machine = null }) {
    closeOverlay(props().overlay);
    openOverlay({ mod: "sheet-side-groups", kind: "popup", width: 250, height: 118,
      props: { menu: "name-group", group, space, machine } });
  }

  nameGroup() {
    const name = (this.input?.value() ?? "").trim();
    if (!name) return closeOverlay(props().overlay);
    const st = groupsState();
    if (this.group) {
      const group = st.groups.find(g => g.id === this.group);
      if (group) group.name = name;
    } else {
      const group = { id: makeGroupId(), name, machine: this.machine ?? null, folded: false };
      st.groups.push(group);
      if (this.space && spaces().some(s => s.id === this.space)) st.of[this.space] = group.id;
    }
    saveGroups(st);
    closeOverlay(props().overlay);
  }

  // Deleting a group leaves its spaces open, ungrouped.
  deleteGroup() {
    const st = groupsState();
    st.groups = st.groups.filter(g => g.id !== this.options.group);
    for (const [space, gid] of Object.entries(st.of)) if (gid === this.options.group) delete st.of[space];
    saveGroups(st);
    closeOverlay(props().overlay);
  }

  machines() {
    const close = () => closeOverlay(props().overlay);
    const active = spaces().find(s => s.active)?.machine ?? null;
    const next = machinesFromSpaces();
    const names = new Set([...machines(), ...(this.coreMachines ?? [])].map(m => m.name).filter(Boolean));
    for (const remote of [...names].sort()) {
      if (!next.has(remote)) next.set(remote, null);
    }
    return [
      ...[...next].map(([name, space]) => ({
        label: name ?? "This computer", icon: name ? "server" : "monitor", checked: name === active,
        action: () => {
          close();
          if (space) run("space.select", { id: space.id });
          else run("space.new", { machine: name ?? "" });
        },
      })),
      { label: "Add machine", icon: "plus", action: () => { close(); run("mod.open", { name: "machine-add" }); } },
      { label: "Manage machines", icon: "settings", action: () => { close(); run("app.settings", { section: "machines" }); } },
    ];
  }

  spaceItems() {
    const { space: id } = this.options;
    const command = (label, icon, name) => ({ label, icon, hint: formatShortcut(keys().find(b => b.section === "global"
      && (b.action === name || b.action === `${name}:${id}`))?.keys, window()?.platform === "macos"), action: () => {
      closeOverlay(props().overlay);
      run(name, { id });
    } });
    const worktree = (label, action) => ({ label, icon: "git-branch", action: () => {
      closeOverlay(props().overlay);
      openOverlay({ mod: "worktree", kind: "dialog",
        ...(action === "open" ? { width: 560, height: 480 } : { width: 440, height: 260 }),
        props: { space: id, action } });
    } });
    return [
      command("Rename", "square-pen", "space.rename"),
      ...(this.git ? [worktree("New worktree", "new"), worktree("Open worktree", "open")] : []),
      ...(this.git === "linked" ? [worktree("Remove worktree", "remove")] : []),
      { label: "Color", icon: "circle-check", action: () => { this.colors = !this.colors; this.groupPick = false; this.colorAt = -1; } },
      { label: "Group", icon: "layers", action: () => { this.groupPick = !this.groupPick; this.colors = false; } },
      ...(groupOf(groupsState(), id) ? [{ label: "Remove from group", icon: "minus", action: () => this.setGroup(null) }] : []),
      { ...command("Close", "x", "space.close"), separated: true },
    ];
  }

  // What the agent rows are called: the pane's name, or the session's own title.
  titles() {
    const set = (value) => { setShared("agents.titles", value); closeOverlay(props().overlay); };
    const mode = shared("agents.titles") === "context" ? "context" : "pane";
    return [
      { label: "Pane name", icon: "square-pen", checked: mode === "pane", action: () => set("pane") },
      { label: "Session context", icon: "file-text", checked: mode === "context", action: () => set("context") },
    ];
  }

  // The group's own menu, from a right-click on its header.
  groupItems() {
    const group = groupsState().groups.find(g => g.id === this.options.group);
    if (!group) return [{ label: "This group is gone", icon: "x", action: () => closeOverlay(props().overlay) }];
    return [
      { label: group.folded ? "Open group" : "Close group", icon: group.folded ? "chevron-down" : "chevron-right",
        action: () => this.toggleGroup(group) },
      { label: "Rename group…", icon: "square-pen", action: () => this.openNameGroup({ group: group.id }) },
      { label: "New group…", icon: "plus", action: () => this.openNameGroup({ machine: group.machine ?? null }) },
      { label: "Delete group", icon: "x", action: () => this.deleteGroup(), separated: true },
    ];
  }

  toggleGroup(group) {
    const st = groupsState();
    const mine = st.groups.find(g => g.id === group.id);
    if (mine) {
      mine.folded = !mine.folded;
      saveGroups(st);
    }
    closeOverlay(props().overlay);
  }

  // The groups a space can go into, shown under its menu's Group row.
  groupRows(t) {
    const st = groupsState();
    const machine = this.spaceMachine();
    const current = groupOf(st, this.options.space);
    const items = [
      { label: "No group", checked: !current, action: () => this.setGroup(null) },
      ...st.groups.filter(g => (g.machine ?? null) === machine)
        .map(g => ({ label: g.name, checked: g.id === current, action: () => this.setGroup(g.id) })),
      { label: "New group…", icon: "plus", action: () => this.openNameGroup({ machine, space: this.options.space }) },
    ];
    return items.map((item, j) => h_flex().id(`group-pick-${j}`).h(26).flex_none().pl(26).pr(8).gap(7).rounded(6).items_center()
      .text_size(12.2).text_color(t.foreground).hover(s => s.bg(t.hover)).cursor_pointer()
      .on_click(() => item.action())
      .when(Boolean(item.icon), el => el.child(icon(item.icon, 12).text_color(t.muted)))
      .child(div().flex_1().truncate().child(item.label))
      .when(item.checked, el => el.child(icon("check", 13).text_color(t.dim))));
  }

  renderNameGroup(t) {
    return v_flex().id("sheet-group-name").w_full().p(9).gap(8).bg(t.popover).text_size(12.8)
      .child(div().text_size(11.5).text_color(t.dim).child(this.group ? "Rename group" : "New group"))
      .child(h_flex().h(30).flex_none().px(8).rounded(7).items_center().bg(t.hover)
        .child(Input.new(this.input).flex_1().text_size(12.8).text_color(t.foreground)))
      .child(h_flex().flex_none().justify_end().gap(6)
        .child(h_flex().id("group-cancel").h(24).px(9).rounded(6).items_center().cursor_pointer()
          .text_size(11.5).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => closeOverlay(props().overlay)).child("Cancel"))
        .child(h_flex().id("group-save").h(24).px(10).rounded(6).items_center().cursor_pointer()
          .text_size(11.5).text_color(t.foreground).bg(t.selected).hover(s => s.bg(t.hover))
          .on_click(() => this.nameGroup()).child(this.group ? "Rename" : "Create")));
  }

  chooseColor(token) {
    const id = this.options.space;
    if (spaces().some(s => s.id === id)) setShared("space.colors", { ...(shared("space.colors") ?? {}), [id]: token });
    closeOverlay(props().overlay);
  }

  render(t) {
    if (this.options.menu === "name-group") return this.renderNameGroup(t);
    const menu = this.options.menu === "space" ? this.spaceItems()
      : this.options.menu === "group" ? this.groupItems()
      : this.options.menu === "titles" ? this.titles() : this.machines();
    const selected = shared("space.colors")?.[this.options.space] ?? DEFAULT_COLOR;
    return v_flex().id("sheet-side-menu").track_focus(this.focus).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .when(Boolean(this.scroll) && menu.length > 9, el => el.h(300).overflow_y_scrollbar().mode("hover").track_scroll(this.scroll))
      .on_key_down((e, cx) => {
        if (e.key === "escape") {
          if (this.colors) { this.colors = false; this.colorAt = -1; }
          else closeOverlay(props().overlay);
        } else if (e.key === "up" || e.key === "down") {
          this.colorAt = -1;
          this.at = (this.at + (e.key === "down" ? 1 : menu.length - 1)) % menu.length;
          this.scroll?.scroll_to_item(this.at);
        } else if (this.colors && (e.key === "left" || e.key === "right")) {
          const count = PALETTE.length;
          this.colorAt = this.colorAt < 0 ? (e.key === "right" ? 0 : count - 1)
            : (this.colorAt + (e.key === "right" ? 1 : count - 1)) % count;
        } else if (e.key === "enter") {
          if (this.colors && this.colorAt >= 0) this.chooseColor(PALETTE[this.colorAt][0]);
          else menu[this.at]?.action();
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(menu.flatMap((item, i) => {
        const color = item.label === "Color";
        const groups = item.label === "Group";
        const open = color ? this.colors : this.groupPick;
        const row = h_flex().id(`menu-item-${i}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none()
          .text_color(t.foreground).when(i === this.at, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
          .on_click((_e, cx) => {
            this.at = i;
            item.action();
            cx.notify();
          })
          .child(icon(item.icon, 14).text_color(t.muted))
          .child(div().flex_1().truncate().child(item.label))
          .when(Boolean(item.hint), el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(item.hint)))
          .when(item.checked, el => el.child(icon("check", 14)))
          .when(color || groups, el => el.child(icon(`chevron-${open ? "down" : "right"}`, 11).text_color(t.dim)));
        if (item.separated) return [v_flex().flex_none().child(div().mx(7).my(4).h(1).bg(t.border)).child(row)];
        if (color) {
          if (!this.colors) return [row];
          return [row, h_flex().h(33).px(6).gap(3).items_center().children(PALETTE.map(([token, name], j) =>
            h_flex().id(`swatch-${token}`).size(28).items_center().justify_center().rounded(5)
              .tooltip(name).cursor_pointer().hover(s => s.bg(t.hover))
              .when(j === this.colorAt, el => el.bg(t.selected))
              .on_click(() => this.chooseColor(token))
              .child(h_flex().size(16).items_center().justify_center().rounded(4).bg(markFill(t, token))
                .when(token === selected, el => el.child(icon("check", 11).text_color(t.chrome))))))];
        }
        if (groups) return this.groupPick ? [row, ...this.groupRows(t)] : [row];
        return [row];
      }));
  }
}

function machinesFromSpaces() {
  const result = new Map([[null, null]]);
  for (const space of spaces()) {
    const name = space.machine ?? null;
    if (!result.get(name) || space.active) result.set(name, space);
  }
  return result;
}
